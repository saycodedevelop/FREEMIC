// Song key change (PitchShift.h): accuracy, tempo, clicks, bypass, stereo image, latency, CPU.
#include "PitchShift.h"
#include <cassert>
#include <chrono>
#include <cstdio>
#include <memory>
#include <random>
#include <vector>
using namespace kl;

static constexpr double Pi = 3.14159265358979323846;
static float sine(double hz, long n, float amplitude = 0.25f) { return float(amplitude * std::sin(2 * Pi * hz * double(n) / Rate)); }

/** Frequency from upward zero crossings (linearly interpolated) of x[from..to). */
static double frequency(const std::vector<float>& x, size_t from, size_t to) {
    double first = -1, last = -1;
    int crossings = 0;
    for (size_t i = from + 1; i < to; ++i) {
        if (x[i - 1] < 0.f && x[i] >= 0.f) {
            const double t = double(i - 1) + x[i - 1] / double(x[i - 1] - x[i]);
            if (first < 0) first = t;
            last = t;
            ++crossings;
        }
    }
    return crossings > 1 ? (crossings - 1) * double(Rate) / (last - first) : 0.0;
}
static double rms(const std::vector<float>& x, size_t from, size_t to) {
    double sum = 0;
    for (size_t i = from; i < to; ++i) sum += double(x[i]) * x[i];
    return std::sqrt(sum / double(to - from));
}
static std::vector<float> shiftSine(PitchShifter& shifter, double hz, int frames) {
    std::vector<float> out(static_cast<size_t>(frames));
    for (int n = 0; n < frames; ++n) {
        float l = sine(hz, n), r = l;
        shifter.process(l, r);
        out[size_t(n)] = l;
    }
    return out;
}

static void bypassIsExact() {
    auto shifter = std::make_unique<PitchShifter>();
    for (bool stereo : {false, true}) {
        shifter->snap(stereo);
        for (int n = 0; n < Rate; ++n) {
            float l = sine(440, n), r = stereo ? sine(660, n) : l;
            const float inL = l, inR = r;
            shifter->process(l, r);
            assert(l == inL && r == inR);
        }
        assert(shifter->delayFrames() == 0.f);
    }
}
static void frequencyIsShiftedAccurately() {
    for (int semitones : {1, -1, 6, -6, 3, -4}) {
        auto shifter = std::make_unique<PitchShifter>();
        shifter->setSemitones(semitones);
        shifter->snap(false);
        const auto out = shiftSine(*shifter, 440, 3 * Rate);
        const double expected = 440 * std::pow(2.0, semitones / 12.0);
        const double measured = frequency(out, Rate / 2, 3 * Rate);
        const double level = 20 * std::log10(rms(out, Rate / 2, 3 * Rate) / (0.25 / std::sqrt(2.0)));
        std::fprintf(stderr, "pitch %+d: %.2f Hz (expected %.2f, error %.3f %%), level %+.2f dB, %u splices\n",
                     semitones, measured, expected, 100 * (measured / expected - 1), level, shifter->splices());
        assert(std::abs(measured / expected - 1) < 0.01);
        assert(std::abs(level) < 1.0); // phase-matched splices keep the level
        assert(shifter->splices() > 0);
    }
}
/** Envelope (mean |x| per 10 ms block). */
static std::vector<float> envelope(const std::vector<float>& x) {
    std::vector<float> out(x.size() / 480);
    for (size_t b = 0; b < out.size(); ++b) {
        float sum = 0;
        for (size_t i = 0; i < 480; ++i) sum += std::abs(x[b * 480 + i]);
        out[b] = sum / 480;
    }
    return out;
}
/** Lag (10 ms blocks) of the output envelope behind the input's over blocks [from, to). */
static int envelopeLag(const std::vector<float>& in, const std::vector<float>& out, size_t from, size_t to) {
    int best = -1;
    double bestValue = -1;
    for (int lag = 0; lag <= 10; ++lag) {
        double value = 0;
        for (size_t b = from; b < to; ++b) value += double(in[b]) * out[b + size_t(lag)];
        if (value > bestValue) { bestValue = value; best = lag; }
    }
    return best;
}
/** Tone bursts of random length and spacing for 20 s: the shifted output follows the input's
 *  envelope at the same small lag at the start and at the end, so the tempo is unchanged (a 1 %
 *  tempo error would drift by 190 ms) and so is the duration. */
static void tempoIsPreserved() {
    for (int semitones : {6, -6, 1, -1}) {
        auto shifter = std::make_unique<PitchShifter>();
        shifter->setSemitones(semitones);
        shifter->snap(false);
        const int total = 20 * Rate;
        std::vector<float> in(static_cast<size_t>(total)), out(static_cast<size_t>(total));
        std::mt19937 random(11);
        std::uniform_int_distribution<int> length(Rate / 20, Rate / 3);
        bool on = false;
        for (int n = 0, next = 0; n < total; ++n) {
            if (n == next) { on = !on; next += length(random); }
            float l = on ? sine(440, n) : 0.f, r = l;
            in[size_t(n)] = l;
            shifter->process(l, r);
            out[size_t(n)] = l;
        }
        const auto a = envelope(in), b = envelope(out);
        const int early = envelopeLag(a, b, 100, 400), late = envelopeLag(a, b, a.size() - 400, a.size() - 11);
        std::fprintf(stderr, "pitch %+d: envelope lag %d ms after 1-4 s, %d ms after 16-20 s\n", semitones, early * 10, late * 10);
        assert(std::abs(late - early) <= 1);
        assert(late * 480 <= PitchShifter::MaxDelay + 480);
    }
}
/** Largest sample-to-sample step while the setting changes and splices happen. */
static void changesDoNotClick() {
    auto shifter = std::make_unique<PitchShifter>();
    shifter->snap(true);
    const int sequence[] = {0, 6, -6, 1, -1, 0, 3, 3, 0, -6, 6, 0};
    float previousL = 0, maxStep = 0;
    bool exactAgain = false;
    for (int n = 0; n < 12 * Rate / 2; ++n) {
        if (n % (Rate / 2) == 0) shifter->setSemitones(sequence[n / (Rate / 2)]);
        float l = sine(440, n), r = sine(440, n, 0.2f);
        const float inL = l;
        shifter->process(l, r);
        if (n > 0) maxStep = std::max(maxStep, std::abs(l - previousL));
        previousL = l;
        // Back at 0 after the crossfade: bit-exact bypass again, no delay.
        if (n == 11 * Rate / 2 + 2000) { assert(l == inL && shifter->delayFrames() == 0.f); exactAgain = true; }
    }
    assert(exactAgain);
    // 440 Hz at 0.25 moves at most 0.0144 per sample, 622 Hz (+6) 0.0204; a discontinuity of the
    // sine would show steps up to 0.5.
    std::fprintf(stderr, "pitch changes: max step %.4f\n", maxStep);
    assert(maxStep < 0.026f);
    // A chord (220 + 277 + 330 Hz) through many splices at +5 and -3.
    for (int semitones : {5, -3}) {
        shifter->setSemitones(semitones);
        shifter->snap(false);
        float previous = 0, step = 0;
        for (int n = 0; n < 2 * Rate; ++n) {
            float l = sine(220, n, 0.1f) + sine(277.18, n, 0.1f) + sine(329.63, n, 0.1f), r = l;
            shifter->process(l, r);
            if (n > Rate / 10) step = std::max(step, std::abs(l - previous));
            previous = l;
        }
        // Natural slope of the shifted chord is at most ~0.11 * 0.3 * 1.34 = 0.0057 * 2pi... ~0.02.
        std::fprintf(stderr, "chord %+d: max step %.4f, %u splices\n", semitones, step, shifter->splices());
        assert(step < 0.03f);
    }
}
/** Shared reader positions: a panned source stays at the same position (no smearing). */
static void stereoImageIsKept() {
    auto shifter = std::make_unique<PitchShifter>();
    shifter->setSemitones(4);
    shifter->snap(true);
    std::mt19937 random(7);
    std::uniform_real_distribution<float> noise(-0.3f, 0.3f);
    double worst = 0;
    for (int n = 0; n < 2 * Rate; ++n) {
        const float x = noise(random) + sine(300, n);
        float l = x, r = -0.5f * x;
        shifter->process(l, r);
        worst = std::max(worst, double(std::abs(r + 0.5f * l)));
        if (n == Rate) shifter->setSemitones(-2); // during a crossfade too
    }
    std::fprintf(stderr, "stereo image error %.2e\n", worst);
    assert(worst < 1e-5);
    // A mono channel keeps l == r.
    shifter->snap(false);
    for (int n = 0; n < Rate; ++n) { float l = sine(500, n), r = l; shifter->process(l, r); assert(l == r); }
}
static void latencyStaysBounded() {
    for (int semitones : {1, -1, 6, -6}) {
        auto shifter = std::make_unique<PitchShifter>();
        shifter->setSemitones(semitones);
        shifter->snap(true);
        std::mt19937 random(semitones + 10);
        std::uniform_real_distribution<float> noise(-0.2f, 0.2f);
        double sum = 0, low = 1e9, high = 0;
        const int total = 4 * Rate;
        for (int n = 0; n < total; ++n) {
            float l = noise(random) + sine(200, n), r = noise(random);
            shifter->process(l, r);
            const double d = shifter->delayFrames();
            sum += d; low = std::min(low, d); high = std::max(high, d);
        }
        std::fprintf(stderr, "pitch %+d latency: mean %.1f ms, %.1f..%.1f ms\n", semitones, sum / total / 48, low / 48, high / 48);
        assert(high <= 40 * 48 && low >= 9);
    }
}
static void controlsClampAndReset() {
    auto shifter = std::make_unique<PitchShifter>();
    shifter->setSemitones(12);
    assert(shifter->semitonesValue() == 6);
    shifter->setSemitones(-40);
    assert(shifter->semitonesValue() == -6);
    shifter->resetControls();
    assert(shifter->semitonesValue() == 0);
    // A new session starts at the target without a crossfade.
    shifter->setSemitones(2);
    shifter->snap(false);
    assert(shifter->appliedSemitones() == 2 && !shifter->crossfading() && shifter->delayFrames() > 0);
}
/** Eight stereo music channels shifting at once (the worst case), timed. */
static void cpu() {
    constexpr int Channels = 8;
    std::vector<std::unique_ptr<PitchShifter>> shifters;
    for (int c = 0; c < Channels; ++c) {
        shifters.push_back(std::make_unique<PitchShifter>());
        shifters.back()->setSemitones(c % 2 ? 6 : -5);
        shifters.back()->snap(true);
    }
    std::mt19937 random(3);
    std::uniform_real_distribution<float> noise(-0.1f, 0.1f);
    const int seconds = 4;
    std::vector<float> input(size_t(Rate) * 2);
    for (size_t i = 0; i < input.size(); ++i) input[i] = noise(random) + sine(110 + double(i % 7), long(i / 2));
    float sink = 0;
    const auto start = std::chrono::steady_clock::now();
    for (int s = 0; s < seconds; ++s) {
        for (int n = 0; n < Rate; ++n) {
            for (auto& shifter : shifters) {
                float l = input[size_t(n) * 2], r = input[size_t(n) * 2 + 1];
                shifter->process(l, r);
                sink += l - r;
            }
        }
    }
    const double elapsed = std::chrono::duration<double>(std::chrono::steady_clock::now() - start).count();
    const double load = elapsed / seconds;
    std::fprintf(stderr, "cpu: 8 stereo channels shifting = %.2f %% of one core (%.0f ns per channel-frame)%s\n",
                 100 * load, 1e9 * elapsed / (double(seconds) * Rate * Channels), sink == 12345.f ? "!" : "");
#ifdef __OPTIMIZE__
    // Optimized desktop build: must be far below real time (a phone core is ~3-5x slower).
    assert(load < 0.1);
#endif
}
int main() {
    bypassIsExact();
    frequencyIsShiftedAccurately();
    tempoIsPreserved();
    changesDoNotClick();
    stereoImageIsKept();
    latencyStaysBounded();
    controlsClampAndReset();
    cpu();
    std::puts("pitch shift tests passed");
}
