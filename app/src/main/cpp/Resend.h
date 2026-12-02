#pragma once
#include "AudioCore.h"
#include <array>
#include <cstdint>
#include <cstring>

namespace kl {
/**
 * Resend of lost packets (0.8.5 PCM, 0.8.7 also Opus; docs/PROTOCOL.md "Resend"). The main device
 * asks the sender's audio socket for packets missing from a sequence gap, straight from its audio
 * socket:
 *
 *   "KLR1" | session u32 | first sequence u32 | mask u32   (16 bytes, big-endian)
 *
 * bit i of mask asks for first + 1 + i as well (up to 33 packets per request). The sender sends
 * the same bytes again (same sequence), so the playout buffer fills the slot if it has not played
 * it yet, and drops it otherwise. Only senders that announced `RESEND` with `KL1 CODECS` are asked,
 * and for Opus packets only those that also announced `RED` (0.8.7). An Opus packet of 10 ms is
 * asked for by its first sequence (the bits of its second block stay clear).
 */
constexpr int ResendBytes = 16;
inline int encodeResend(uint8_t* b, uint32_t session, uint32_t first, uint32_t mask) {
    b[0] = 'K'; b[1] = 'L'; b[2] = 'R'; b[3] = '1';
    put32(b + 4, session); put32(b + 8, first); put32(b + 12, mask);
    return ResendBytes;
}
inline bool parseResend(const uint8_t* b, int length, uint32_t& session, uint32_t& first, uint32_t& mask) {
    if (length != ResendBytes || b[0] != 'K' || b[1] != 'L' || b[2] != 'R' || b[3] != '1') return false;
    session = get32(b + 4); first = get32(b + 8); mask = get32(b + 12);
    return session != 0;
}

/**
 * Main device, network thread: the sequence of one session's packets as they arrive. A gap (a later
 * packet arrived first) counts its 5 ms blocks as lost; when they can be asked for, it asks at once
 * and again every [RetryMs] (at most [Tries] times, for at most [GiveUpMs]). A missing packet that
 * still arrives (resent or reordered), or that the next packet carries (Opus format 3, 0.8.7),
 * counts as recovered. Gaps longer than [MaxGap] are an outage: counted, never asked for (they
 * could not arrive in time).
 */
class ResendRequests {
public:
    static constexpr int MaxPending = 64, Tries = 3, MaxGap = 48;
    static constexpr int64_t RetryMs = 20, GiveUpMs = 200;

    void reset(uint32_t id) { session = id; based = false; count = 0; lost = recovered = 0; }
    /** A packet of session [id] with [blocks] 5 ms blocks (Opus 10 ms: 2) from [sequence] arrived at
     *  [now] ms. [askable]: its missing packets can be asked for again (PCM; Opus from a 0.8.7
     *  sender). [carried]: blocks right before it that the packet itself carries (Opus format 3). */
    void arrived(uint32_t id, uint32_t sequence, int blocks, int64_t now, bool askable, int carried = 0) {
        if (id != session) reset(id);
        if (!askable) count = 0;
        blocks = std::max(blocks, 1);
        const uint32_t last = sequence + uint32_t(blocks - 1);
        if (!based) { based = true; highest = last; return; }
        const int32_t ahead = static_cast<int32_t>(sequence - highest);
        if (ahead > 1) {
            const uint32_t gap = uint32_t(ahead - 1);
            const uint32_t filled = std::min(gap, uint32_t(std::max(carried, 0)));
            lost += gap; recovered += filled;
            if (askable && gap <= uint32_t(MaxGap))
                for (uint32_t s = highest + 1; static_cast<int32_t>(sequence - filled - s) > 0; s += uint32_t(blocks)) add(s, blocks, now);
        } else if (ahead <= 0) {
            for (int i = 0; i < count; ++i)
                if (pending[i].sequence == sequence) { recovered += uint32_t(pending[i].blocks); remove(i); break; }
        }
        if (static_cast<int32_t>(last - highest) > 0) highest = last;
    }
    /** The next request due at [now] into [out] ([ResendBytes]), or 0 when nothing is due. */
    int request(uint8_t* out, int64_t now) {
        for (int i = count - 1; i >= 0; --i) {
            const Pending& p = pending[i];
            if (now - p.seen > GiveUpMs || (p.tries >= Tries && now - p.asked >= RetryMs)) remove(i);
        }
        int first = -1;
        for (int i = 0; i < count; ++i) {
            const Pending& p = pending[i];
            if (p.tries >= Tries || now - p.asked < RetryMs) continue;
            if (first < 0 || static_cast<int32_t>(p.sequence - pending[first].sequence) < 0) first = i;
        }
        if (first < 0) return 0;
        const uint32_t base = pending[first].sequence;
        uint32_t mask = 0;
        for (int i = 0; i < count; ++i) {
            Pending& p = pending[i];
            const int32_t offset = static_cast<int32_t>(p.sequence - base);
            if (p.tries >= Tries || now - p.asked < RetryMs || offset < 0 || offset > 32) continue;
            if (offset > 0) mask |= 1u << (offset - 1);
            p.asked = now; ++p.tries;
        }
        return encodeResend(out, session, base, mask);
    }
    /** 5 ms blocks missing when a later packet arrived, since the session started (PCM: packets). */
    uint32_t lostPackets() const { return lost; }
    /** Of those, the ones that still arrived (resent, reordered or carried by the next packet). */
    uint32_t recoveredPackets() const { return recovered; }
    int pendingCount() const { return count; }
private:
    struct Pending { uint32_t sequence = 0; int blocks = 1; int64_t seen = 0, asked = 0; int tries = 0; };
    std::array<Pending, MaxPending> pending{};
    int count = 0;
    uint32_t session = 0, highest = 0, lost = 0, recovered = 0;
    bool based = false;
    void add(uint32_t sequence, int blocks, int64_t now) {
        if (count == MaxPending) remove(0); // the oldest gap is the least likely to arrive in time
        pending[count++] = Pending{sequence, blocks, now, now - RetryMs, 0};
    }
    void remove(int index) {
        for (int i = index; i + 1 < count; ++i) pending[i] = pending[i + 1];
        --count;
    }
};

/**
 * Sender, network thread: the packets of the last [History] sequences sent (640 ms; PCM, and 0.8.7
 * Opus too), resent on a request from the main device (each at most [MaxResends] times).
 */
class ResendHistory {
public:
    static constexpr int History = 128, MaxResends = 3;
    /** Largest packet kept (kl::MaxPacketBytes fits, checked in Engine.cpp). */
    static constexpr int MaxBytes = 2048;
    void reset(uint32_t id) { session = id; for (auto& entry : entries) entry.length = 0; }
    void sent(uint32_t sequence, const uint8_t* bytes, int length) {
        if (length <= 0 || length > MaxBytes) return;
        Entry& entry = entries[sequence & (History - 1)];
        entry.sequence = sequence; entry.length = length; entry.resent = 0;
        std::memcpy(entry.bytes.data(), bytes, size_t(length));
    }
    /** Answers a request packet: calls send(bytes, length) for every wanted packet still held.
     *  Returns how many were sent again (0 for anything else, e.g. another session). */
    template<class Send> int answer(const uint8_t* request, int length, Send&& send) {
        uint32_t id = 0, first = 0, mask = 0;
        if (!session || !parseResend(request, length, id, first, mask) || id != session) return 0;
        int resent = 0;
        for (int i = 0; i <= 32; ++i) {
            if (i > 0 && !(mask & (1u << (i - 1)))) continue;
            const uint32_t sequence = first + uint32_t(i);
            Entry& entry = entries[sequence & (History - 1)];
            if (entry.length == 0 || entry.sequence != sequence || entry.resent >= MaxResends) continue;
            ++entry.resent; ++resent;
            send(entry.bytes.data(), entry.length);
        }
        return resent;
    }
private:
    struct Entry { uint32_t sequence = 0; int length = 0, resent = 0; std::array<uint8_t, MaxBytes> bytes{}; };
    std::array<Entry, History> entries{};
    uint32_t session = 0;
};

/**
 * Sender: pauses in what it sends (0.8.5): a gap between two packets longer than [PauseMs] (and
 * shorter than [IdleMs]: longer ones mean nothing is being played) counts its missing 5 ms blocks
 * beyond the normal capture chunk. Reported to the main device with `KL1 HEALTH` as `paused=`.
 */
class SendPauses {
public:
    static constexpr int64_t PauseMs = 50, IdleMs = 2000, ChunkMs = 20;
    void reset() { last = -1; blocks = 0; }
    void sent(int64_t now) {
        if (last >= 0) {
            const int64_t gap = now - last;
            if (gap > PauseMs && gap < IdleMs) blocks += uint32_t((gap - ChunkMs) / 5);
        }
        last = now;
    }
    uint32_t pausedBlocks() const { return blocks; }
private:
    int64_t last = -1;
    uint32_t blocks = 0;
};
} // namespace kl
