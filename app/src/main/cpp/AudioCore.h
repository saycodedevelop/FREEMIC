#pragma once
#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstdint>

namespace kl {
constexpr int Rate = 48000, Frames = 240, AudioPort = 40102;
/** IP TOS byte of sender packets: DSCP EF (46 << 2), Wi-Fi voice access category (0.8.4). */
constexpr int AudioTos = 0xB8;
/** KLA1 carries mono (channels=1: microphones, music to older hosts) or interleaved L/R
 *  stereo (channels=2: music senders, only after a STEREO handshake; docs/PROTOCOL.md). */
constexpr int MaxChannels = 2;
constexpr int Header = 24;
constexpr int packetBytes(int channels) { return Header + Frames * channels * 2; }
constexpr int PacketBytes = packetBytes(1);       // 504: mono, unchanged since 0.4
constexpr int StereoPacketBytes = packetBytes(2); // 984: stereo music
static_assert(PacketBytes == 504 && StereoPacketBytes == 984, "KLA1 wire sizes");
inline void put16(uint8_t* b, uint16_t v) { b[0] = v >> 8; b[1] = v & 255; }
inline void put32(uint8_t* b, uint32_t v) { put16(b, v >> 16); put16(b + 2, v & 65535); }
inline uint16_t get16(const uint8_t* b) { return uint16_t(b[0]) << 8 | b[1]; }
inline uint32_t get32(const uint8_t* b) { return uint32_t(get16(b)) << 16 | get16(b + 2); }
/** One 5 ms packet. Samples are kept as the wire's PCM16 (interleaved L/R when stereo), so a
 *  stereo-capable block is no larger than the 0.5.0 mono float block (960 bytes of audio). */
struct Block {
    uint32_t session = 0, sequence = 0, timestamp = 0;
    int channels = 1; // 1 or 2
    std::array<int16_t, Frames * MaxChannels> pcm{};
    /** Interleaved values in use: Frames * channels. */
    int count() const { return Frames * channels; }
    /** Same quantization as the 0.5.0 encoder: clamp to -1..1, scale by 32767, truncate. */
    void set(int index, float value) {
        pcm[index] = static_cast<int16_t>(std::clamp(value, -1.f, 1.f) * 32767.f);
    }
    /** Exactly what the 0.5.0 decoder produced: value / 32768. */
    float sample(int index) const { return pcm[index] * (1.f / 32768.f); }
    void fill(float value) { for (int i = 0; i < count(); ++i) set(i, value); }
};
/** Writes packetBytes(block.channels) bytes and returns that length. */
inline int encode(const Block& block, uint8_t* b) {
    const int channels = block.channels == 2 ? 2 : 1;
    b[0]='K'; b[1]='L'; b[2]='A'; b[3]='1';
    put32(b+4, block.session); put32(b+8, block.sequence); put32(b+12, block.timestamp);
    put32(b+16, Rate); put16(b+20, Frames); b[22]=static_cast<uint8_t>(channels); b[23]=1; // PCM16-BE
    for (int i=0; i<Frames*channels; ++i) put16(b+Header+i*2, static_cast<uint16_t>(block.pcm[i]));
    return packetBytes(channels);
}
/** Accepts exactly 504 bytes with channels=1 or 984 bytes with channels=2. Callers must still
 *  check block.channels against what the session negotiated. */
inline bool decode(const uint8_t* b, int length, Block& block) {
    if (length < Header) return false;
    const int channels = b[22];
    if ((channels != 1 && channels != 2) || length != packetBytes(channels) ||
        b[0]!='K' || b[1]!='L' || b[2]!='A' || b[3]!='1' ||
        get32(b+16) != Rate || get16(b+20) != Frames || b[23]!=1) return false;
    block.session=get32(b+4); block.sequence=get32(b+8); block.timestamp=get32(b+12);
    block.channels=channels;
    for (int i=0; i<Frames*channels; ++i) block.pcm[i] = static_cast<int16_t>(get16(b+Header+i*2));
    return block.session != 0;
}
/** One producer / one consumer. Each side exclusively owns its index. Never reset live. */
template<size_t N> class Queue {
    static_assert((N & (N-1)) == 0, "power of two required");
    std::array<Block, N> blocks{};
    alignas(64) std::atomic<uint32_t> write{0};
    alignas(64) std::atomic<uint32_t> read{0};
public:
    bool push(const Block& b) {
        auto w=write.load(std::memory_order_relaxed);
        if (w-read.load(std::memory_order_acquire) >= N) return false;
        blocks[w & (N-1)]=b; write.store(w+1, std::memory_order_release); return true;
    }
    bool pop(Block& b) {
        auto r=read.load(std::memory_order_relaxed);
        if (r==write.load(std::memory_order_acquire)) return false;
        b=blocks[r & (N-1)]; read.store(r+1, std::memory_order_release); return true;
    }
    uint32_t size() const { return write.load(std::memory_order_acquire)-read.load(std::memory_order_acquire); }
};
struct Effects {
    std::atomic<float> gain{1}, gate{0.f}, echoMs{140}, feedback{0.2f}, echoMix{0},
        reverb{0}, low{1}, mid{1}, high{1};
};
/** Starter DSP: smoothed three-band crossover, soft gate, echo, three comb reverberators. */
class Dsp {
    std::array<float, Rate> echo{};
    std::array<float, 5000> comb1{}, comb2{}, comb3{};
    size_t pos=0, r1=0, r2=0, r3=0;
    float lpLow=0, lpHigh=0, envelope=0, gateGain=1, gain=1, low=1, mid=1, high=1;
public:
    float process(float x, const Effects& e) {
        gain += 0.001f*(e.gain.load(std::memory_order_relaxed)-gain);
        low += 0.001f*(e.low.load(std::memory_order_relaxed)-low);
        mid += 0.001f*(e.mid.load(std::memory_order_relaxed)-mid);
        high += 0.001f*(e.high.load(std::memory_order_relaxed)-high);
        x *= gain;
        envelope = std::max(std::abs(x), envelope*0.9995f);
        float target = envelope >= e.gate.load(std::memory_order_relaxed) ? 1.f : 0.f;
        gateGain += (target > gateGain ? 0.01f : 0.001f)*(target-gateGain);
        x *= gateGain;
        lpLow += 0.02585f*(x-lpLow); // 200 Hz
        lpHigh += 0.32477f*(x-lpHigh); // 3 kHz
        x = low*lpLow + mid*(lpHigh-lpLow) + high*(x-lpHigh);
        const auto delay = static_cast<size_t>(std::clamp(e.echoMs.load(), 5.f, 700.f)*48);
        const float delayed = echo[(pos+echo.size()-delay)%echo.size()];
        echo[pos] = std::clamp(x+delayed*e.feedback.load(), -2.f, 2.f);
        pos=(pos+1)%echo.size();
        const float a=comb1[r1], b=comb2[r2], c=comb3[r3];
        comb1[r1]=x+a*0.61f; comb2[r2]=x+b*0.57f; comb3[r3]=x+c*0.53f;
        r1=(r1+1)%1499; r2=(r2+1)%2081; r3=(r3+1)%2903;
        return std::clamp(x+delayed*e.echoMix.load()+(a+b+c)*0.2f*e.reverb.load(), -1.f, 1.f);
    }
};
/** Click-free microphone mute: a short linear ramp owned by the audio thread.
 *  Apply to the DSP input and output so muted speech never reaches the echo/reverb
 *  state and the stream reaches exact digital silence within RampFrames samples. */
class MuteRamp {
public:
    static constexpr int RampFrames = 240; // 5 ms at 48 kHz
    void reset(bool muted) { position = muted ? 0 : RampFrames; }
    float next(bool muted) {
        position = muted ? std::max(0, position-1) : std::min(RampFrames, position+1);
        return current();
    }
    float current() const { return float(position)/RampFrames; } // Exactly 0 and 1 at the ends.
private:
    int position=RampFrames;
};
/** Per-channel fader (0..2, default 1) and mute (default off) on a main device's mixer.
 *  Control threads write the atomics; the audio callback alone owns `applied` and moves it
 *  toward the target by at most one MuteRamp step per sample, so fader moves and mutes
 *  never click. Lock and allocation free. */
class ChannelControl {
public:
    static constexpr float MaxGain = 2.f;
    static constexpr float Step = 1.f / MuteRamp::RampFrames;
    /** Control thread. Non-finite values are ignored; others are clamped to 0..2. */
    void setGain(float value) {
        if (std::isfinite(value)) gain.store(std::clamp(value, 0.f, MaxGain), std::memory_order_relaxed);
    }
    void setMuted(bool value) { muted.store(value, std::memory_order_relaxed); }
    float gainValue() const { return gain.load(std::memory_order_relaxed); }
    bool mutedValue() const { return muted.load(std::memory_order_relaxed); }
    /** Control thread: back to defaults before the slot is published to a new session. */
    void resetControls() { gain.store(1.f, std::memory_order_relaxed); muted.store(false, std::memory_order_relaxed); }
    /** Audio thread: a new session starts at its target level without a ramp. */
    void snap() { applied = target(); }
    /** Audio thread: the gain for the next sample. */
    float next() {
        const float t = target();
        if (applied < t) applied = std::min(t, applied + Step);
        else if (applied > t) applied = std::max(t, applied - Step);
        return applied;
    }
private:
    float target() const { return muted.load(std::memory_order_relaxed) ? 0.f : gain.load(std::memory_order_relaxed); }
    std::atomic<float> gain{1.f};
    std::atomic<bool> muted{false};
    float applied = 1.f;
};
} // namespace kl