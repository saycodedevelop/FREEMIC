#pragma once
#include "AudioCore.h"

namespace kl {
/** Playout profile of one channel (docs/MIXER.md "Buffer mode").
 *  Normal: 30 ms minimum reserve, grows to 60 ms on loss, shrinks one block per 5 s clean.
 *  LowLatency: 15 ms minimum, grows to 60 ms, shrinks per 2 s (backs off to 5 s on recurring bursts).
 *  Stable: 80 ms minimum, grows to 400 ms (0.8.5; 160 ms before), shrinks one block per 30 s clean.
 *  After an outage (a gap the reserve could not cover, shorter than 1 s) it grows at once by the
 *  part it could not cover, so the next gap of that length is absorbed (Wi-Fi scans, bursts). */
enum class BufferProfile : int { Normal = 0, LowLatency = 1, Stable = 2 };
/** A channel's buffer mode as the mixer receives it: FollowGlobal (a microphone in "auto": the
 *  main device's Low latency switch picks LowLatency or Normal), Low, Stable. The control layer
 *  sends Stable for a music channel in "auto". New sessions start at FollowGlobal. */
enum class BufferRequest : int { FollowGlobal = 0, Low = 1, Stable = 2 };
inline BufferProfile resolveProfile(int request, bool globalLowLatency) {
    switch (request) {
        case int(BufferRequest::Low): return BufferProfile::LowLatency;
        case int(BufferRequest::Stable): return BufferProfile::Stable;
        default: return globalLowLatency ? BufferProfile::LowLatency : BufferProfile::Normal;
    }
}
/** Audio-thread-owned, bounded reorder/playout buffer. Network enters via the SPSC queue.
 * Adaptive reserve per BufferProfile (15/30/80 ms minimum), short loss concealment, and fractional clock correction.
 * Mono (microphones) or stereo (music) per session; packets of the other layout are refused.
 * The slots hold PCM16 blocks (128 x 976 bytes = 640 ms), room for the 400 ms stable reserve.
 */
class PlayoutBuffer {
    static constexpr int Slots = 128;
    static constexpr int StableDecayBlocks = 1000, LowLatencyDecayBlocks = 400;
    /** Minimum reserve (blocks), callback margin (blocks above one callback), reserve cap after
     *  losses, clean blocks per one-block shrink (LowLatency: adaptive, see decayBlocks) and the
     *  backlog above the target that triggers the bounded drop. */
    struct Params { int floor, margin, cap, decay, backlog; };
    static constexpr Params params(BufferProfile p) {
        return p == BufferProfile::LowLatency ? Params{3, 1, 12, LowLatencyDecayBlocks, 6}
             : p == BufferProfile::Stable ? Params{16, 3, 80, 6000, 24}
             : Params{6, 2, 12, StableDecayBlocks, 12};
    }
    struct Slot { Block block{}; bool valid = false; };
    std::array<Slot, Slots> slots{};
    // Decoded current block and the last good one (for concealment), interleaved like the wire.
    std::array<float, Frames * MaxChannels> playing{}, lastGood{};
    uint32_t session = 0, nextSequence = 0;
    int channels = 1;
    int count = 0, offset = Frames, target = 6, minimum = 6, losses = 0, stable = 0;
    // Low-latency reserve decay starts at 400 blocks (2 s). A new loss burst within 30 s of the
    // previous one doubles it (up to the stable 1000), so recurring jitter is not probed
    // more often than in the stable profile; 30 quiet seconds restore the fast decay.
    static constexpr int LossBurstBlocks = 400, QuietBlocks = 6000;
    int decayBlocks = LowLatencyDecayBlocks, sinceLoss = QuietBlocks;
    uint32_t missing = 0, late = 0;
    /** An outage started (4 blocks concealed, then empty): frames read since, until the next packet. */
    bool outage = false;
    int starvedFrames = 0;
    static constexpr int LearnFrames = Rate; // longer gaps: nothing was sent (a pause), not Wi-Fi
    bool based = false, primed = false, interpolating = false;
    bool trim = false; // a smaller profile was configured: drop the surplus once (crossfaded)
    // Per channel (index 1 unused for mono sessions).
    std::array<float, MaxChannels> a{}, b{}, output{}, previousSource{}, blendFrom{};
    float fraction = 0, speed = 1;
    float fillError = 0, clockEstimate = 0;
    int blend = 0;
    BufferProfile profile = BufferProfile::Normal;
    bool lowLatency() const { return profile == BufferProfile::LowLatency; }
    void clearPackets() { for (auto& slot : slots) slot.valid = false; count = 0; }
    void transition() { blendFrom = previousSource; blend = 48; }
    /** Next source frame into out[0..channels-1]. */
    void source(std::array<float, MaxChannels>& out) {
        const int values = Frames * channels;
        if (offset >= Frames) {
            auto& slot = slots[nextSequence & (Slots - 1)];
            if (slot.valid && slot.block.sequence == nextSequence) {
                for (int i = 0; i < values; ++i) playing[i] = slot.block.sample(i);
                slot.valid = false; --count;
                lastGood = playing;
                if (losses) transition();
                losses = 0;
                // Shrink the reserve again after a clean run: from 2 s in the low-latency profile so
                // one burst of browser/Wi-Fi jitter does not keep extra delay for long, 5 s when stable.
                sinceLoss = std::min(sinceLoss + 1, QuietBlocks);
                if (++stable >= (lowLatency() ? decayBlocks : params(profile).decay)) {
                    target = std::max(minimum, target - 1); stable = 0;
                }
            } else {
                ++missing; ++losses; stable = 0; target = std::min(std::max(params(profile).cap, minimum), target + 1);
                if (sinceLoss >= LossBurstBlocks)
                    decayBlocks = sinceLoss < QuietBlocks ? std::min(decayBlocks * 2, StableDecayBlocks)
                                                          : LowLatencyDecayBlocks;
                sinceLoss = 0;
                transition();
                const float attenuation = std::pow(0.65f, float(losses));
                for (int i = 0; i < values; ++i) playing[i] = lastGood[i] * attenuation;
                if (losses >= 4) {
                    // A real interruption: fade out and prime from the next arriving packet.
                    clearPackets(); based = false; primed = false;
                    playing.fill(0);
                    outage = true; starvedFrames = 0;
                }
            }
            ++nextSequence; offset = 0;
        }
        const float mix = blend > 0 ? float(49 - blend) / 48.f : 1.f;
        for (int c = 0; c < channels; ++c) {
            float sample = playing[offset * channels + c];
            if (blend > 0) sample = blendFrom[c] + (sample - blendFrom[c]) * mix;
            previousSource[c] = sample;
            out[c] = sample;
        }
        if (blend > 0) --blend;
        ++offset;
    }
public:
    /** New session (0 = idle). [layout] 2 for a stereo music session, otherwise mono. */
    void reset(uint32_t id, int layout = 1) {
        clearPackets(); session = id; channels = layout == 2 ? 2 : 1; based = primed = interpolating = trim = false;
        offset = Frames; target = minimum = params(profile).floor; losses = stable = 0; missing = late = 0;
        outage = false; starvedFrames = 0;
        decayBlocks = LowLatencyDecayBlocks; sinceLoss = QuietBlocks;
        a.fill(0); b.fill(0); output.fill(0); previousSource.fill(0); blendFrom.fill(0);
        fraction = 0; speed = 1; fillError = clockEstimate = 0; blend = 0;
        lastGood.fill(0);
    }
    /** Audio thread, any time (call reserveForCallback after it). A live retarget: a larger
     *  reserve fills by slowing playback at most 0.4 % (no gap; ~15 s from 15 to 80 ms), a smaller
     *  one drops the surplus above target + 2 blocks once, with the 1 ms crossfade of the backlog
     *  recovery. The learned clock drift is kept. */
    void configure(BufferProfile next) {
        if (profile == next) return;
        profile = next;
        trim = params(next).floor < target;
        target = minimum = params(next).floor;
        stable = 0; fillError = 0;
    }
    void configureLowLatency(bool enabled) { configure(enabled ? BufferProfile::LowLatency : BufferProfile::Normal); }
    BufferProfile currentProfile() const { return profile; }
    bool push(const Block& block) {
        if (!session || block.session != session || block.channels != channels) return false;
        if (!based) {
            // Stable: the first packet after an outage. When the stream resumes where it stopped, the
            // packets were held up (a Wi-Fi scan or burst), not lost: grow by what the reserve could not
            // cover, so the next delay of this length plays through (the prime waits for the new
            // target). Lost packets (the sequence jumped ahead) need resend, not a larger reserve.
            if (outage && profile == BufferProfile::Stable && starvedFrames < LearnFrames) {
                const int starved = (starvedFrames + Frames - 1) / Frames;
                if (static_cast<int32_t>(block.sequence - nextSequence) < starved / 2)
                    target = std::min(std::max(params(profile).cap, minimum), target + starved);
            }
            outage = false;
            nextSequence = block.sequence; based = true;
        }
        const int32_t distance = static_cast<int32_t>(block.sequence - nextSequence);
        if (distance < 0) {
            // Already played (or concealed): it came too late. Counted for the signal light's cause.
            if (primed && distance > -Slots) ++late;
            if (primed || distance <= -Slots) return false;
            nextSequence = block.sequence;
        } else if (distance >= Slots) {
            clearPackets(); nextSequence = block.sequence; offset = Frames;
            primed = interpolating = false; transition();
        }
        auto& slot = slots[block.sequence & (Slots - 1)];
        if (slot.valid && slot.block.sequence == block.sequence) return false;
        if (!slot.valid) ++count;
        slot.block = block; slot.valid = true;
        return true;
    }
    int channelCount() const { return channels; }
    /** One output frame. Mono sessions return the same sample on both sides (centered). */
    void read(float& left, float& right) {
        if (!primed) {
            if (outage && starvedFrames < LearnFrames) ++starvedFrames;
            if (!based || count < target) {
                output[0] *= 0.99f; output[1] *= 0.99f;
                left = output[0]; right = output[channels - 1]; return;
            }
            primed = true; interpolating = false; offset = Frames; losses = 0; transition();
        }
        if (count > target + params(profile).backlog || (trim && count > target + 2)) {
            // Bounded emergency backlog recovery, with a short fade instead of a hard jump.
            for (int budget = Slots; budget > 0 && count > target + 2; --budget, ++nextSequence) {
                auto& slot = slots[nextSequence & (Slots - 1)];
                if (slot.valid && slot.block.sequence == nextSequence) { slot.valid = false; --count; }
            }
            offset = Frames; interpolating = false; transition();
        }
        trim = false;
        const int queued = count * Frames + (offset < Frames ? Frames - offset : 0);
        const float error = queued - (target - 0.5f) * Frames;
        fillError += 0.00005f * (error - fillError);
        clockEstimate = std::clamp(clockEstimate + fillError * 0.00000000001f, -0.003f, 0.003f);
        const float desired = 1.f + std::clamp(clockEstimate + fillError * 0.00001f, -0.004f, 0.004f);
        speed += 0.0001f * (desired - speed);
        if (!interpolating) { source(a); source(b); fraction = 0; interpolating = true; }
        for (int c = 0; c < channels; ++c) output[c] = a[c] + (b[c] - a[c]) * fraction;
        fraction += speed;
        while (fraction >= 1.f) { fraction -= 1.f; a = b; source(b); }
        left = output[0]; right = output[channels - 1];
    }
    /** Mono view: the sample for mono sessions, (L+R)/2 for stereo. */
    float read() {
        float left = 0, right = 0;
        read(left, right);
        return channels == 1 ? left : 0.5f * (left + right);
    }
    void reserveForCallback(int frames) {
        const Params p = params(profile);
        minimum = std::clamp((frames + Frames - 1) / Frames + p.margin, p.floor, 24);
        target = std::max(target, minimum);
    }
    int queuedFrames() const { return count * Frames + (offset < Frames ? Frames - offset : 0); }
    int targetMs() const { return target * 5; }
    uint32_t underruns() const { return missing; }
    /** Packets that arrived after their place was played (too late), since the session started. */
    uint32_t latePackets() const { return late; }
};
} // namespace kl