#pragma once
// Recording of the main device's final mix (0.7), shared by Android (Engine.cpp) and Windows
// (desktop/native/mixer.cpp). Contract: docs/MIXER.md "Recording".
#include "AudioCore.h"
#include <vector>

namespace kl {
/**
 * Lock-free single-producer/single-consumer ring of the final stereo mix as PCM16 (interleaved
 * L/R, 48 kHz): the audio callback copies every frame it sends to the output into it while a
 * take is armed; the encoder thread drains it. The callback never blocks or allocates: when the
 * encoder falls more than Capacity frames (5.5 s) behind, new frames are dropped and counted.
 *
 * Threads: one audio callback (begin/push/end) and one consumer thread that owns start, read and
 * stop (the encoder thread). The 1 MB buffer is allocated by the first start(), on the consumer
 * thread, before the take is armed; it is never freed while the owner lives.
 */
class RecordTap {
public:
    static constexpr uint32_t Capacity = 1u << 18; // frames (5.46 s)

    // Consumer thread.
    /** Starts a take: allocates on first use, discards anything unread, arms the callback. */
    void start() {
        if (buffer.empty()) buffer.assign(size_t(Capacity) * 2, 0);
        readIndex.store(writeIndex.load(std::memory_order_acquire), std::memory_order_release);
        dropped.store(0, std::memory_order_relaxed);
        armed.store(true, std::memory_order_release);
    }
    /** Ends the take; the callback stops copying at its next block. Unread frames stay readable. */
    void stop() { armed.store(false, std::memory_order_release); }
    bool isArmed() const { return armed.load(std::memory_order_acquire); }
    /** Copies up to maxFrames interleaved stereo frames; returns the count (0 when empty). */
    int read(int16_t* out, int maxFrames) {
        if (buffer.empty() || maxFrames <= 0) return 0;
        const uint32_t r = readIndex.load(std::memory_order_relaxed);
        const uint32_t available = writeIndex.load(std::memory_order_acquire) - r;
        const uint32_t count = std::min(available, uint32_t(maxFrames));
        const uint32_t first = std::min(count, Capacity - (r & (Capacity - 1)));
        std::copy_n(buffer.data() + size_t(r & (Capacity - 1)) * 2, size_t(first) * 2, out);
        std::copy_n(buffer.data(), size_t(count - first) * 2, out + size_t(first) * 2);
        readIndex.store(r + count, std::memory_order_release);
        return int(count);
    }
    /** Frames lost since start() because the consumer fell behind. */
    uint32_t droppedFrames() const { return dropped.load(std::memory_order_relaxed); }

    // Audio thread.
    /** Once per callback before the frame loop. */
    void begin() {
        on = armed.load(std::memory_order_acquire);
        if (!on) return;
        w = writeIndex.load(std::memory_order_relaxed);
        room = Capacity - (w - readIndex.load(std::memory_order_acquire));
    }
    /** One output frame (already clamped to -1..1). */
    void push(float l, float r) {
        if (!on) return;
        if (room == 0) { ++lost; return; }
        int16_t* frame = buffer.data() + size_t(w & (Capacity - 1)) * 2;
        frame[0] = quantize(l); frame[1] = quantize(r);
        ++w; --room;
    }
    /** Once per callback after the frame loop: publishes the frames. */
    void end() {
        if (!on) return;
        writeIndex.store(w, std::memory_order_release);
        if (lost) { dropped.fetch_add(lost, std::memory_order_relaxed); lost = 0; }
    }
    static int16_t quantize(float v) {
        const float x = std::clamp(v, -1.f, 1.f) * 32767.f;
        return static_cast<int16_t>(x + (x >= 0.f ? 0.5f : -0.5f));
    }
private:
    std::vector<int16_t> buffer;
    alignas(64) std::atomic<uint32_t> writeIndex{0};
    alignas(64) std::atomic<uint32_t> readIndex{0};
    std::atomic<uint32_t> dropped{0};
    std::atomic<bool> armed{false};
    // Audio thread only.
    uint32_t w = 0, room = 0, lost = 0;
    bool on = false;
};
} // namespace kl
