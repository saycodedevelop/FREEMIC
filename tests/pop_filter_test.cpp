// Pop & wind filter (PopFilter.h): plosive suppression, no pumping on low notes, no clicks,
// safety soft clip, bit-exact bypass, CPU for 8 channels.
#include "PopFilter.h"
#include <cassert>
#include <chrono>
#include <cstdio>
#include <memory>
#include <random>
#include <vector>
using namespace kl;

static constexpr double Pi = 3.14159265358979323846;
static double db(double ratio) { return 20 * std::log10(std::max(ratio, 1e-12)); }

/** Vowel-like voiced signal: harmonics of f0 with a -6 dB/oct source slope shaped by three
 *  formants (an open "a": 700, 1200, 2600 Hz), a slight vibrato and RMS [rms]. */
static std::vector<float> vowel(double f0, int frames, double rms, double fundamentalBoostDb = 0) {
    std::vector<double> out(static_cast<size_t>(frames), 0.0);
    const double formants[3] = {700, 1200, 2600}, widths[3] = {130, 150, 250};
    double phase[64] = {};
    for (int n = 0; n < frames; ++n) {
        const double f = f0 * (1 + 0.01 * std::sin(2 * Pi * 5.5 * n / Rate)); // vibrato
        double v = 0;
        for (int k = 1; k * f0 < 4000 && k < 64; ++k) {
            const double hz = k * f0;
            double amp = 1.0 / k;
            double shape = 0.05;
            for (int i = 0; i < 3; ++i) shape += 1.0 / (1 + std::pow((hz - formants[i]) / widths[i], 2)) / (i + 1);
            amp *= shape;
            if (k == 1) amp *= std::pow(10, fundamentalBoostDb / 20);
            phase[k] += 2 * Pi * k * f / Rate;
            v += amp * std::sin(phase[k]);
        }
        out[size_t(n)] = v;
    }
    double sum = 0;
    for (double v : out) sum += v * v;
    const double scale = rms / std::sqrt(sum / frames);
    std::vector<float> result(static_cast<size_t>(frames));
    for (int n = 0; n < frames; ++n) result[size_t(n)] = float(out[size_t(n)] * scale);
    // 20 ms fade in, so the onset itself is natural.
    for (int n = 0; n < std::min(frames, 960); ++n) result[size_t(n)] *= float(n) / 960.f;
    return result;
}
/** Plosive / breath blast: random-phase partials 30-120 Hz, 4 ms rise, ~50 ms decay. */
static std::vector<float> plosive(int frames, int start, double peak, unsigned seed) {
    std::vector<float> out(static_cast<size_t>(frames), 0.f);
    std::mt19937 random(seed);
    std::uniform_real_distribution<double> phase(0, 2 * Pi);
    std::vector<double> phases;
    for (int hz = 30; hz <= 120; hz += 6) phases.push_back(phase(random));
    double maximum = 0;
    std::vector<double> raw(size_t(frames - start), 0.0);
    for (int n = 0; n < frames - start; ++n) {
        const double t = double(n) / Rate;
        const double envelope = std::min(1.0, t / 0.004) * std::exp(-t / 0.05);
        double v = 0;
        int i = 0;
        for (int hz = 30; hz <= 120; hz += 6) v += std::sin(2 * Pi * hz * t + phases[size_t(i++)]);
        raw[size_t(n)] = envelope * v;
        maximum = std::max(maximum, std::abs(raw[size_t(n)]));
    }
    for (int n = 0; n < frames - start; ++n) out[size_t(start + n)] = float(raw[size_t(n)] * peak / maximum);
    return out;
}
/** Offline measuring filter: 4th-order Butterworth-ish band (two 2nd-order sections each side). */
struct Band {
    BiquadCoeffs hp, lp;
    bool useHp, useLp;
    Biquad a, b, c, d;
    Band(double lowHz, double highHz) : useHp(lowHz > 0), useLp(highHz > 0) {
        if (useHp) hp = biquad::highPass(lowHz, 0.70710678);
        if (useLp) lp = biquad::lowPass(highHz, 0.70710678);
    }
    float process(float x) {
        if (useHp) x = b.process(hp, a.process(hp, x));
        if (useLp) x = d.process(lp, c.process(lp, x));
        return x;
    }
};
static double bandRms(const std::vector<float>& x, double lowHz, double highHz, int from, int to) {
    Band band(lowHz, highHz);
    double sum = 0;
    for (int n = 0; n < to; ++n) {
        const float y = band.process(x[size_t(n)]);
        if (n >= from) sum += double(y) * y;
    }
    return std::sqrt(sum / (to - from));
}
struct Run { std::vector<float> out; float minGain = 1, maxGain = 0, maxStep = 0; };
/** Runs [in] through a filter (enabled from the start) and records the low-band gain from [from]. */
static Run run(const std::vector<float>& in, bool enabled = true, int from = 0) {
    auto filter = std::make_unique<PopFilter>();
    filter->setEnabled(enabled);
    filter->snap(false);
    Run r;
    r.out.resize(in.size());
    float previous = 0;
    for (size_t n = 0; n < in.size(); ++n) {
        const float y = filter->limit(filter->process(in[n]));
        r.out[n] = y;
        if (int(n) >= from) {
            r.minGain = std::min(r.minGain, filter->lowGain());
            r.maxGain = std::max(r.maxGain, filter->lowGain());
        }
        if (n > 0) r.maxStep = std::max(r.maxStep, std::abs(y - previous));
        previous = y;
    }
    return r;
}
static float maxStep(const std::vector<float>& x) {
    float m = 0;
    for (size_t n = 1; n < x.size(); ++n) m = std::max(m, std::abs(x[n] - x[n - 1]));
    return m;
}

static void plosiveIsSuppressed() {
    const int frames = Rate * 2, burst = Rate; // 1 s of vowel first: the normal ratio settles
    for (double f0 : {220.0, 130.0}) {
        for (unsigned seed : {1u, 2u, 3u}) {
            const auto voice = vowel(f0, frames, 0.08);
            const auto pop = plosive(frames, burst, 0.85, seed);
            std::vector<float> in(static_cast<size_t>(frames));
            for (size_t n = 0; n < in.size(); ++n) in[n] = std::clamp(voice[n] + pop[n], -1.f, 1.f);
            const auto on = run(in);
            // A reference that only has the high-pass: shows what the dynamic stage adds.
            const int to = burst + Rate / 5; // 200 ms from the onset
            const double lowIn = bandRms(in, 0, 180, burst, to);
            const double lowOut = bandRms(on.out, 0, 180, burst, to);
            // Vowel band 300 Hz-3 kHz during the burst, with and without the filter.
            const double vowelIn = bandRms(in, 300, 3000, burst, to);
            const double vowelOut = bandRms(on.out, 300, 3000, burst, to);
            // Without the plosive, the same vowel through the filter: the low-band gain stays 1.
            const auto clean = run(voice, true, Rate / 2);
            // What is left of the plosive: output with it minus output without it.
            std::vector<float> residual(in.size());
            for (size_t n = 0; n < in.size(); ++n) residual[n] = on.out[n] - clean.out[n];
            const double plosiveDb = db(bandRms(residual, 0, 180, burst, to) / bandRms(pop, 0, 180, burst, to));
            std::printf("plosive f0=%.0f seed=%u: plosive low band %.1f dB (whole low band %.1f dB, min gain %.1f dB), vowel band %+.2f dB, clean vowel gain min %.2f dB, max step %.3f (input %.3f)\n",
                f0, seed, plosiveDb, db(lowOut / lowIn), db(on.minGain), db(vowelOut / vowelIn), db(clean.minGain), on.maxStep, maxStep(in));
            assert(plosiveDb <= -12);
            assert(std::abs(db(vowelOut / vowelIn)) < 1.0);
            assert(db(clean.minGain) > -1.0);
            assert(on.maxStep <= maxStep(in) * 1.05f + 1e-4f); // no clicks: never a larger sample step
        }
    }
}
/** The dynamic stage alone (the high-pass is fixed): compare with a filter whose suppressor never
 *  cuts because the burst is below its gate. */
static void dynamicStageCuts() {
    const int frames = Rate * 2, burst = Rate;
    const auto voice = vowel(200, frames, 0.08);
    const auto pop = plosive(frames, burst, 0.85, 7);
    std::vector<float> in(static_cast<size_t>(frames));
    for (size_t n = 0; n < in.size(); ++n) in[n] = voice[n] + pop[n];
    const auto on = run(in);
    // Reference: the 80 Hz high-pass only.
    Biquad hp;
    const auto coeffs = biquad::highPass(PopFilter::HighPassHz, 0.70710678);
    std::vector<float> hpOnly(in.size());
    for (size_t n = 0; n < in.size(); ++n) hpOnly[n] = hp.process(coeffs, in[n]);
    const int to = burst + Rate / 5;
    const double extra = db(bandRms(on.out, 0, 180, burst, to) / bandRms(hpOnly, 0, 180, burst, to));
    std::printf("dynamic stage: %.1f dB below the high-pass alone in the low band\n", extra);
    assert(extra <= -6);
}
/** Sustained low male vowels (F0 100-150 Hz, also with a +6 dB proximity-boosted fundamental and a
 *  dark "u"-like spectrum) are not pumped: the low-band gain stays near 1 and steady. */
static void lowNotesAreNotPumped() {
    for (double f0 : {82.0, 100.0, 110.0, 130.0, 150.0}) {
        for (double boost : {0.0, 6.0, 12.0}) {
            const int frames = Rate * 3;
            const auto in = vowel(f0, frames, 0.15, boost);
            const auto r = run(in, true, Rate / 20); // after the 20 ms fade-in + a little
            const double variation = db(r.maxGain) - db(r.minGain);
            std::printf("low note f0=%.0f boost=%+.0f dB: gain %.2f..%.2f dB\n", f0, boost, db(r.minGain), db(r.maxGain));
            assert(db(r.minGain) > -2.0);
            assert(variation < 2.0);
            assert(r.maxStep <= maxStep(in) * 1.05f + 1e-4f);
        }
    }
    // Phrases: the same low note repeated with gaps (onsets every 400 ms) is not cut either.
    const int frames = Rate * 3;
    auto in = vowel(110, frames, 0.15, 6);
    for (int n = 0; n < frames; ++n) {
        const int position = n % (Rate * 2 / 5);
        const float envelope = position < 960 ? position / 960.f : position > Rate / 4 ? std::max(0.f, 1.f - (position - Rate / 4) / 960.f) : 1.f;
        in[size_t(n)] *= envelope;
    }
    const auto r = run(in, true, 0);
    std::printf("repeated low notes: gain min %.2f dB\n", db(r.minGain));
    assert(db(r.minGain) > -3.0);
    // A high voice (220 Hz) that drops an octave to a bassy note (+6 dB fundamental) mid-phrase:
    // a mild, slow dip at most while the normal ratio catches up, never a pump.
    const auto high = vowel(220, frames, 0.12), low = vowel(110, frames, 0.12, 6);
    std::vector<float> phrase(static_cast<size_t>(frames));
    for (int n = 0; n < frames; ++n) {
        const float t = std::clamp((n - 3 * Rate / 2) / 2400.f, 0.f, 1.f); // 50 ms glide
        phrase[size_t(n)] = (1 - t) * high[size_t(n)] + t * low[size_t(n)];
    }
    const auto drop = run(phrase, true, Rate / 20);
    std::printf("octave drop 220 -> 110 Hz: gain min %.2f dB\n", db(drop.minGain));
    assert(db(drop.minGain) > -3.0);
}
/** A plosive as the very first sound of a session (no voice yet, normal ratio at its start value)
 *  and a long breath blast during a vowel are cut too. */
static void firstPlosiveAndBreath() {
    const int frames = Rate;
    const auto pop = plosive(frames, Rate / 4, 0.85, 21);
    const auto first = run(pop);
    const double firstDb = db(bandRms(first.out, 0, 180, Rate / 4, Rate / 2) / bandRms(pop, 0, 180, Rate / 4, Rate / 2));
    std::printf("plosive with no voice before it: low band %.1f dB\n", firstDb);
    assert(firstDb <= -12);
    // Breath blast: 600 ms of low-passed noise (most energy below 150 Hz) on a 150 Hz vowel.
    const int longFrames = Rate * 3, start = Rate * 3 / 2, length = Rate * 3 / 5;
    const auto voice = vowel(150, longFrames, 0.08);
    std::vector<float> breath(static_cast<size_t>(longFrames), 0.f), in(static_cast<size_t>(longFrames));
    std::mt19937 random(8);
    std::normal_distribution<float> noise(0.f, 1.f);
    Biquad a, b;
    const auto lp = biquad::lowPass(120, 0.70710678);
    for (int n = 0; n < length; ++n) {
        const float envelope = std::min(1.f, n / 480.f) * std::min(1.f, (length - n) / 2400.f);
        breath[size_t(start + n)] = 1.2f * envelope * b.process(lp, a.process(lp, noise(random)));
    }
    for (size_t n = 0; n < in.size(); ++n) in[n] = std::clamp(voice[n] + breath[n], -1.f, 1.f);
    const auto on = run(in);
    const auto clean = run(voice);
    std::vector<float> residual(in.size());
    for (size_t n = 0; n < in.size(); ++n) residual[n] = on.out[n] - clean.out[n];
    const double breathDb = db(bandRms(residual, 0, 180, start, start + length) / bandRms(breath, 0, 180, start, start + length));
    std::printf("600 ms breath blast: low band %.1f dB\n", breathDb);
    assert(breathDb <= -8); // noise reaches above the split (2nd-order 120 Hz low-pass), which is kept
}
static void softClipIsSafe() {
    // Transparent below -3 dBFS, never reaches full scale, monotonic and continuous.
    for (int i = -7079; i <= 7079; ++i) { const float x = i / 10000.f; assert(PopFilter::softClip(x) == x); }
    float previous = 0;
    for (int i = 0; i <= 40000; ++i) {
        const float x = i / 10000.f; // up to +12 dBFS
        const float y = PopFilter::softClip(x);
        assert(y <= 1.f && y >= previous && y - previous <= 1e-4f + 1e-6f);
        assert(PopFilter::softClip(-x) == -y);
        previous = y;
    }
    // A clipping burst after a +6 dB fader: every output sample stays within full scale.
    const int frames = Rate;
    auto voice = vowel(150, frames, 0.3);
    const auto pop = plosive(frames, Rate / 2, 1.0, 11);
    auto filter = std::make_unique<PopFilter>();
    filter->setEnabled(true);
    filter->snap(false);
    float peak = 0;
    for (int n = 0; n < frames; ++n) {
        const float x = std::clamp(voice[size_t(n)] + pop[size_t(n)], -1.f, 1.f);
        const float y = filter->limit(2.f * filter->process(x));
        peak = std::max(peak, std::abs(y));
    }
    std::printf("soft clip: peak %.4f (%.2f dBFS) for a +6 dB fader on a clipping burst\n", peak, db(peak));
    assert(peak <= 1.f);
}
static void disabledIsBitExact() {
    const int frames = Rate;
    auto in = vowel(150, frames, 0.3);
    const auto pop = plosive(frames, Rate / 2, 1.0, 5);
    for (int n = 0; n < frames; ++n) in[size_t(n)] = std::clamp(2 * (in[size_t(n)] + pop[size_t(n)]), -2.f, 2.f);
    auto filter = std::make_unique<PopFilter>();
    filter->snap(false); // a new session: disabled
    for (int n = 0; n < frames; ++n) {
        const float x = in[size_t(n)];
        assert(filter->process(x) == x && filter->limit(x) == x);
    }
    // Enabled then disabled again: after the 10 ms fade the output is bit-exact once more.
    filter->setEnabled(true);
    for (int n = 0; n < Rate / 2; ++n) filter->limit(filter->process(in[size_t(n)]));
    assert(filter->active());
    filter->setEnabled(false);
    bool exact = false;
    for (int n = Rate / 2; n < frames; ++n) {
        const float x = in[size_t(n)];
        const float y = filter->limit(filter->process(x));
        if (n > Rate / 2 + PopFilter::FadeFrames + PopFilter::ControlInterval) { assert(y == x); exact = true; }
    }
    assert(exact && !filter->active());
    // A stereo session (music) is never filtered, even when the flag is set.
    filter->setEnabled(true);
    filter->snap(true);
    assert(!filter->mono());
    for (int n = 0; n < Rate / 10; ++n) assert(filter->limit(in[size_t(n)]) == in[size_t(n)]);
    filter->resetControls();
    assert(!filter->enabledValue());
}
/** Toggling while a loud plosive plays: the crossfade keeps the sample steps small. */
static void togglingHasNoClicks() {
    const int frames = Rate * 2;
    const auto voice = vowel(120, frames, 0.15);
    const auto pop = plosive(frames, Rate / 2, 0.9, 9);
    std::vector<float> in(static_cast<size_t>(frames));
    for (size_t n = 0; n < in.size(); ++n) in[n] = std::clamp(voice[n] + pop[n], -1.f, 1.f);
    auto filter = std::make_unique<PopFilter>();
    filter->snap(false);
    float step = 0, previous = 0;
    for (int n = 0; n < frames; ++n) {
        if (n % 2400 == 0) filter->setEnabled((n / 2400) % 2 == 0); // every 50 ms
        const float y = filter->limit(filter->process(in[size_t(n)]));
        if (n > 0) step = std::max(step, std::abs(y - previous));
        previous = y;
    }
    std::printf("toggling every 50 ms: max step %.4f (input %.4f)\n", step, maxStep(in));
    assert(step <= maxStep(in) * 1.25f);
}
/** Silence and quiet rumble are left alone (no modulation of the noise floor); no subnormals. */
static void quietSignalsAreLeftAlone() {
    const int frames = Rate * 2;
    std::vector<float> in(static_cast<size_t>(frames));
    std::mt19937 random(3);
    std::normal_distribution<float> noise(0.f, 0.003f); // ~-50 dBFS hiss
    for (int n = 0; n < frames; ++n) in[size_t(n)] = noise(random) + 0.005f * float(std::sin(2 * Pi * 60 * n / Rate)); // + -46 dBFS hum
    const auto r = run(in);
    std::printf("quiet rumble: gain min %.2f dB\n", db(r.minGain));
    assert(db(r.minGain) > -0.5);
    // Exact silence after a burst decays to exact zeros (undenormal), not subnormals.
    auto filter = std::make_unique<PopFilter>();
    filter->setEnabled(true);
    filter->snap(false);
    const auto pop = plosive(Rate / 2, 0, 0.9, 4);
    for (float x : pop) filter->process(x);
    float last = 1;
    for (int n = 0; n < Rate * 5; ++n) last = filter->process(0.f);
    assert(last == 0.f || std::abs(last) >= 1e-30f);
}
static void cpu() {
    constexpr int Channels = 8, Seconds = 4;
    std::vector<std::unique_ptr<PopFilter>> filters;
    for (int c = 0; c < Channels; ++c) {
        filters.push_back(std::make_unique<PopFilter>());
        filters.back()->setEnabled(true);
        filters.back()->snap(false);
    }
    auto voice = vowel(140, Rate, 0.1);
    const auto pop = plosive(Rate, Rate / 3, 0.8, 2);
    for (int n = 0; n < Rate; ++n) voice[size_t(n)] += pop[size_t(n)];
    float sink = 0;
    const auto start = std::chrono::steady_clock::now();
    for (int s = 0; s < Seconds; ++s)
        for (int n = 0; n < Rate; ++n)
            for (auto& f : filters) sink += f->limit(f->process(voice[size_t(n)]));
    const double elapsed = std::chrono::duration<double>(std::chrono::steady_clock::now() - start).count();
    const double load = elapsed / Seconds;
    std::fprintf(stderr, "cpu: 8 microphone channels filtering = %.2f %% of one core (%.1f ns per channel-frame)%s\n",
        100 * load, 1e9 * elapsed / (double(Seconds) * Rate * Channels), sink == 12345.f ? "!" : "");
#ifdef __OPTIMIZE__
    assert(load < 0.02); // < 2 % of one desktop core (a phone core is ~3-5x slower)
#endif
}
int main() {
    std::setvbuf(stdout, nullptr, _IONBF, 0);
    plosiveIsSuppressed();
    dynamicStageCuts();
    lowNotesAreNotPumped();
    firstPlosiveAndBreath();
    softClipIsSafe();
    disabledIsBitExact();
    togglingHasNoClicks();
    quietSignalsAreLeftAlone();
    cpu();
    std::puts("pop filter tests passed");
}
