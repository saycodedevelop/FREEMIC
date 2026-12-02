// Opus transport (OpusTransport.h): packet format, round trip, sizes, 10 ms packets, loss
// concealment and late packets. Build with libopus (scripts/build_opus.sh).
#include "OpusTransport.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <vector>
using namespace kl;

static constexpr double Pi = 3.14159265358979323846;
/** A voice-like test signal: two tones with a slow amplitude wobble. */
static float voice(long n) {
    const double t = double(n) / Rate;
    return float((0.25 * std::sin(2 * Pi * 220 * t) + 0.12 * std::sin(2 * Pi * 1330 * t)) * (0.75 + 0.25 * std::sin(2 * Pi * 3 * t)));
}
static Block block(uint32_t sequence, int channels) {
    Block b;
    b.session = 77; b.sequence = sequence; b.timestamp = sequence * Frames; b.channels = channels;
    for (int i = 0; i < Frames; ++i) for (int c = 0; c < channels; ++c) b.set(i * channels + c, voice(long(sequence) * Frames + i) * (c ? 0.8f : 1.f));
    return b;
}

/** Sends [count] blocks through a sender and receiver; returns the decoded mono signal and the payload bytes. */
struct Run { std::vector<float> out; long payload = 0; int packets = 0; };
static Run roundTrip(int channels, int blocks, int bitrate, int count, int dropEvery = 0) {
    OpusSender sender; OpusReceiver receiver;
    assert(sender.configure(channels, blocks, bitrate, false));
    std::vector<uint8_t> packet(MaxPacketBytes);
    Run run;
    std::vector<float> out(size_t(count) * Frames, 0.f);
    for (int s = 0; s < count; ++s) {
        const int length = sender.push(block(uint32_t(s), channels), packet.data());
        assert(length >= 0);
        if (length == 0) continue;
        ++run.packets; run.payload += length - Header;
        if (dropEvery && run.packets % dropEvery == 0) continue; // lost on the Wi-Fi
        PacketInfo info;
        assert(parsePacket(packet.data(), length, info));
        assert(info.format == FormatOpus && info.frames == blocks * Frames && info.channels == channels);
        Block decoded[OpusReceiver::MaxBlocks];
        const int n = receiver.decode(info, decoded);
        for (int i = 0; i < n; ++i) {
            const auto& d = decoded[i];
            assert(d.session == 77 && d.channels == channels && d.timestamp == d.sequence * Frames);
            if (d.sequence < uint32_t(count)) for (int f = 0; f < Frames; ++f) out[size_t(d.sequence) * Frames + f] = d.sample(f * channels);
        }
    }
    run.out = std::move(out);
    return run;
}
/** SNR in dB of the decoded signal against the source, after the codec's fixed delay. */
static double snr(const std::vector<float>& out, int delay, long from) {
    double signal = 0, noise = 0;
    for (long n = from; n < long(out.size()); ++n) {
        const double x = voice(n - delay), e = out[size_t(n)] - x;
        signal += x * x; noise += e * e;
    }
    return 10 * std::log10(signal / std::max(noise, 1e-12));
}
static int bestDelay(const std::vector<float>& out) {
    int best = 0; double top = -1e9;
    for (int d = 0; d <= 480; ++d) { const double s = snr(out, d, Rate / 2); if (s > top) { top = s; best = d; } }
    return best;
}

static void packetsParse() {
    uint8_t b[MaxPacketBytes] = {};
    const Block pcm = block(5, 1);
    PacketInfo info;
    assert(parsePacket(b, encode(pcm, b), info) && info.format == FormatPcm16 && info.sequence == 5);
    assert(!parsePacket(b, PacketBytes - 1, info));
    b[23] = FormatOpus; put16(b + 20, 480);
    assert(parsePacket(b, Header + 60, info) && info.format == FormatOpus && info.frames == 480 && info.payloadBytes == 60);
    assert(!parsePacket(b, Header, info));                  // no payload
    assert(!parsePacket(b, Header + MaxOpusPayload + 1, info));
    put16(b + 20, 360); assert(!parsePacket(b, Header + 60, info)); // 7.5 ms is not offered
    put16(b + 20, 240); b[23] = 9; assert(!parsePacket(b, Header + 60, info)); // unknown format
    // A PCM-only receiver (AudioCore decode) never takes an Opus packet.
    b[23] = FormatOpus; Block ignored; assert(!decode(b, PacketBytes, ignored));
}
static void monoVoiceRoundTrip() {
    for (int blocks : {1, 2}) {
        const Run run = roundTrip(1, blocks, 64000, 400);
        const int delay = bestDelay(run.out);
        const double quality = snr(run.out, delay, Rate / 2);
        const double bytes = double(run.payload) / run.packets;
        std::fprintf(stderr, "mono %d ms: %.0f bytes/packet, delay %d samples, SNR %.1f dB\n", blocks * 5, bytes, delay, quality);
        assert(run.packets == 400 / blocks);
        assert(quality > 12);                    // transparent enough for a voice channel
        assert(delay <= 240);                    // 2.5 ms look-ahead (plus resampler slack)
        assert(bytes < 45 * blocks);             // 64 kbit/s: 40 bytes per 5 ms (PCM: 480)
    }
}
static void stereoMusicRoundTrip() {
    const Run run = roundTrip(2, 2, 160000, 400);
    const double bytes = double(run.payload) / run.packets;
    std::fprintf(stderr, "stereo 10 ms: %.0f bytes/packet (PCM: 2 x 960)\n", bytes);
    assert(bytes < 220 && bytes > 120);
    assert(snr(run.out, bestDelay(run.out), Rate / 2) > 12);
}
static void lossIsConcealedAndLatePacketsDropped() {
    // Every 10th 5 ms packet lost: the receiver fills each with one concealed Block, so every
    // Block of the stream arrives (in order) and the audio stays finite and close to the source.
    OpusSender sender; OpusReceiver receiver;
    sender.configure(1, 1, 64000, false);
    std::vector<uint8_t> packet(MaxPacketBytes), late;
    uint32_t next = 0; int concealed = 0;
    for (int s = 0; s < 300; ++s) {
        const int length = sender.push(block(uint32_t(s), 1), packet.data());
        if (s % 10 == 9) { late.assign(packet.begin(), packet.begin() + length); continue; }
        PacketInfo info; parsePacket(packet.data(), length, info);
        Block out[OpusReceiver::MaxBlocks];
        const int n = receiver.decode(info, out);
        for (int i = 0; i < n; ++i) {
            assert(out[i].sequence == next); ++next;
            for (int f = 0; f < Frames; ++f) assert(std::isfinite(out[i].sample(f)));
        }
        if (n == 2) ++concealed;
        // The lost packet shows up late: dropped, the stream stays in order.
        if (s % 10 == 0 && !late.empty()) { PacketInfo old; parsePacket(late.data(), int(late.size()), old); assert(receiver.decode(old, out) == 0); }
    }
    // 30 losses; the last one (block 299) has no later packet to conceal it.
    assert(next == 299 && concealed == 29);
    // A long gap (more than MaxGapBlocks) is left to the playout buffer.
    for (int s = 300; s < 320; ++s) sender.push(block(uint32_t(s), 1), packet.data());
    const int length = sender.push(block(320, 1), packet.data());
    PacketInfo info; parsePacket(packet.data(), length, info);
    Block out[OpusReceiver::MaxBlocks];
    assert(receiver.decode(info, out) == 1 && out[0].sequence == 320);
    // A new session in the slot starts over.
    Block other = block(5, 1); other.session = 78;
    OpusSender fresh; fresh.configure(1, 1, 64000, false);
    const int l2 = fresh.push(other, packet.data());
    parsePacket(packet.data(), l2, info);
    assert(receiver.decode(info, out) == 1 && out[0].session == 78 && out[0].sequence == 5);
}
static void lossQuality() {
    const Run clean = roundTrip(1, 1, 64000, 400);
    const Run lossy = roundTrip(1, 1, 64000, 400, 20); // 5 % loss, concealed
    const int delay = bestDelay(clean.out);
    std::fprintf(stderr, "5%% loss: SNR %.1f dB (clean %.1f dB)\n", snr(lossy.out, delay, Rate / 2), snr(clean.out, delay, Rate / 2));
    assert(snr(lossy.out, delay, Rate / 2) > 3);
}

int main() {
    packetsParse();
    monoVoiceRoundTrip();
    stereoMusicRoundTrip();
    lossIsConcealedAndLatePacketsDropped();
    lossQuality();
    std::puts("opus transport tests passed");
}
