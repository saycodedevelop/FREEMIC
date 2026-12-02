#pragma once
// Opus transport (0.8.3, docs/PROTOCOL.md "CODECS / CODEC"): a sender that the main device asked
// for Opus sends the same 24-byte KLA1 header with format 2 and an Opus packet as the payload,
// carrying 5 ms (frames = 240) or 10 ms (frames = 480) of audio. The main device decodes it back
// into 5 ms Blocks for the playout buffer, filling short gaps with Opus' own loss concealment.
// Shared by the Android sender and main device (Engine.cpp) and the PC main device (mixer.cpp).
#include "AudioCore.h"
#include <opus.h>

namespace kl {
constexpr uint8_t FormatPcm16 = 1, FormatOpus = 2;
/** Largest Opus payload accepted (a 10 ms stereo packet at 256 kbit/s is ~320 bytes). */
constexpr int MaxOpusPayload = 1000;
constexpr int MaxPacketBytes = Header + MaxOpusPayload;
static_assert(MaxPacketBytes >= StereoPacketBytes, "a receive buffer for any packet");

/** The header fields of any KLA1 packet (PCM or Opus); payload points into the packet. */
struct PacketInfo {
    uint32_t session = 0, sequence = 0, timestamp = 0;
    int channels = 1, frames = Frames, format = FormatPcm16;
    const uint8_t* payload = nullptr;
    int payloadBytes = 0;
};
/** Valid PCM packets (exactly 504/984 bytes) and Opus packets (frames 240 or 480, 1..MaxOpusPayload
 *  payload bytes). Callers still check session, address and channels against the session. */
inline bool parsePacket(const uint8_t* b, int length, PacketInfo& info) {
    if (length < Header || b[0] != 'K' || b[1] != 'L' || b[2] != 'A' || b[3] != '1' || get32(b + 16) != Rate) return false;
    info.session = get32(b + 4); info.sequence = get32(b + 8); info.timestamp = get32(b + 12);
    info.frames = get16(b + 20); info.channels = b[22]; info.format = b[23];
    info.payload = b + Header; info.payloadBytes = length - Header;
    if (info.session == 0 || (info.channels != 1 && info.channels != 2)) return false;
    if (info.format == FormatPcm16) return info.frames == Frames && length == packetBytes(info.channels);
    if (info.format == FormatOpus)
        return (info.frames == Frames || info.frames == 2 * Frames) && info.payloadBytes >= 1 && info.payloadBytes <= MaxOpusPayload;
    return false;
}

/**
 * Sender: collects 5 ms Blocks and encodes them into Opus packets of [blocks] (1 or 2) Blocks.
 * CELT in its restricted low-delay mode (2.5 ms look-ahead, no speech mode switching), so a 5 ms
 * packet adds about 2.5 ms and a 10 ms packet about 7.5 ms to the PCM path. One thread only (the
 * network thread); configure() allocates, push() does not.
 */
class OpusSender {
public:
    OpusSender() = default;
    OpusSender(const OpusSender&) = delete;
    OpusSender& operator=(const OpusSender&) = delete;
    ~OpusSender() { if (encoder) opus_encoder_destroy(encoder); }
    /** [channels] 1/2, [blocks] 1 (5 ms) or 2 (10 ms), [bitrate] bit/s. False if Opus refused. */
    bool configure(int channelCount, int blockCount, int bitrate, bool music) {
        channelCount = channelCount == 2 ? 2 : 1;
        if (!encoder || channelCount != channels) {
            if (encoder) opus_encoder_destroy(encoder);
            int error = OPUS_OK;
            encoder = opus_encoder_create(Rate, channelCount, OPUS_APPLICATION_RESTRICTED_LOWDELAY, &error);
            if (error != OPUS_OK || !encoder) { encoder = nullptr; channels = 0; return false; }
            channels = channelCount;
        }
        blocks = blockCount == 2 ? 2 : 1;
        pending = 0;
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
        const int bytes = opus_encode(encoder, pcm.data(), frames, out + Header, MaxOpusPayload);
        if (bytes < 1) return -1;
        out[0] = 'K'; out[1] = 'L'; out[2] = 'A'; out[3] = '1';
        put32(out + 4, session); put32(out + 8, sequence); put32(out + 12, timestamp);
        put32(out + 16, Rate); put16(out + 20, static_cast<uint16_t>(frames));
        out[22] = static_cast<uint8_t>(channels); out[23] = FormatOpus;
        return Header + bytes;
    }
private:
    OpusEncoder* encoder = nullptr;
    int channels = 0, blocks = 1, pending = 0;
    uint32_t session = 0, sequence = 0, timestamp = 0;
    std::array<int16_t, 2 * Frames * MaxChannels> pcm{};
};

/**
 * Main device: decodes one session's Opus packets, in arrival order, into 5 ms Blocks. A gap of
 * up to [MaxGapBlocks] missing Blocks before a packet is filled with Opus loss concealment (the
 * decoder's own extrapolation, smoother than the playout buffer's); longer gaps are left to the
 * playout buffer. A packet older than one already decoded (reordered or repeated) is dropped, so
 * the decoder state always moves forward. One thread only (the receive thread).
 */
class OpusReceiver {
public:
    static constexpr int MaxGapBlocks = 4;
    static constexpr int MaxBlocks = MaxGapBlocks + 2;
    OpusReceiver() = default;
    OpusReceiver(const OpusReceiver&) = delete;
    OpusReceiver& operator=(const OpusReceiver&) = delete;
    ~OpusReceiver() { if (decoder) opus_decoder_destroy(decoder); }
    /** Writes up to MaxBlocks Blocks to [out] and returns how many (0: dropped or not decodable). */
    int decode(const PacketInfo& packet, Block* out) {
        if (packet.format != FormatOpus) return 0;
        if (!decoder || packet.channels != channels || packet.session != session) {
            if (!reset(packet.channels)) return 0;
            session = packet.session;
        }
        int written = 0;
        if (started) {
            const int32_t ahead = static_cast<int32_t>(packet.sequence - expected);
            if (ahead < 0) return 0; // late or repeated: already concealed or played
            if (ahead > 0 && ahead <= MaxGapBlocks) {
                const int concealed = opus_decode(decoder, nullptr, 0, pcm.data(), ahead * Frames, 0);
                if (concealed == ahead * Frames) {
                    for (int i = 0; i < ahead; ++i)
                        fill(out[written++], expected + uint32_t(i), packet.timestamp - uint32_t((ahead - i) * Frames), i);
                }
            }
        }
        const int frames = opus_decode(decoder, packet.payload, packet.payloadBytes, pcm.data(), packet.frames, 0);
        if (frames != packet.frames) return written;
        for (int i = 0; i < frames / Frames; ++i)
            fill(out[written++], packet.sequence + uint32_t(i), packet.timestamp + uint32_t(i * Frames), i);
        started = true;
        expected = packet.sequence + uint32_t(frames / Frames);
        return written;
    }
    /** Forgets the stream (a new session in the slot). */
    void clear() { started = false; session = 0; }
private:
    bool reset(int channelCount) {
        if (decoder) opus_decoder_destroy(decoder);
        int error = OPUS_OK;
        decoder = opus_decoder_create(Rate, channelCount, &error);
        if (error != OPUS_OK || !decoder) { decoder = nullptr; channels = 0; return false; }
        channels = channelCount; started = false;
        return true;
    }
    void fill(Block& block, uint32_t sequence, uint32_t timestamp, int index) const {
        block.session = session; block.sequence = sequence; block.timestamp = timestamp; block.channels = channels;
        std::copy_n(pcm.begin() + index * Frames * channels, Frames * channels, block.pcm.begin());
    }
    OpusDecoder* decoder = nullptr;
    int channels = 0;
    uint32_t session = 0, expected = 0;
    bool started = false;
    std::array<int16_t, MaxGapBlocks * Frames * MaxChannels> pcm{};
};
} // namespace kl
