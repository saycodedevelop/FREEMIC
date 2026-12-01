// Recording tap of the final mix (RecordTap.h): order, wrap-around, overflow, threads.
#include "RecordTap.h"
#include <cassert>
#include <cstdio>
#include <memory>
#include <thread>
#include <vector>
using namespace kl;

/** One "callback" of `frames` frames whose left sample counts up from `value`. */
static void callback(RecordTap& tap, int frames, int& value) {
    tap.begin();
    for (int i = 0; i < frames; ++i, ++value) tap.push(float(value % 30000) / 32767.f, -float(value % 30000) / 32767.f);
    tap.end();
}
static void disarmedTapRecordsNothing() {
    auto tap = std::make_unique<RecordTap>();
    int value = 0;
    callback(*tap, 480, value);
    int16_t out[64];
    assert(tap->read(out, 32) == 0);
    assert(!tap->isArmed());
}
static void framesArriveInOrderAcrossTheWrap() {
    auto tap = std::make_unique<RecordTap>();
    tap->start();
    std::vector<int16_t> out(4096 * 2);
    int value = 0, expected = 0;
    // 3 x Capacity frames in 240-frame callbacks, drained in uneven chunks.
    while (expected < int(3 * RecordTap::Capacity)) {
        callback(*tap, 240, value);
        const int n = tap->read(out.data(), 333);
        for (int i = 0; i < n; ++i, ++expected) {
            assert(out[size_t(i) * 2] == int16_t(expected % 30000));
            assert(out[size_t(i) * 2 + 1] == int16_t(-(expected % 30000)));
        }
        if (n < 240) { // catch up
            int more;
            while ((more = tap->read(out.data(), 4096)) > 0)
                for (int i = 0; i < more; ++i, ++expected) assert(out[size_t(i) * 2] == int16_t(expected % 30000));
        }
    }
    assert(tap->droppedFrames() == 0);
    // Stop: the next callbacks copy nothing, what was published stays readable.
    callback(*tap, 240, value);
    tap->stop();
    callback(*tap, 240, value);
    assert(tap->read(out.data(), 4096) == 240);
    assert(tap->read(out.data(), 4096) == 0);
}
static void aStalledEncoderLosesFramesNotTheCallback() {
    auto tap = std::make_unique<RecordTap>();
    tap->start();
    int value = 0;
    const int callbacks = int(RecordTap::Capacity / 240) + 10;
    for (int i = 0; i < callbacks; ++i) callback(*tap, 240, value);
    const uint32_t kept = RecordTap::Capacity;
    assert(tap->droppedFrames() == uint32_t(callbacks * 240) - kept);
    std::vector<int16_t> out(size_t(RecordTap::Capacity) * 2);
    assert(tap->read(out.data(), int(RecordTap::Capacity)) == int(kept));
    assert(out[0] == 0); // the oldest frames are kept, the newest dropped
    // A new take discards anything unread and resets the count.
    callback(*tap, 240, value);
    tap->start();
    assert(tap->droppedFrames() == 0);
    assert(tap->read(out.data(), 4096) == 0);
    callback(*tap, 240, value);
    assert(tap->read(out.data(), 4096) == 240);
}
static void quantizationMatchesTheOutput() {
    assert(RecordTap::quantize(0.f) == 0);
    assert(RecordTap::quantize(1.f) == 32767 && RecordTap::quantize(-1.f) == -32767);
    assert(RecordTap::quantize(2.f) == 32767 && RecordTap::quantize(-3.f) == -32767);
    assert(RecordTap::quantize(0.5f) == 16384 && RecordTap::quantize(-0.5f) == -16384);
}
/** A real audio thread and encoder thread: every frame arrives once, in order. The producer is
 *  paced (like a sound card) so the consumer can keep up even under sanitizers. */
static void producerAndConsumerThreads() {
    auto tap = std::make_unique<RecordTap>();
    tap->start();
    const int total = 48000 * 20;
    std::atomic<int> consumed{0};
    std::thread audio([&] {
        int value = 0;
        while (value < total) {
            while (value - consumed.load() > int(RecordTap::Capacity / 2)) std::this_thread::yield();
            callback(*tap, 192, value);
        }
    });
    std::vector<int16_t> out(8192 * 2);
    int expected = 0;
    while (expected < total) {
        const int n = tap->read(out.data(), 8192);
        for (int i = 0; i < n; ++i, ++expected) assert(out[size_t(i) * 2] == int16_t(expected % 30000));
        consumed.store(expected);
        if (n == 0) std::this_thread::yield();
    }
    audio.join();
    assert(tap->read(out.data(), 8192) == 0 && tap->droppedFrames() == 0);
}
int main() {
    disarmedTapRecordsNothing();
    framesArriveInOrderAcrossTheWrap();
    aStalledEncoderLosesFramesNotTheCallback();
    quantizationMatchesTheOutput();
    producerAndConsumerThreads();
    std::puts("record tap tests passed");
}
