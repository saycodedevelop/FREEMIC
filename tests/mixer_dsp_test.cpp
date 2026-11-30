// Main-device DSP (MixerDsp.h): channel EQ, vocal removal, reverb, latency probe.
#include "MixerDsp.h"
#include <cassert>
#include <cstdio>
#include <random>
using namespace kl;

static constexpr double Pi = 3.14159265358979323846;
static float sine(double hz, int n, float amplitude = 0.25f) { return float(amplitude * std::sin(2 * Pi * hz * n / Rate)); }
static double db(double ratio) { return 20 * std::log10(std::max(ratio, 1e-12)); }

/** Steady-state gain of a strip for a sine on both sides (centered) or opposite sides. */
static double gainAt(ChannelStrip& strip, double hz, bool stereo, bool sides = false) {
    strip.snap(stereo);
    double in = 0, out = 0;
    for (int n = 0; n < Rate; ++n) { // settle for 1 s, measure the second
        float l = sine(hz, n), r = sides ? -l : l;
        const float x = l;
        strip.process(l, r);
        if (n >= Rate / 2) { in += double(x) * x; out += double(l) * l; }
    }
    return std::sqrt(out / in);
}
static void eqResponse() {
    auto strip = std::make_unique<ChannelStrip>();
    // Defaults are flat: bit-exact passthrough.
    strip->snap(false);
    for (int n = 0; n < 4800; ++n) { float l = sine(440, n), r = l; strip->process(l, r); assert(l == sine(440, n) && r == l); }
    strip->setEq(12, 0);
    assert(std::abs(db(gainAt(*strip, 20, false)) - 12) < 1.0);
    assert(std::abs(db(gainAt(*strip, 120, false)) - 6) < 0.5); // half-gain point
    assert(std::abs(db(gainAt(*strip, 2000, false))) < 0.5);
    strip->setEq(-12, 0);
    assert(std::abs(db(gainAt(*strip, 20, false)) + 12) < 1.0);
    assert(std::abs(db(gainAt(*strip, 120, false)) + 6) < 0.5);
    assert(std::abs(db(gainAt(*strip, 2000, false))) < 0.5);
    strip->setEq(0, 12);
    assert(std::abs(db(gainAt(*strip, 20000, false)) - 12) < 1.0);
    assert(std::abs(db(gainAt(*strip, 6000, false)) - 6) < 0.5);
    assert(std::abs(db(gainAt(*strip, 500, false))) < 0.5);
    strip->setEq(0, -12);
    assert(std::abs(db(gainAt(*strip, 20000, false)) + 12) < 1.0);
    assert(std::abs(db(gainAt(*strip, 6000, false)) + 6) < 0.5);
    // Stereo channels get the same curve on both sides.
    strip->setEq(6, -6);
    strip->snap(true);
    for (int n = 0; n < Rate; ++n) { float l = sine(80, n), r = sine(80, n); strip->process(l, r); assert(std::abs(l - r) < 1e-6f); }
    // Clamping and non-finite input.
    strip->setEq(40, -40);
    assert(strip->bassValue() == 12 && strip->trebleValue() == -12);
    strip->setEq(NAN, INFINITY);
    assert(strip->bassValue() == 12 && strip->trebleValue() == -12);
    strip->resetControls();
    assert(strip->bassValue() == 0 && strip->trebleValue() == 0 && strip->sendValue() == 0 && !strip->vocalRemovalValue());
}
/** Largest sample-to-sample step: a click shows as a jump far above the signal's own slope. */
static void eqChangesAreSmooth() {
    auto strip = std::make_unique<ChannelStrip>();
    strip->snap(false);
    float previous = 0, maxStep = 0;
    for (int n = 0; n < 3 * Rate; ++n) {
        if (n == Rate / 2) strip->setEq(12, 12);
        if (n == Rate) strip->setEq(-12, -12);
        if (n == 2 * Rate) strip->setEq(0, 0);
        float l = sine(100, n), r = l;
        strip->process(l, r);
        if (n > 0) maxStep = std::max(maxStep, std::abs(l - previous));
        previous = l;
    }
    std::fprintf(stderr, "eq max step %.4f\n", maxStep);
    // 100 Hz at 0.25 moves at most 0.0033 per sample; +12 dB makes that 0.013.
    assert(maxStep < 0.02f);
    // After returning to flat the strip bypasses again (exact passthrough).
    for (int n = 0; n < 4800; ++n) { float l = sine(440, n), r = l; strip->process(l, r); if (n > 2400) assert(l == sine(440, n)); }
}
static void vocalRemoval() {
    auto strip = std::make_unique<ChannelStrip>();
    strip->setVocalRemoval(true);
    // Centered 1 kHz (a lead vocal) is removed by more than 30 dB.
    assert(db(gainAt(*strip, 1000, true)) < -30);
    assert(db(gainAt(*strip, 3000, true)) < -30);
    // Side content (L = -R) is untouched.
    assert(std::abs(db(gainAt(*strip, 1000, true, true))) < 0.1);
    assert(std::abs(db(gainAt(*strip, 60, true, true))) < 0.1);
    // Centered bass (kick, bass guitar) stays.
    assert(db(gainAt(*strip, 60, true)) > -0.5);
    assert(db(gainAt(*strip, 40, true)) > -0.3);
    // Output stays stereo: the side signal L - R passes exactly (a hard-left 1 kHz becomes
    // +-half on both sides, as with any centre cancellation).
    strip->snap(true);
    for (int n = 0; n < Rate; ++n) {
        const float inL = sine(1000, n) + sine(50, n), inR = sine(300, n, 0.1f) + sine(50, n);
        float l = inL, r = inR;
        strip->process(l, r);
        assert(std::abs((l - r) - (inL - inR)) < 1e-5f);
    }
    // Mono channels ignore the flag (they would lose everything but the bass).
    assert(std::abs(db(gainAt(*strip, 1000, false))) < 0.01);
}
static void vocalToggleIsSmooth() {
    auto strip = std::make_unique<ChannelStrip>();
    strip->snap(true);
    float previous = 0, maxStep = 0, maxInputStep = 0, previousInput = 0;
    double bassOnly = 0;
    for (int n = 0; n < 2 * Rate; ++n) {
        if (n == Rate / 2) strip->setVocalRemoval(true);
        if (n == Rate) strip->setVocalRemoval(false);
        const float x = sine(1000, n) + sine(70, n, 0.2f);
        float l = x, r = x;
        strip->process(l, r);
        if (n > 0) { maxStep = std::max(maxStep, std::abs(l - previous)); maxInputStep = std::max(maxInputStep, std::abs(x - previousInput)); }
        previous = l; previousInput = x;
        if (n >= Rate - 4800 && n < Rate) bassOnly += double(l) * l; // only the (phase-shifted) bass is left
    }
    const double rms = std::sqrt(bassOnly / 4800);
    assert(std::abs(rms - 0.2 / std::sqrt(2.0)) < 0.015);
    assert(maxStep <= maxInputStep * 1.05f + 1e-3f);
    // Back to the original after the fade.
    for (int n = 2 * Rate; n < 2 * Rate + 4800; ++n) { const float x = sine(1000, n); float l = x, r = x; strip->process(l, r); if (n > 2 * Rate + 2400) assert(std::abs(l - x) < 1e-6f); }
}
static void reverbSendSmoothing() {
    auto strip = std::make_unique<ChannelStrip>();
    strip->snap(false);
    assert(strip->sendGain() == 0);
    strip->setReverbSend(0.8f);
    float previous = 0;
    for (int n = 0; n < 960; ++n) {
        float l = 0, r = 0;
        strip->process(l, r);
        assert(strip->sendGain() - previous <= 1.f / ChannelStrip::SendFadeFrames + 1e-6f);
        previous = strip->sendGain();
    }
    assert(std::abs(strip->sendGain() - 0.8f) < 1e-6f);
    strip->setReverbSend(5); assert(strip->sendValue() == 1);
    strip->setReverbSend(-1); assert(strip->sendValue() == 0);
    // A new session snaps to its targets.
    strip->setReverbSend(0.5f); strip->snap(true); assert(strip->sendGain() == 0.5f);
}
static void reverbIsStableBoundedAndDecaysToZero() {
    auto reverb = std::make_unique<Reverb>();
    std::mt19937 random(7);
    std::uniform_real_distribution<float> noise(-1.f, 1.f);
    float peak = 0, left = 0, right = 0;
    double difference = 0;
    // 10 s of full-scale noise at full send from 8 channels (L+R each): the worst case input.
    for (int n = 0; n < 10 * Rate; ++n) {
        float l, r;
        reverb->process(16.f * noise(random), l, r);
        assert(std::isfinite(l) && std::isfinite(r));
        peak = std::max(peak, std::max(std::abs(l), std::abs(r)));
        difference += std::abs(l - r);
        left = l; right = r;
    }
    std::fprintf(stderr, "reverb peak %.2f\n", peak);
    assert(peak < 16.f && peak > 0.1f);
    assert(difference > 1000); // decorrelated stereo sides
    (void)left; (void)right;
    // Silence: the tail decays to exact zeros, never through subnormals.
    bool silent = false;
    for (int n = 0; n < 30 * Rate; ++n) {
        float l, r;
        reverb->process(0, l, r);
        assert(std::fpclassify(l) != FP_SUBNORMAL && std::fpclassify(r) != FP_SUBNORMAL);
        if (n % Rate == 0) assert(reverb->smallestState() >= 1e-20f);
        if (l == 0 && r == 0 && reverb->peakState() == 0) { silent = true; break; }
    }
    assert(silent);
    // Impulse response: tail of roughly a second at -60 dB, starting after the first comb.
    auto fresh = std::make_unique<Reverb>();
    float l, r;
    fresh->process(1, l, r);
    assert(l == 0 && r == 0);
    float early = 0, late = 0;
    for (int n = 1; n < 3 * Rate; ++n) {
        fresh->process(0, l, r);
        if (n < Rate / 4) early = std::max(early, std::abs(l));
        if (n > 2 * Rate) late = std::max(late, std::abs(l));
    }
    assert(early > 0.001f && late < early * 0.001f);
}
/** Mixer-like loop: reverb never exceeds the dry level for a typical send. */
static void reverbReturnLevel() {
    auto strip = std::make_unique<ChannelStrip>();
    auto reverb = std::make_unique<Reverb>();
    strip->setReverbSend(1.f);
    strip->snap(false);
    std::mt19937 random(3);
    std::normal_distribution<float> voice(0.f, 0.1f);
    double dry = 0, wet = 0;
    for (int n = 0; n < 4 * Rate; ++n) {
        float l = voice(random), r = l;
        strip->process(l, r);
        float wl, wr;
        reverb->process(strip->sendGain() * (l + r), wl, wr);
        if (n > Rate) { dry += l * l; wet += wl * wl; }
    }
    const double ratio = db(std::sqrt(wet / dry));
    std::fprintf(stderr, "reverb return at full send %.1f dB\n", ratio);
    assert(ratio < 0 && ratio > -30);
}

// ---- Latency ----
static std::vector<float> noiseSignal(int n, float level, unsigned seed) {
    std::mt19937 random(seed);
    std::normal_distribution<float> noise(0.f, level);
    std::vector<float> x(size_t(n), 0.f);
    for (auto& v : x) v = noise(random);
    return x;
}
static void detectorFindsDelayedCopies() {
    LatencyProbe probe;
    const auto& chirp = probe.chirp();
    ChirpDetector detector(chirp.data(), LatencyProbe::ChirpFrames, LatencyProbe::Period);
    for (int offset : {0, 1, 960, 7777, 20000, LatencyProbe::Period - LatencyProbe::ChirpFrames}) {
        for (float sign : {1.f, -1.f}) {
            auto x = noiseSignal(LatencyProbe::Period, 0.02f, unsigned(offset) + 1);
            // Attenuated, polarity-flipped copy plus a later, weaker room reflection.
            for (int i = 0; i < LatencyProbe::ChirpFrames && offset + i < LatencyProbe::Period; ++i) {
                x[size_t(offset + i)] += sign * 0.2f * chirp[size_t(i)];
                if (offset + 300 + i < LatencyProbe::Period) x[size_t(offset + 300 + i)] += 0.1f * chirp[size_t(i)];
            }
            const auto match = detector.find(x.data());
            assert(match.lag == offset);
            assert(match.confidence >= LatencyProbe::MinConfidence);
        }
    }
    // Direct sound weaker than a reflection 1 ms later: the onset is still the direct sound.
    auto x = noiseSignal(LatencyProbe::Period, 0.005f, 99);
    for (int i = 0; i < LatencyProbe::ChirpFrames; ++i) { x[size_t(5000 + i)] += 0.15f * chirp[size_t(i)]; x[size_t(5048 + i)] += 0.2f * chirp[size_t(i)]; }
    assert(std::abs(detector.find(x.data()).lag - 5000) <= 1);
    // Noise only, silence, or an unrelated tone: below the confidence threshold.
    auto noise = noiseSignal(LatencyProbe::Period, 0.1f, 5);
    assert(detector.find(noise.data()).confidence < LatencyProbe::MinConfidence);
    std::vector<float> silence(LatencyProbe::Period, 0.f);
    assert(detector.find(silence.data()).confidence == 0);
    std::vector<float> tone(LatencyProbe::Period);
    for (int n = 0; n < LatencyProbe::Period; ++n) tone[size_t(n)] = sine(440, n, 0.5f) + noise[size_t(n)] * 0.1f;
    assert(detector.find(tone.data()).confidence < LatencyProbe::MinConfidence);
}
/** Drives the probe like a mixer callback: the chirp goes out, comes back `delay` frames later
 *  (scaled, with noise) as the measured slot's input. */
struct Loopback {
    LatencyProbe probe;
    std::vector<float> line;
    size_t position = 0;
    int delay;
    float gain;
    std::mt19937 random{11};
    std::normal_distribution<float> noise{0.f, 0.01f};
    uint32_t session = 42;
    Loopback(int delayFrames, float loopGain) : line(size_t(delayFrames) + 1, 0.f), delay(delayFrames), gain(loopGain) {}
    void callback(int frames, int64_t& nowMs) {
        const bool measuring = probe.block([&](int slot) { return slot == 2 ? session : 0u; });
        for (int i = 0; i < frames; ++i) {
            const float back = line[position];
            const float input = gain * back + noise(random);
            const float out = measuring ? probe.tick(input) : 0.f;
            line[position] = out;
            position = (position + 1) % line.size();
        }
        nowMs += frames / 48;
        probe.analyze(nowMs);
    }
    LatencyProbe::Result run(int frames = 240) {
        int64_t now = 1000;
        for (int i = 0; i < 2000 && !LatencyProbe::terminal(probe.result().phase); ++i) callback(frames, now);
        for (int i = 0; i < 20 && !LatencyProbe::terminal(probe.result().phase); ++i) { now += 5; probe.analyze(now); }
        return probe.result();
    }
};
static void probeMeasuresALoopback() {
    for (int delay : {1440, 4807, 13000}) {
        for (int frames : {240, 192, 1024}) {
            auto loop = std::make_unique<Loopback>(delay, 0.3f);
            assert(loop->probe.result().phase == LatencyProbe::Idle);
            assert(loop->probe.start(2));
            assert(!loop->probe.start(2)); // busy
            assert(loop->probe.result().phase == LatencyProbe::Requested);
            const auto result = loop->run(frames);
            std::fprintf(stderr, "delay %d frames=%d -> phase %d %.2f ms conf %.2f n=%d\n", delay, frames, result.phase, result.ms, result.confidence, result.detections);
            assert(result.phase == LatencyProbe::Done && result.slot == 2);
            // The delay line adds one frame (written after being read).
            assert(std::abs(result.ms - (delay + 1) / 48.f) <= 1.f / 48 + 1e-3f);
            assert(result.confidence > 0.5f && result.detections == LatencyProbe::Repeats);
            // A finished probe can start again.
            assert(loop->probe.start(2));
        }
    }
}
static void probeReportsMissingSignalsAndLostChannels() {
    // Phone muted / too far: nothing comes back.
    auto quiet = std::make_unique<Loopback>(2000, 0.f);
    assert(quiet->probe.start(2));
    auto result = quiet->run();
    assert(result.phase == LatencyProbe::FailedNotDetected && result.detections < LatencyProbe::MinDetections);
    // Empty slot.
    auto empty = std::make_unique<Loopback>(2000, 0.3f);
    assert(empty->probe.start(5));
    assert(empty->run().phase == LatencyProbe::FailedChannelGone);
    // The session in the slot changes while measuring.
    auto gone = std::make_unique<Loopback>(2000, 0.3f);
    assert(gone->probe.start(2));
    int64_t now = 0;
    for (int i = 0; i < 100; ++i) gone->callback(240, now);
    assert(gone->probe.result().phase == LatencyProbe::Measuring);
    gone->session = 43;
    gone->callback(240, now);
    assert(gone->probe.result().phase == LatencyProbe::FailedChannelGone);
    // The measured channel is ducked while measuring and comes back afterwards.
    auto duck = std::make_unique<Loopback>(2000, 0.3f);
    assert(duck->probe.duckSlot() == -1);
    duck->probe.start(2);
    duck->probe.block([](int) { return 42u; });
    assert(duck->probe.duckSlot() == 2);
    float gain = 1;
    for (int i = 0; i < 480; ++i) gain = duck->probe.duck();
    assert(gain == 0);
    // No audio callback at all (output stopped): the request times out.
    auto stalled = std::make_unique<LatencyProbe>();
    assert(stalled->start(0));
    stalled->analyze(0);
    stalled->analyze(LatencyProbe::RequestTimeoutMs + 1);
    assert(stalled->result().phase == LatencyProbe::FailedTimeout);
    // Callbacks stop mid-measurement.
    auto halted = std::make_unique<Loopback>(2000, 0.3f);
    halted->probe.start(2);
    now = 0;
    for (int i = 0; i < 10; ++i) halted->callback(240, now);
    halted->probe.analyze(now + LatencyProbe::MeasureTimeoutMs + 1);
    assert(halted->probe.result().phase == LatencyProbe::FailedTimeout);
    halted->callback(240, now); // a late callback changes nothing
    assert(halted->probe.result().phase == LatencyProbe::FailedTimeout);
    // The chirp is a short, moderate, band-limited burst.
    float peak = 0;
    for (float v : halted->probe.chirp()) peak = std::max(peak, std::abs(v));
    assert(peak <= LatencyProbe::Level && peak > 0.3f);
}
int main() {
    eqResponse();
    eqChangesAreSmooth();
    vocalRemoval();
    vocalToggleIsSmooth();
    reverbSendSmoothing();
    reverbIsStableBoundedAndDecaysToZero();
    reverbReturnLevel();
    detectorFindsDelayedCopies();
    probeMeasuresALoopback();
    probeReportsMissingSignalsAndLostChannels();
    std::puts("mixer DSP tests passed");
}
