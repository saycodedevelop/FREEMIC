// Resend of lost packets (0.8.5 PCM, 0.8.7 Opus): the main device's gap tracker, the sender's
// history, the sender's pause counter, and a simulated lossy Wi-Fi link through the playout buffer.
// The Opus side end to end is in opus_transport_test.cpp.
#include "PlayoutBuffer.h"
#include "Resend.h"
#include <cassert>
#include <deque>
#include <iostream>
#include <vector>
using namespace kl;

struct Request { uint32_t session, first, mask; };
static Request parse(const uint8_t* bytes, int length) {
    Request r{};
    assert(parseResend(bytes, length, r.session, r.first, r.mask));
    return r;
}

static void requestFormat() {
    uint8_t bytes[ResendBytes];
    assert(encodeResend(bytes, 0x01020304u, 0xfffffffeu, 0x80000001u) == ResendBytes);
    assert(bytes[0] == 'K' && bytes[1] == 'L' && bytes[2] == 'R' && bytes[3] == '1');
    assert(bytes[4] == 1 && bytes[7] == 4); // big-endian like KLA1
    const Request r = parse(bytes, ResendBytes);
    assert(r.session == 0x01020304u && r.first == 0xfffffffeu && r.mask == 0x80000001u);
    uint32_t a, b, c;
    assert(!parseResend(bytes, ResendBytes - 1, a, b, c));
    bytes[3] = '2'; assert(!parseResend(bytes, ResendBytes, a, b, c));
    encodeResend(bytes, 0, 1, 0); assert(!parseResend(bytes, ResendBytes, a, b, c)); // session 0
}

static void gapsAreAskedForAndRetried() {
    ResendRequests requests;
    uint8_t out[ResendBytes];
    requests.arrived(7, 100, 1, 0, true);
    requests.arrived(7, 101, 1, 5, true);
    assert(requests.request(out, 5) == 0); // nothing missing
    // 102, 103 and 105 lost.
    requests.arrived(7, 104, 1, 10, true);
    requests.arrived(7, 106, 1, 15, true);
    assert(requests.lostPackets() == 3 && requests.pendingCount() == 3);
    Request r = parse(out, requests.request(out, 15));
    assert(r.session == 7 && r.first == 102 && r.mask == ((1u << 0) | (1u << 2))); // 103 and 105
    assert(requests.request(out, 15) == 0);  // asked: wait RetryMs
    assert(requests.request(out, 34) == 0);
    // 103 arrives (resent): recovered; the rest is asked again after 20 ms.
    requests.arrived(7, 103, 1, 30, true);
    assert(requests.recoveredPackets() == 1 && requests.pendingCount() == 2);
    r = parse(out, requests.request(out, 35));
    assert(r.first == 102 && r.mask == (1u << 2));
    // At most three tries each, then given up.
    assert(requests.request(out, 55) == ResendBytes);
    assert(requests.request(out, 75) == 0);
    assert(requests.pendingCount() == 0);
    // A duplicate or an old packet that was never missing changes nothing.
    requests.arrived(7, 101, 1, 80, true);
    assert(requests.recoveredPackets() == 1 && requests.lostPackets() == 3);
}

static void outagesOpusAndSessions() {
    ResendRequests requests;
    uint8_t out[ResendBytes];
    requests.arrived(7, 0, 1, 0, true);
    // A gap longer than MaxGap is an outage: counted, not asked for.
    requests.arrived(7, 100, 1, 500, true);
    assert(requests.lostPackets() == 99 && requests.pendingCount() == 0);
    // Opus 10 ms packets cover two sequence numbers; their gaps are counted, never asked for.
    requests.arrived(7, 101, 2, 510, false);
    requests.arrived(7, 105, 2, 530, false); // 103, 104 lost
    assert(requests.lostPackets() == 101 && requests.pendingCount() == 0 && requests.request(out, 600) == 0);
    // Wraparound.
    requests.reset(9);
    requests.arrived(9, 0xfffffffeu, 1, 0, true);
    requests.arrived(9, 1, 1, 5, true); // 0xffffffff and 0 lost
    const Request r = parse(out, requests.request(out, 5));
    assert(r.session == 9 && r.first == 0xffffffffu && r.mask == 1u);
    // A new session starts over.
    requests.arrived(10, 50, 1, 10, true);
    assert(requests.lostPackets() == 0 && requests.pendingCount() == 0);
    // Old gaps are given up after GiveUpMs even if never asked.
    requests.arrived(10, 52, 1, 20, true);
    assert(requests.pendingCount() == 1 && requests.request(out, 20 + ResendRequests::GiveUpMs + 1) == 0);
    assert(requests.pendingCount() == 0);
}

/** 0.8.7: Opus packets of 10 ms (two sequence numbers) are asked for by their first sequence; the
 *  previous packet a format 3 packet carries is recovered at once and never asked for. */
static void opusPacketsAreAskedForAndCarriedOnesRecovered() {
    ResendRequests requests;
    uint8_t out[ResendBytes];
    requests.arrived(7, 0, 2, 0, true);
    requests.arrived(7, 2, 2, 10, true);
    // Packets 4 and 6 lost; 8 arrives carrying 6: only 4 is asked for.
    requests.arrived(7, 8, 2, 30, true, 2);
    assert(requests.lostPackets() == 4 && requests.recoveredPackets() == 2 && requests.pendingCount() == 1);
    Request r = parse(out, requests.request(out, 30));
    assert(r.first == 4 && r.mask == 0);
    // 4 comes again: both its blocks are recovered.
    requests.arrived(7, 4, 2, 40, true);
    assert(requests.recoveredPackets() == 4 && requests.pendingCount() == 0);
    // 10, 12, 14 and 16 lost; 18 carries 16: 10, 12 and 14 are asked for in one request.
    requests.arrived(7, 18, 2, 60, true, 2);
    r = parse(out, requests.request(out, 60));
    assert(r.first == 10 && r.mask == ((1u << 1) | (1u << 3)));
    // A carried packet that fills no gap changes nothing.
    requests.arrived(7, 20, 2, 70, true, 2);
    assert(requests.lostPackets() == 12 && requests.recoveredPackets() == 6);
    // Without resend (older senders) the carried packet still counts as recovered.
    ResendRequests counted;
    counted.arrived(8, 0, 2, 0, false);
    counted.arrived(8, 4, 2, 10, false, 2);
    assert(counted.lostPackets() == 2 && counted.recoveredPackets() == 2 && counted.pendingCount() == 0);
}

static void historyResendsWhatWasSent() {
    ResendHistory history;
    history.reset(7);
    std::vector<std::vector<uint8_t>> resent;
    auto send = [&](const uint8_t* bytes, int length) { resent.emplace_back(bytes, bytes + length); };
    for (uint32_t s = 0; s < 200; ++s) {
        Block b; b.session = 7; b.sequence = s; b.fill(float(s % 50) / 100.f);
        uint8_t bytes[PacketBytes];
        history.sent(s, bytes, encode(b, bytes));
    }
    uint8_t request[ResendBytes];
    encodeResend(request, 7, 190, 0b101); // 190, 191, 193
    assert(history.answer(request, ResendBytes, send) == 3);
    Block back;
    assert(decode(resent[0].data(), int(resent[0].size()), back) && back.sequence == 190);
    assert(decode(resent[2].data(), int(resent[2].size()), back) && back.sequence == 193);
    // Older than the history (640 ms): gone. Another session: ignored. Each at most 3 times.
    resent.clear();
    encodeResend(request, 7, 50, 0); assert(history.answer(request, ResendBytes, send) == 0);
    encodeResend(request, 8, 190, 0); assert(history.answer(request, ResendBytes, send) == 0);
    encodeResend(request, 7, 199, 0);
    for (int i = 0; i < 5; ++i) history.answer(request, ResendBytes, send);
    assert(resent.size() == size_t(ResendHistory::MaxResends));
    assert(history.answer(request, 3, send) == 0); // malformed
    // 0.8.7: Opus packets (format 3 up to 2026 bytes) are kept too, by their first sequence.
    std::vector<uint8_t> big(2026, 0x5a);
    history.sent(300, big.data(), int(big.size()));
    history.sent(302, big.data(), ResendHistory::MaxBytes + 1); // too large: not kept
    resent.clear();
    encodeResend(request, 7, 300, 0b10); // 300 and 302
    assert(history.answer(request, ResendBytes, send) == 1 && resent[0] == big);
}

static void pausesInWhatIsSent() {
    SendPauses pauses;
    for (int64_t t = 0; t <= 1000; t += 20) pauses.sent(t); // 20 ms capture chunks: normal
    assert(pauses.pausedBlocks() == 0);
    pauses.sent(1120); // a 120 ms hole: (120 - 20) / 5 blocks
    assert(pauses.pausedBlocks() == 20);
    pauses.sent(5000); // nothing played for seconds: not a pause
    assert(pauses.pausedBlocks() == 20);
    pauses.reset(); assert(pauses.pausedBlocks() == 0);
}

/** Random loss on a simulated link (one-way delay 4 ms): with resend the stable profile hears no
 *  dropout; without it every loss is concealed. */
static uint32_t lossyLink(bool resend, double loss, uint32_t* recovered = nullptr) {
    PlayoutBuffer buffer;
    buffer.configure(BufferProfile::Stable);
    buffer.reset(7); buffer.reserveForCallback(192);
    ResendRequests requests;
    ResendHistory history; history.reset(7);
    struct InFlight { int64_t at; Block block; };
    std::deque<InFlight> toHost;
    std::deque<std::pair<int64_t, std::array<uint8_t, ResendBytes>>> toSender;
    uint32_t seed = 12345;
    auto random = [&] { seed = seed * 1664525u + 1013904223u; return double(seed >> 8) / double(1u << 24); };
    const int64_t delay = 4;
    uint32_t sequence = 0;
    for (int64_t now = 0; now < 30000; ++now) { // 30 s in 1 ms steps
        if (now % 5 == 0) {
            Block b; b.session = 7; b.sequence = sequence++; b.fill(0.3f);
            uint8_t bytes[PacketBytes];
            history.sent(b.sequence, bytes, encode(b, bytes));
            if (random() >= loss) toHost.push_back({now + delay, b});
        }
        while (!toSender.empty() && toSender.front().first <= now) {
            history.answer(toSender.front().second.data(), ResendBytes, [&](const uint8_t* bytes, int length) {
                Block b; assert(decode(bytes, length, b));
                if (random() >= loss) toHost.push_back({now + delay, b});
            });
            toSender.pop_front();
        }
        while (!toHost.empty() && toHost.front().at <= now) {
            const Block b = toHost.front().block; toHost.pop_front();
            buffer.push(b);
            requests.arrived(7, b.sequence, 1, now, true);
        }
        if (resend) {
            std::array<uint8_t, ResendBytes> out{};
            while (requests.request(out.data(), now) && random() >= loss) toSender.push_back({now + delay, out});
        }
        for (int i = 0; i < 48; ++i) buffer.read(); // 1 ms of output
    }
    if (recovered) *recovered = requests.recoveredPackets();
    return buffer.underruns();
}

static void resendFillsLossesBeforeTheyPlay() {
    uint32_t recovered = 0;
    const uint32_t without = lossyLink(false, 0.03);
    const uint32_t with = lossyLink(true, 0.03, &recovered);
    std::cout << "3% loss for 30 s, stable: " << without << " dropouts without resend, " << with
              << " with (" << recovered << " packets recovered)\n";
    assert(without > 100);
    assert(with == 0);
    assert(recovered > 100);
}

int main() {
    requestFormat();
    gapsAreAskedForAndRetried();
    outagesOpusAndSessions();
    opusPacketsAreAskedForAndCarriedOnesRecovered();
    historyResendsWhatWasSent();
    pausesInWhatIsSent();
    resendFillsLossesBeforeTheyPlay();
    std::cout << "Resend request format, gap requests with retries and give-up, outages, Opus and session changes, Opus requests, "
                 "the sender's history and pause counter, and resend on a lossy link passed\n";
}
