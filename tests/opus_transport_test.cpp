// Opus transport (OpusTransport.h): packet format, round trip, sizes, 10 ms packets, loss
// concealment and late packets; 0.8.7: the previous packet attached (format 3), music waiting for
// resent packets, and a lossy music link end to end. Build with libopus (scripts/build_opus.sh).
#include "OpusTransport.h"
#include "PlayoutBuffer.h"
#include "Resend.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <deque>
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
static PacketInfo info(const std::vector<uint8_t>& packet, int length) {
    PacketInfo i;
    assert(parsePacket(packet.data(), length, i));
    return i;
}

/** Sends [count] blocks through a sender and receiver; returns the decoded mono signal and the payload bytes. */
struct Run { std::vector<float> out; long payload = 0; int packets = 0; uint32_t concealed = 0, filled = 0; };
static Run roundTrip(int channels, int blocks, int bitrate, int count, int dropEvery = 0, bool red = false) {
    OpusSender sender; OpusReceiver receiver;
    assert(sender.configure(channels, blocks, bitrate, false, red));
    std::vector<uint8_t> packet(MaxPacketBytes);
    Run run;
    std::vector<float> out(size_t(count) * Frames, 0.f);
    uint32_t next = 0;
    for (int s = 0; s < count; ++s) {
        const int length = sender.push(block(uint32_t(s), channels), packet.data());
        assert(length >= 0);
        if (length == 0) continue;
        ++run.packets; run.payload += length - Header;
        if (dropEvery && run.packets % dropEvery == 0) continue; // lost on the Wi-Fi
        const PacketInfo p = info(packet, length);
        assert(p.format == (red ? FormatOpusRed : FormatOpus) && p.frames == blocks * Frames && p.channels == channels);
        receiver.receive(p, s, [&](const Block& d) {
            assert(d.session == 77 && d.channels == channels && d.timestamp == d.sequence * Frames);
            assert(d.sequence == next); ++next; // always in order
            if (d.sequence < uint32_t(count)) for (int f = 0; f < Frames; ++f) out[size_t(d.sequence) * Frames + f] = d.sample(f * channels);
        });
    }
    run.out = std::move(out);
    run.concealed = receiver.concealedBlocks(); run.filled = receiver.filledBlocks();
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
    assert(parsePacket(b, encode(pcm, b), info) && info.format == FormatPcm16 && info.sequence == 5 && !info.opus());
    assert(!parsePacket(b, PacketBytes - 1, info));
    b[23] = FormatOpus; put16(b + 20, 480);
    assert(parsePacket(b, Header + 60, info) && info.format == FormatOpus && info.frames == 480 && info.payloadBytes == 60);
    assert(info.opus() && info.previous == nullptr && info.previousBytes == 0);
    assert(!parsePacket(b, Header, info));                  // no payload
    assert(!parsePacket(b, Header + MaxOpusPayload + 1, info));
    put16(b + 20, 360); assert(!parsePacket(b, Header + 60, info)); // 7.5 ms is not offered
    put16(b + 20, 240); b[23] = 9; assert(!parsePacket(b, Header + 60, info)); // unknown format
    // A PCM-only receiver (AudioCore decode) never takes an Opus packet.
    b[23] = FormatOpus; Block ignored; assert(!decode(b, PacketBytes, ignored));
    // Format 3 (0.8.7): own length, own data, then the previous packet's data (maybe none).
    b[23] = FormatOpusRed; put16(b + Header, 40);
    assert(parsePacket(b, Header + 2 + 40 + 30, info) && info.format == FormatOpusRed && info.opus());
    assert(info.payload == b + Header + 2 && info.payloadBytes == 40);
    assert(info.previous == b + Header + 42 && info.previousBytes == 30);
    assert(parsePacket(b, Header + 2 + 40, info) && info.payloadBytes == 40 && info.previous == nullptr && info.previousBytes == 0);
    assert(!parsePacket(b, Header + 2 + 39, info));          // shorter than its own data
    put16(b + Header, 0); assert(!parsePacket(b, Header + 2 + 30, info)); // no own data
    put16(b + Header, 40); assert(!parsePacket(b, Header + 2 + 40 + MaxOpusPayload + 1, info));
    assert(!parsePacket(b, Header + 2, info));
    assert(!decode(b, PacketBytes, ignored));
    assert(MaxPacketBytes <= ResendHistory::MaxBytes);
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
        int n = 0;
        receiver.receive(info(packet, length), s, [&](const Block& out) {
            assert(out.sequence == next); ++next; ++n;
            for (int f = 0; f < Frames; ++f) assert(std::isfinite(out.sample(f)));
        });
        if (n == 2) ++concealed;
        // The lost packet shows up late: dropped, the stream stays in order.
        if (s % 10 == 0 && !late.empty()) {
            int old = 0;
            receiver.receive(info(late, int(late.size())), s, [&](const Block&) { ++old; });
            assert(old == 0);
        }
    }
    // 30 losses; the last one (block 299) has no later packet to conceal it.
    assert(next == 299 && concealed == 29 && receiver.concealedBlocks() == 29);
    // A long gap (more than MaxGapBlocks) is left to the playout buffer.
    for (int s = 300; s < 320; ++s) sender.push(block(uint32_t(s), 1), packet.data());
    int length = sender.push(block(320, 1), packet.data());
    std::vector<uint32_t> got;
    receiver.receive(info(packet, length), 320, [&](const Block& out) { got.push_back(out.sequence); });
    assert(got.size() == 1 && got[0] == 320);
    // A new session in the slot starts over.
    Block other = block(5, 1); other.session = 78;
    OpusSender fresh; fresh.configure(1, 1, 64000, false);
    length = fresh.push(other, packet.data());
    got.clear();
    receiver.receive(info(packet, length), 321, [&](const Block& out) { assert(out.session == 78); got.push_back(out.sequence); });
    assert(got.size() == 1 && got[0] == 5);
}
static void lossQuality() {
    const Run clean = roundTrip(1, 1, 64000, 400);
    const Run lossy = roundTrip(1, 1, 64000, 400, 20); // 5 % loss, concealed
    const int delay = bestDelay(clean.out);
    std::fprintf(stderr, "5%% loss: SNR %.1f dB (clean %.1f dB)\n", snr(lossy.out, delay, Rate / 2), snr(clean.out, delay, Rate / 2));
    assert(snr(lossy.out, delay, Rate / 2) > 3);
}
/** 0.8.7: with the previous packet attached, a single lost packet is rebuilt exactly from the next
 *  one: the decoder sees the same packets in the same order, so the audio equals a clean run. */
static void previousPacketFillsSingleLosses() {
    for (int channels : {1, 2}) {
        const int bitrate = channels == 1 ? 64000 : 160000;
        // 199 packets of 10 ms, every 10th lost (the last one is not: it has no next packet).
        const Run clean = roundTrip(channels, 2, bitrate, 398, 0, true);
        const Run lossy = roundTrip(channels, 2, bitrate, 398, 10, true);
        const Run plain = roundTrip(channels, 2, bitrate, 398, 10, false); // 0.8.6: concealed
        assert(lossy.concealed == 0 && lossy.filled == 2 * 19 && plain.concealed == 2 * 19);
        assert(lossy.out == clean.out);
        const Run single = roundTrip(channels, 2, bitrate, 398, 0, false);
        const double redBytes = double(clean.payload) / clean.packets, bytes = double(single.payload) / single.packets;
        std::fprintf(stderr, "%s with the previous packet: %.0f bytes/packet (alone %.0f)\n", channels == 1 ? "mono" : "stereo", redBytes, bytes);
        assert(redBytes < 2 * bytes + 3 && redBytes > 1.8 * bytes);
    }
    // Two packets lost in a row: the second comes from the next packet, the first is concealed.
    OpusSender sender; OpusReceiver receiver;
    sender.configure(1, 2, 64000, false, true);
    std::vector<uint8_t> packet(MaxPacketBytes);
    std::vector<uint32_t> got;
    auto keep = [&](const Block& b) { got.push_back(b.sequence); };
    for (uint32_t s = 0; s < 12; ++s) {
        const int length = sender.push(block(s, 1), packet.data());
        if (length > 0 && s != 5 && s != 7) receiver.receive(info(packet, length), s, keep); // packets 4 and 6 lost
    }
    assert(got.size() == 12 && receiver.concealedBlocks() == 2 && receiver.filledBlocks() == 2);
    for (uint32_t s = 0; s < 12; ++s) assert(got[s] == s);
    // A codec change starts without an attached packet.
    sender.configure(1, 2, 64000, false, true);
    sender.push(block(12, 1), packet.data());
    const int length = sender.push(block(13, 1), packet.data());
    assert(info(packet, length).previousBytes == 0);
    assert(sender.push(block(14, 1), packet.data()) == 0);
    assert(info(packet, sender.push(block(15, 1), packet.data())).previousBytes > 0);
}
/** 0.8.7: music channels wait for packets that were asked for again. */
static void holdWaitsForResentPackets() {
    assert(opusHoldMs(true, true, 80) == 50 && opusHoldMs(true, true, 400) == 100 && opusHoldMs(true, true, 20) == 0);
    assert(opusHoldMs(false, true, 200) == 0 && opusHoldMs(true, false, 200) == 0);
    OpusSender sender; OpusReceiver receiver;
    sender.configure(2, 2, 160000, true);
    receiver.setHold(50);
    std::vector<std::vector<uint8_t>> packets;
    std::vector<uint8_t> packet(MaxPacketBytes);
    for (uint32_t s = 0; s < 80; ++s) {
        const int length = sender.push(block(s, 2), packet.data());
        if (length > 0) packets.emplace_back(packet.begin(), packet.begin() + length);
    }
    std::vector<uint32_t> got;
    auto keep = [&](const Block& b) { got.push_back(b.sequence); };
    auto give = [&](size_t index, int64_t now) { receiver.receive(info(packets[index], int(packets[index].size())), now, keep); };
    give(0, 0); give(1, 10);
    assert(got.size() == 4);
    // Packet 2 (blocks 4, 5) is lost: 3 waits for it.
    give(3, 30);
    assert(got.size() == 4 && receiver.held() == 1);
    receiver.flush(60, keep);
    assert(got.size() == 4);
    // It comes again (resent): both in order, nothing concealed.
    give(2, 70);
    assert(got.size() == 8 && receiver.held() == 0 && receiver.concealedBlocks() == 0);
    for (uint32_t s = 0; s < 8; ++s) assert(got[s] == s);
    // Packet 4 never comes: 5 and 6 wait 50 ms, then go on with concealment.
    give(5, 100); give(6, 110);
    receiver.flush(149, keep);
    assert(got.size() == 8 && receiver.held() == 2);
    receiver.flush(150, keep);
    assert(got.size() == 14 && receiver.held() == 0 && receiver.concealedBlocks() == 2);
    for (uint32_t s = 0; s < 14; ++s) assert(got[s] == s);
    give(4, 160); // too late now: dropped
    assert(got.size() == 14);
    // A gap longer than an outage is not waited for (the resend is never asked for).
    give(32, 170);
    assert(got.size() == 16 && got[14] == 64 && receiver.held() == 0);
    // Without a hold (microphones, older senders) a gap is concealed at once, as before 0.8.7.
    receiver.setHold(0);
    give(34, 180);
    assert(got.size() == 20 && receiver.held() == 0 && receiver.concealedBlocks() == 4);
    give(33, 190);
    assert(got.size() == 20); // older than what was decoded: dropped
    // At most MaxHeld packets wait: then the oldest gap gives up.
    OpusReceiver full; full.setHold(100);
    std::vector<uint32_t> fullGot;
    full.receive(info(packets[0], int(packets[0].size())), 0, [&](const Block& b) { fullGot.push_back(b.sequence); });
    for (size_t i = 2; i < 2 + size_t(OpusReceiver::MaxHeld); ++i)
        full.receive(info(packets[i], int(packets[i].size())), int64_t(i), [&](const Block& b) { fullGot.push_back(b.sequence); });
    assert(full.held() == OpusReceiver::MaxHeld && fullGot.size() == 2);
    full.receive(info(packets[18], int(packets[18].size())), 20, [&](const Block& b) { fullGot.push_back(b.sequence); });
    assert(full.held() == 0 && fullGot.size() == 2 + 2 + 2 * (size_t(OpusReceiver::MaxHeld) + 1));
}
/** 0.8.7: a stereo music channel on a link that loses [loss] of the packets both ways (4 ms each
 *  way), through the stable playout buffer. Returns the blocks heard as a dropout (concealed by
 *  Opus or by the playout buffer). */
struct LinkResult { uint32_t dropouts = 0, filled = 0, recovered = 0; };
static LinkResult musicLink(bool red, bool resend, double loss) {
    OpusSender sender; sender.configure(2, 2, 160000, true, red);
    OpusReceiver receiver;
    PlayoutBuffer buffer; buffer.configure(BufferProfile::Stable); buffer.reset(77, 2); buffer.reserveForCallback(192);
    ResendRequests requests; ResendHistory history; history.reset(77);
    struct InFlight { int64_t at; std::vector<uint8_t> bytes; };
    std::deque<InFlight> toHost;
    std::deque<std::pair<int64_t, std::array<uint8_t, ResendBytes>>> toSender;
    uint32_t seed = 4242;
    auto random = [&] { seed = seed * 1664525u + 1013904223u; return double(seed >> 8) / double(1u << 24); };
    const int64_t delay = 4;
    std::vector<uint8_t> packet(MaxPacketBytes);
    auto play = [&](const Block& b) { buffer.push(b); };
    uint32_t sequence = 0;
    for (int64_t now = 0; now < 20000; ++now) { // 20 s in 1 ms steps
        if (now % 5 == 0) {
            const int length = sender.push(block(sequence++, 2), packet.data());
            assert(length >= 0);
            if (length > 0) {
                history.sent(get32(packet.data() + 8), packet.data(), length);
                if (random() >= loss) toHost.push_back({now + delay, {packet.begin(), packet.begin() + length}});
            }
        }
        while (!toSender.empty() && toSender.front().first <= now) {
            history.answer(toSender.front().second.data(), ResendBytes, [&](const uint8_t* bytes, int length) {
                if (random() >= loss) toHost.push_back({now + delay, {bytes, bytes + length}});
            });
            toSender.pop_front();
        }
        while (!toHost.empty() && toHost.front().at <= now) {
            const std::vector<uint8_t> bytes = std::move(toHost.front().bytes); toHost.pop_front();
            const PacketInfo p = info(bytes, int(bytes.size()));
            requests.arrived(77, p.sequence, p.frames / Frames, now, resend, carriedBlocks(p));
            receiver.setHold(opusHoldMs(resend, true, buffer.targetMs()));
            receiver.receive(p, now, play);
        }
        receiver.flush(now, play);
        if (resend) {
            std::array<uint8_t, ResendBytes> out{};
            while (requests.request(out.data(), now)) if (random() >= loss) toSender.push_back({now + delay, out});
        }
        float l, r;
        for (int i = 0; i < 48; ++i) buffer.read(l, r); // 1 ms of output
    }
    return {receiver.concealedBlocks() + buffer.underruns(), receiver.filledBlocks(), requests.recoveredPackets()};
}
static void lossyMusicLink() {
    const LinkResult plain = musicLink(false, false, 0.03), red = musicLink(true, false, 0.03), both = musicLink(true, true, 0.03);
    std::fprintf(stderr, "Opus music, 3%% loss for 20 s: %u dropout blocks plain, %u with the previous packet (%u filled), "
                         "%u with it and resend (%u recovered)\n", plain.dropouts, red.dropouts, red.filled, both.dropouts, both.recovered);
    assert(plain.dropouts > 80);
    assert(red.dropouts * 5 < plain.dropouts && red.filled > 80);
    assert(both.dropouts == 0 && both.recovered > 80);
}

int main() {
    packetsParse();
    monoVoiceRoundTrip();
    stereoMusicRoundTrip();
    lossIsConcealedAndLatePacketsDropped();
    lossQuality();
    previousPacketFillsSingleLosses();
    holdWaitsForResentPackets();
    lossyMusicLink();
    std::puts("opus transport tests passed");
}
