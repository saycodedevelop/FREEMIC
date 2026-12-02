#pragma once
// Opus transport (0.8.3, docs/PROTOCOL.md "CODECS / CODEC"): a sender that the main device asked
// for Opus sends the same 24-byte KLA1 header with format 2 and an Opus packet as the payload,
// carrying 5 ms (frames = 240) or 10 ms (frames = 480) of audio. The main device decodes it back
// into 5 ms Blocks for the playout buffer, filling short gaps with Opus' own loss concealment.
// 0.8.7: format 3 also carries the previous packet (redundancy, "RED"), so one lost packet is
// rebuilt from the next one without any wait; and a music channel can wait a little for a packet
// that was asked for again (docs/PROTOCOL.md "Resend").
// Shared by the Android sender and main device (Engine.cpp) and the PC main device (mixer.cpp).
#include "AudioCore.h"
#include <opus.h>
#include <cstring>

namespace kl {
constexpr uint8_t FormatPcm16 = 1, FormatOpus = 2, FormatOpusRed = 3;
/** Largest Opus payload accepted (a 10 ms stereo packet at 256 kbit/s is ~320 bytes). */
constexpr int MaxOpusPayload = 1000;
/** Format 3 payload: primary length u16 | the packet's own Opus data | the previous packet's
 *  (the packet `frames` earlier; empty for the first packet after a codec change). */
constexpr int MaxRedPayload = 2 + 2 * MaxOpusPayload;
constexpr int MaxPacketBytes = Header + MaxRedPayload;
static_assert(MaxPacketBytes >= StereoPacketBytes, "a receive buffer for any packet");

/** The header fields of any KLA1 packet (PCM or Opus); payload points into the packet. */
struct PacketInfo {
    uint32_t session = 0, sequence = 0, timestamp = 0;
    int channels = 1, frames = Frames, format = FormatPcm16;
    /** PCM samples, or the packet's own Opus data (formats 2 and 3). */
    const uint8_t* payload = nullptr;
    int payloadBytes = 0;
    /** Format 3: the previous packet's Opus data (none when previousBytes is 0). */
    const uint8_t* previous = nullptr;
    int previousBytes = 0;
    bool opus() const { return format == FormatOpus || format == FormatOpusRed; }
};
/** Valid PCM packets (exactly 504/984 bytes) and Opus packets (frames 240 or 480, 1..MaxOpusPayload
 *  bytes of Opus data, format 3 with at most as much again for the previous packet). Callers still
 *  check session, address and channels against the session. */
inline bool parsePacket(const uint8_t* b, int length, PacketInfo& info) {
    if (length < Header || b[0] != 'K' || b[1] != 'L' || b[2] != 'A' || b[3] != '1' || get32(b + 16) != Rate) return false;
    info.session = get32(b + 4); info.sequence = get32(b + 8); info.timestamp = get32(b + 12);
    info.frames = get16(b + 20); info.channels = b[22]; info.format = b[23];
    info.payload = b + Header; info.payloadBytes = length - Header;
    info.previous = nullptr; info.previousBytes = 0;
    if (info.session == 0 || (info.channels != 1 && info.channels != 2)) return false;
    if (info.format == FormatPcm16) return info.frames == Frames && length == packetBytes(info.channels);
    const bool lengthOk = info.frames == Frames || info.frames == 2 * Frames;
    if (info.format == FormatOpus)
        return lengthOk && info.payloadBytes >= 1 && info.payloadBytes <= MaxOpusPayload;
    if (info.format == FormatOpusRed) {
        if (!lengthOk || info.payloadBytes < 3 || info.payloadBytes > MaxRedPayload) return false;
        const int own = get16(b + Header), previous = info.payloadBytes - 2 - own;
        if (own < 1 || own > MaxOpusPayload || previous < 0 || previous > MaxOpusPayload) return false;
        info.payload = b + Header + 2; info.payloadBytes = own;
        if (previous > 0) { info.previous = info.payload + own; info.previousBytes = previous; }
        return true;
    }
    return false;
}

/** Blocks right before a format 3 packet that its attached previous packet fills (0: none). */
inline int carriedBlocks(const uint8_t* previous, int previousBytes, int frames) {
    if (!previous || previousBytes < 1) return 0;
    return opus_packet_get_nb_samples(previous, previousBytes, Rate) == frames ? frames / Frames : 0;
}
inline int carriedBlocks(const PacketInfo& p) { return p.opus() ? carriedBlocks(p.previous, p.previousBytes, p.frames) : 0; }
/** Room the playout buffer keeps beyond an Opus hold: the packet that showed the gap, one audio
 *  callback and some jitter. */
constexpr int HoldMarginMs = 30;
/** How long a channel's Opus gaps may wait for resent packets (OpusReceiver::setHold): only when the
 *  sender resends Opus (0.8.7, RED) and the channel plays from the stable buffer (music), and only
 *  as long as its reserve ([bufferMs], the playout target) covers. Microphones never wait. */
inline int opusHoldMs(bool senderResends, bool stable, int bufferMs) {
    return senderResends && stable ? std::clamp(bufferMs - HoldMarginMs, 0, 100) : 0;
}

/**
 * Sender: collects 5 ms Blocks and encodes them into Opus packets of [blocks] (1 or 2) Blocks.
 * CELT in its restricted low-delay mode (2.5 ms look-ahead, no speech mode switching), so a 5 ms
 * packet adds about 2.5 ms and a 10 ms packet about 7.5 ms to the PCM path. With [red] (0.8.7)
 * every packet also carries the previous one (format 3). One thread only (the network thread);
 * configure() allocates, push() does not.
 */
class OpusSender {
public:
    OpusSender() = default;
    OpusSender(const OpusSender&) = delete;
    OpusSender& operator=(const OpusSender&) = delete;
    ~OpusSender() { if (encoder) opus_encoder_destroy(encoder); }
    /** [channels] 1/2, [blocks] 1 (5 ms) or 2 (10 ms), [bitrate] bit/s. False if Opus refused. */
    bool configure(int channelCount, int blockCount, int bitrate, bool music, bool withPrevious = false) {
        channelCount = channelCount == 2 ? 2 : 1;
        if (!encoder || channelCount != channels) {
            if (encoder) opus_encoder_destroy(encoder);
            int error = OPUS_OK;
            encoder = opus_encoder_create(Rate, channelCount, OPUS_APPLICATION_RESTRICTED_LOWDELAY, &error);
            if (error != OPUS_OK || !encoder) { encoder = nullptr; channels = 0; return false; }
            channels = channelCount;
        }
        blocks = blockCount == 2 ? 2 : 1;
        pending = 0; red = withPrevious; previousBytes = 0;
        opus_encoder_ctl(encoder, OPUS_SET_BITRATE(std::clamp(bitrate, 16000, 510000)));
        opus_encoder_ctl(encoder, OPUS_SET_COMPLEXITY(5));
        opus_encoder_ctl(encoder, OPUS_SET_SIGNAL(music ? OPUS_SIGNAL_MUSIC : OPUS_SIGNAL_VOICE));
        return true;
    }
    bool ready() const { return encoder != nullptr; }
    int blockCount() const { return blocks; }
    /** Adds one Block (its channels must match). When a packet is complete it is written to [out]
     *  (MaxPacketBytes) and its length returned; 0 while collecting, -1 on an encoder error. */
    int push(const Block& block, uint8_t* out) {
        if (!encoder || block.channels != channels) return -1;
        if (pending == 0) { session = block.session; sequence = block.sequence; timestamp = block.timestamp; }
        std::copy_n(block.pcm.begin(), Frames * channels, pcm.begin() + pending * Frames * channels);
        if (++pending < blocks) return 0;
        pending = 0;
        const int frames = blocks * Frames;
        uint8_t* data = out + Header + (red ? 2 : 0);
        const int bytes = opus_encode(encoder, pcm.data(), frames, data, MaxOpusPayload);
        if (bytes < 1) return -1;
        out[0] = 'K'; out[1] = 'L'; out[2] = 'A'; out[3] = '1';
        put32(out + 4, session); put32(out + 8, sequence); put32(out + 12, timestamp);
        put32(out + 16, Rate); put16(out + 20, static_cast<uint16_t>(frames));
        out[22] = static_cast<uint8_t>(channels);
        if (!red) { out[23] = FormatOpus; return Header + bytes; }
        out[23] = FormatOpusRed;
        put16(out + Header, static_cast<uint16_t>(bytes));
        // Only the packet right before this one (the same session, no gap) is attached.
        const int attached = previousBytes > 0 && previousSession == session &&
                             previousSequence + uint32_t(blocks) == sequence ? previousBytes : 0;
        std::memcpy(data + bytes, previous.data(), size_t(attached));
        std::memcpy(previous.data(), data, size_t(bytes));
        previousBytes = bytes; previousSequence = sequence; previousSession = session;
        return Header + 2 + bytes + attached;
    }
private:
    OpusEncoder* encoder = nullptr;
    int channels = 0, blocks = 1, pending = 0;
    uint32_t session = 0, sequence = 0, timestamp = 0;
    std::array<int16_t, 2 * Frames * MaxChannels> pcm{};
    // 0.8.7: the last packet's Opus data, attached to the next one.
    bool red = false;
    std::array<uint8_t, MaxOpusPayload> previous{};
    int previousBytes = 0;
    uint32_t previousSequence = 0, previousSession = 0;
};

/**
 * Main device: decodes one session's Opus packets into 5 ms Blocks, in sequence order.
 *  - A gap before a packet is filled from the previous packet it carries (format 3), else (up to
 *    [MaxGapBlocks] Blocks) with Opus loss concealment, smoother than the playout buffer's; longer
 *    gaps are left to the playout buffer.
 *  - With a hold (0.8.7, music channels whose sender resends Opus), packets after a gap wait up to
 *    the hold for the missing ones (asked for again, Resend.h), then go on with concealment. The
 *    playout buffer keeps playing from its reserve meanwhile, so the hold must stay below it.
 *  - A packet older than one already decoded (reordered or repeated) is dropped, so the decoder
 *    state always moves forward.
 * One thread only (the receive thread).
 */
class OpusReceiver {
public:
    static constexpr int MaxGapBlocks = 4;
    /** Packets held at most while a gap waits, and the longest hold. */
    static constexpr int MaxHeld = 16, MaxHoldMs = 100;
    static_assert(MaxHeld <= 32, "one bit per held slot");
    /** Gaps longer than this (in Blocks) are an outage: never waited for (as Resend.h MaxGap). */
    static constexpr int MaxWaitBlocks = 48;
    OpusReceiver() = default;
    OpusReceiver(const OpusReceiver&) = delete;
    OpusReceiver& operator=(const OpusReceiver&) = delete;
    ~OpusReceiver() { if (decoder) opus_decoder_destroy(decoder); }
    /** How long a gap may wait for packets that were asked for again; 0 decodes at once. */
    void setHold(int ms) { hold = std::clamp(ms, 0, MaxHoldMs); }
    int holdMs() const { return hold; }
    /** One arriving packet at [now] ms: calls emit(const Block&) for every Block decoded, in order. */
    template<class Emit> void receive(const PacketInfo& packet, int64_t now, Emit&& emit) {
        if (!packet.opus()) return;
        if (!decoder || packet.channels != channels || packet.session != session) {
            if (!reset(packet.channels)) return;
            session = packet.session;
        }
        const View view = viewOf(packet);
        if (!started) { decode(view, emit); drain(now, emit); return; }
        const int32_t ahead = static_cast<int32_t>(packet.sequence - expected);
        if (ahead < 0) return; // late or repeated: already concealed or played
        if (ahead == 0) { decode(view, emit); drain(now, emit); return; }
        // A gap before this packet: wait for it (or behind packets already waiting), else go on.
        if (heldCount > 0 || (hold > 0 && ahead <= MaxWaitBlocks && ahead > covers(view, ahead))) {
            if (heldCount == MaxHeld) giveUp(now, emit);
            if (heldCount < MaxHeld && static_cast<int32_t>(packet.sequence - expected) > 0) { store(view, now); return; }
            if (static_cast<int32_t>(packet.sequence - expected) < 0) return;
        }
        decode(view, emit);
        drain(now, emit);
    }
    /** Decodes packets whose wait ran out (call regularly, e.g. every loop of the receive thread). */
    template<class Emit> void flush(int64_t now, Emit&& emit) { drain(now, emit); }
    /** Packets waiting for an earlier one. */
    int held() const { return heldCount; }
    /** Blocks filled with Opus loss concealment, and filled from the next packet (format 3). */
    uint32_t concealedBlocks() const { return concealedCount; }
    uint32_t filledBlocks() const { return carriedCount; }
    /** Forgets the stream (a new session in the slot). */
    void clear() { started = false; session = 0; heldCount = 0; used = 0; }
private:
    struct View {
        uint32_t sequence = 0, timestamp = 0;
        int frames = Frames;
        const uint8_t* data = nullptr; int bytes = 0;
        const uint8_t* previous = nullptr; int previousBytes = 0;
    };
    struct Held {
        uint32_t sequence = 0, timestamp = 0;
        int frames = Frames, bytes = 0, previousBytes = 0;
        int64_t since = 0;
        std::array<uint8_t, 2 * MaxOpusPayload> data{};
    };
    static View viewOf(const PacketInfo& p) {
        return View{p.sequence, p.timestamp, p.frames, p.payload, p.payloadBytes, p.previous, p.previousBytes};
    }
    static View viewOf(const Held& h) {
        return View{h.sequence, h.timestamp, h.frames, h.data.data(), h.bytes,
                    h.previousBytes ? h.data.data() + h.bytes : nullptr, h.previousBytes};
    }
    /** Blocks of a gap of [ahead] Blocks that the packet's attached previous packet fills. */
    static int covers(const View& v, int32_t ahead) {
        const int blocks = carriedBlocks(v.previous, v.previousBytes, v.frames);
        return ahead >= blocks ? blocks : 0;
    }
    void store(const View& v, int64_t now) {
        // Kept in sequence order (indices into held_); a repeat of a held packet is dropped.
        int at = heldCount;
        for (int i = 0; i < heldCount; ++i) {
            const int32_t after = static_cast<int32_t>(v.sequence - held_[size_t(order[size_t(i)])].sequence);
            if (after == 0) return;
            if (after < 0) { at = i; break; }
        }
        int slot = 0;
        while (used & (1u << slot)) ++slot;
        used |= 1u << slot;
        for (int i = heldCount; i > at; --i) order[size_t(i)] = order[size_t(i - 1)];
        order[size_t(at)] = slot;
        Held& h = held_[size_t(slot)];
        h.sequence = v.sequence; h.timestamp = v.timestamp; h.frames = v.frames; h.since = now;
        h.bytes = v.bytes; h.previousBytes = v.previousBytes;
        std::memcpy(h.data.data(), v.data, size_t(v.bytes));
        if (v.previousBytes) std::memcpy(h.data.data() + v.bytes, v.previous, size_t(v.previousBytes));
        ++heldCount;
    }
    void pop() {
        used &= ~(1u << order[0]);
        for (int i = 0; i + 1 < heldCount; ++i) order[size_t(i)] = order[size_t(i + 1)];
        --heldCount;
    }
    const Held& front() const { return held_[size_t(order[0])]; }
    /** Decodes held packets that follow on, are filled by what they carry, or waited long enough. */
    template<class Emit> void drain(int64_t now, Emit& emit) {
        while (heldCount > 0) {
            const Held& next = front();
            const int32_t ahead = static_cast<int32_t>(next.sequence - expected);
            if (ahead < 0) { pop(); continue; } // decoded meanwhile
            const View view = viewOf(next);
            if (ahead > 0 && ahead > covers(view, ahead) && now - next.since < hold) return;
            decode(view, emit);
            pop();
        }
    }
    /** The oldest gap stops waiting (the held packets are full). */
    template<class Emit> void giveUp(int64_t now, Emit& emit) {
        if (heldCount == 0) return;
        decode(viewOf(front()), emit);
        pop();
        drain(now, emit);
    }
    template<class Emit> void decode(const View& v, Emit& emit) {
        if (started) {
            const int32_t ahead = static_cast<int32_t>(v.sequence - expected);
            if (ahead < 0) return;
            if (ahead > 0) {
                const int filled = covers(v, ahead);
                const int concealed = ahead - filled;
                if (concealed > 0 && concealed <= MaxGapBlocks &&
                    opus_decode(decoder, nullptr, 0, pcm.data(), concealed * Frames, 0) == concealed * Frames) {
                    for (int i = 0; i < concealed; ++i)
                        emit(fill(expected + uint32_t(i), v.timestamp - uint32_t((ahead - i) * Frames), i));
                    concealedCount += uint32_t(concealed);
                }
                if (filled > 0 && opus_decode(decoder, v.previous, v.previousBytes, pcm.data(), filled * Frames, 0) == filled * Frames) {
                    for (int i = 0; i < filled; ++i)
                        emit(fill(v.sequence - uint32_t(filled - i), v.timestamp - uint32_t((filled - i) * Frames), i));
                    carriedCount += uint32_t(filled);
                }
            }
        }
        const int frames = opus_decode(decoder, v.data, v.bytes, pcm.data(), v.frames, 0);
        if (frames != v.frames) return;
        for (int i = 0; i < frames / Frames; ++i)
            emit(fill(v.sequence + uint32_t(i), v.timestamp + uint32_t(i * Frames), i));
        started = true;
        expected = v.sequence + uint32_t(frames / Frames);
    }
    bool reset(int channelCount) {
        if (decoder) opus_decoder_destroy(decoder);
        int error = OPUS_OK;
        decoder = opus_decoder_create(Rate, channelCount, &error);
        if (error != OPUS_OK || !decoder) { decoder = nullptr; channels = 0; return false; }
        channels = channelCount; started = false; heldCount = 0; used = 0;
        return true;
    }
    Block fill(uint32_t sequence, uint32_t timestamp, int index) const {
        Block block;
        block.session = session; block.sequence = sequence; block.timestamp = timestamp; block.channels = channels;
        std::copy_n(pcm.begin() + index * Frames * channels, Frames * channels, block.pcm.begin());
        return block;
    }
    OpusDecoder* decoder = nullptr;
    int channels = 0, hold = 0;
    uint32_t session = 0, expected = 0, concealedCount = 0, carriedCount = 0;
    bool started = false;
    std::array<int16_t, MaxGapBlocks * Frames * MaxChannels> pcm{};
    std::array<Held, MaxHeld> held_{};
    std::array<int, MaxHeld> order{}; // held_ indices in sequence order
    uint32_t used = 0;                // held_ slots in use (MaxHeld <= 32)
    int heldCount = 0;
};
} // namespace kl
