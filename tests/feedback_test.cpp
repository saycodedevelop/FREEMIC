// Feedback suppression (FeedbackSuppressor.h): simulated speaker -> room -> microphone loops
// with loop gain > 1 (one or two frequencies, a drifting one, with a singer on top), sung
// vowels and held notes that must not be notched, no clicks, bit-exact bypass, CPU.
#include "FeedbackSuppressor.h"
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

inline BiquadCoeffs peaking(double hz, double q, double gainDb) {
    const double a = std::pow(10.0, gainDb / 40), w = 2 * Pi * hz / Rate, alpha = std::sin(w) / (2 * q), c = std::cos(w);
    return biquad::normalized(1 + alpha * a, -2 * c, 1 - alpha * a, 1 + alpha / a, -2 * c, 1 - alpha / a);
}
inline BiquadCoeffs bandPass(double hz, double q) {
    const double w = 2 * Pi * hz / Rate, alpha = std::sin(w) / (2 * q), c = std::cos(w);
    return biquad::normalized(alpha, 0, -alpha, 1 + alpha, -2 * c, 1 - alpha);
}

/** A sung vowel: harmonics of f0 (-6 dB/oct source) through three formants ("a"), vibrato
 *  [vibrato] (relative depth, 5.5 Hz), a slow random pitch wander [wander] (relative RMS),
 *  20 ms fade in, RMS [rms]. [partials] < 0 means a "pure-ish" note: the fundamental plus a
 *  2nd harmonic at [partials] dB and a 3rd 10 dB below that. */
static std::vector<float> voice(double f0, int frames, double rms, double vibrato, double wander, unsigned seed,
                                double partials = 0) {
    std::vector<double> out(size_t(frames), 0.0);
    const double formants[3] = {700, 1200, 2600}, widths[3] = {130, 150, 250};
    double phase[64] = {};
    std::mt19937 random(seed);
    std::normal_distribution<double> step(0, 1);
    double drift = 0, drift2 = 0;
    const double smooth = 1 - std::exp(-2 * Pi * 4.0 / Rate); // ~4 Hz random pitch movement
    for (int n = 0; n < frames; ++n) {
        drift += smooth * (step(random) * 40 - drift);
        drift2 += smooth * (drift - drift2);
        const double f = f0 * (1 + vibrato * std::sin(2 * Pi * 5.5 * n / Rate) + wander * drift2 / 3.0);
        double v = 0;
        for (int k = 1; k * f0 < 5000 && k < 64; ++k) {
            double amp;
            if (partials < 0) {
                if (k > 3) break;
                amp = k == 1 ? 1.0 : std::pow(10, (partials - (k == 3 ? 10 : 0)) / 20);
            } else {
                const double hz = k * f0;
                double shape = 0.05;
                for (int i = 0; i < 3; ++i) shape += 1.0 / (1 + std::pow((hz - formants[i]) / widths[i], 2)) / (i + 1);
                amp = shape / k;
            }
            phase[k] += 2 * Pi * k * f / Rate;
            v += amp * std::sin(phase[k]);
        }
        out[size_t(n)] = v;
    }
    double sum = 0;
    for (double v : out) sum += v * v;
    const double scale = rms / std::sqrt(sum / frames);
    std::vector<float> result(static_cast<size_t>(frames));
    for (int n = 0; n < frames; ++n) result[size_t(n)] = float(out[size_t(n)] * scale * std::min(1.0, n / 960.0));
    return result;
}

static constexpr int Hop() { return 1200; } // measurement blocks of 25 ms
/** The acoustic loop: channel output -> safety soft clip -> speaker/room (broadband gain and
 *  resonances) -> delay -> microphone (+ noise + singer) -> channel input. */
struct Room {
    double gain = 0.32;
    std::vector<double> hz{1000};
    double q = 12, boostDb = 12;
    double driftHzPerSecond = 0;
    int delay = 2880; // 60 ms round trip (Wi-Fi, buffers, air)
};
struct LoopResult {
    std::vector<float> out, band;        // channel output; its level around the howl in 25 ms blocks (dB)
    int firstNotchFrame = -1;            // sample when the first notch was placed
    int maxNotches = 0;
    float peak = 0;                      // largest output sample
    std::vector<float> depths;           // final notch depths
};
static LoopResult loop(const Room& room, double seconds, int unstableAt, bool enabled, double noiseRms,
                       const std::vector<float>* singer, double faderBefore = 0.6) {
    auto fs = std::make_unique<FeedbackSuppressor>();
    fs->setEnabled(enabled);
    fs->snap(false);
    const int frames = int(seconds * Rate);
    std::vector<float> line(size_t(room.delay), 0.f);
    size_t pos = 0;
    std::vector<Biquad> resonance(room.hz.size());
    std::vector<BiquadCoeffs> coeffs(room.hz.size());
    std::vector<Biquad> measure(room.hz.size() * 2);
    std::vector<BiquadCoeffs> measureCoeffs(room.hz.size());
    std::mt19937 random(7);
    std::normal_distribution<float> noise(0.f, float(noiseRms));
    LoopResult r;
    r.out.resize(size_t(frames));
    double block = 0;
    for (int n = 0; n < frames; ++n) {
        if (n % 32 == 0) {
            for (size_t i = 0; i < room.hz.size(); ++i) {
                const double f = room.hz[i] + room.driftHzPerSecond * double(n) / Rate;
                coeffs[i] = peaking(f, room.q, room.boostDb);
                measureCoeffs[i] = bandPass(f, 8);
            }
        }
        // Microphone: the room's copy of what the speaker played one round trip ago.
        double acoustic = line[pos] * room.gain;
        for (size_t i = 0; i < resonance.size(); ++i) acoustic = resonance[i].process(coeffs[i], float(acoustic));
        float mic = float(acoustic) + noise(random) + (singer && size_t(n) < singer->size() ? (*singer)[size_t(n)] : 0.f);
        const float y = fs->process(mic);
        const float fader = n < unstableAt ? float(faderBefore) : 1.f;
        const float speaker = PopFilter::softClip(y * fader);
        line[pos] = speaker;
        pos = (pos + 1) % line.size();
        r.out[size_t(n)] = y;
        r.peak = std::max(r.peak, std::abs(y));
        double bandValue = 0;
        for (size_t i = 0; i < room.hz.size(); ++i)
            bandValue += measure[2 * i + 1].process(measureCoeffs[i], measure[2 * i].process(measureCoeffs[i], y));
        block += bandValue * bandValue;
        if ((n + 1) % Hop() == 0) { r.band.push_back(float(10 * std::log10(block / Hop() + 1e-20))); block = 0; }
        if ((n + 1) % 480 == 0) fs->analyze(); // the worker's 10 ms period
        const int used = fs->activeNotches();
        if (used > 0 && r.firstNotchFrame < 0) r.firstNotchFrame = n;
        r.maxNotches = std::max(r.maxNotches, used);
    }
    for (int i = 0; i < FeedbackSuppressor::MaxNotches; ++i) if (fs->notch(i).used) r.depths.push_back(fs->notch(i).depthDb);
    return r;
}
static double blockSeconds(size_t index) { return double(index + 1) * Hop() / Rate; }

struct Verdict { double audible = -1, peakAt = -1, riseDb = 0, finalDb = 0, baseline = 0; };
/** Howl band level relative to its stable baseline (before [unstableAt]). */
static Verdict judge(const LoopResult& r, int unstableAt) {
    Verdict v;
    const size_t start = size_t(unstableAt / Hop());
    double base = 0;
    for (size_t i = start - 12; i < start; ++i) base += r.band[i];
    v.baseline = base / 12;
    size_t peak = start;
    for (size_t i = start; i < r.band.size(); ++i) {
        if (v.audible < 0 && r.band[i] > v.baseline + 10) v.audible = blockSeconds(i);
        if (r.band[i] > r.band[peak]) peak = i;
    }
    v.peakAt = blockSeconds(peak);
    v.riseDb = r.band[peak] - v.baseline;
    double last = 0;
    for (size_t i = r.band.size() - 40; i < r.band.size(); ++i) last += r.band[i];
    v.finalDb = last / 40 - v.baseline;
    return v;
}

static void howlIsCaught() {
    struct Case { const char* name; Room room; bool singer; double noise; };
    std::vector<Case> cases;
    cases.push_back({"1 kHz", Room{}, false, 0.003});
    Room loud; loud.gain = 0.45; loud.hz = {1600}; // loop gain +5 dB: fast growth
    cases.push_back({"1.6 kHz, +5 dB loop", loud, false, 0.003});
    Room two; two.hz = {800, 2500};
    cases.push_back({"800 Hz + 2.5 kHz", two, false, 0.003});
    Room drift; drift.hz = {1000}; drift.driftHzPerSecond = 15; // the phone moves: 1000 -> 1090 Hz
    cases.push_back({"drifting 15 Hz/s", drift, false, 0.003});
    Room low; low.hz = {350}; low.delay = 4320; low.gain = 0.4; // 90 ms round trip
    cases.push_back({"350 Hz, 90 ms", low, false, 0.003});
    Room sung; sung.hz = {1250};
    cases.push_back({"1.25 kHz under a singer", sung, true, 0.002});
    const int unstableAt = Rate; // the fader goes up after 1 s
    for (const auto& c : cases) {
        const double seconds = 6.0;
        std::vector<float> singer;
        if (c.singer) singer = voice(220, int(seconds * Rate), 0.05, 0.012, 0.004, 11);
        const auto off = loop(c.room, 3.0, unstableAt, false, c.noise, c.singer ? &singer : nullptr);
        const auto on = loop(c.room, seconds, unstableAt, true, c.noise, c.singer ? &singer : nullptr);
        const auto vOff = judge(off, unstableAt), vOn = judge(on, unstableAt);
        std::printf("loop %-24s off: +%.0f dB, peak %.2f | on: audible %.2f s, peak at %.2f s (+%.1f dB), caught %.2f s, "
                    "end %+.1f dB, notches %d (depth",
            c.name, vOff.riseDb, off.peak, vOn.audible - 1.0, vOn.peakAt - 1.0, vOn.riseDb,
            on.firstNotchFrame < 0 ? -1.0 : double(on.firstNotchFrame - unstableAt) / Rate, vOn.finalDb, on.maxNotches);
        for (float d : on.depths) std::printf(" %.0f", d);
        std::printf(" dB), out peak %.2f\n", on.peak);
        assert(vOff.riseDb > 30); // without suppression the loop howls up to the soft clip
        assert(on.firstNotchFrame > 0);
        // Caught and stable within 0.5 s of becoming audible (10 dB over the room), bounded level.
        assert(vOn.audible < 0 || vOn.peakAt - vOn.audible <= 0.5);
        assert(vOn.riseDb < 30);
        assert(vOn.finalDb < 3);
        assert(on.peak < 0.6f);
    }
}

/** Sung vowels (vibrato, natural pitch wander) and held notes are never notched. */
static void singingIsLeftAlone() {
    struct Note { double f0, vibrato, wander, partials, seconds; const char* name; };
    const Note notes[] = {
        {110, 0.010, 0.003, 0, 3, "vowel 110 Hz, vibrato 1 %"},
        {196, 0.010, 0.003, 0, 3, "vowel 196 Hz, vibrato 1 %"},
        {262, 0.005, 0.002, 0, 3, "vowel 262 Hz, vibrato 0.5 %"},
        {330, 0.015, 0.003, 0, 3, "vowel 330 Hz, vibrato 1.5 %"},
        {440, 0.010, 0.002, 0, 3, "vowel 440 Hz, vibrato 1 %"},
        {523, 0.008, 0.002, 0, 3, "vowel 523 Hz, vibrato 0.8 %"},
        {784, 0.010, 0.002, 0, 3, "vowel 784 Hz, vibrato 1 %"},
        {220, 0.000, 0.003, 0, 1, "held 220 Hz, straight, 1 s"},
        {440, 0.000, 0.002, 0, 1, "held 440 Hz, straight, 1 s"},
        {660, 0.000, 0.002, 0, 3, "held 660 Hz, straight, 3 s"},
        {440, 0.000, 0.002, -20, 1, "pure-ish 440 Hz (2nd -20 dB), 1 s"},
        {523, 0.000, 0.002, -25, 3, "pure-ish 523 Hz (2nd -25 dB), 3 s"},
        {880, 0.003, 0.002, -22, 3, "pure-ish 880 Hz (2nd -22 dB), 3 s"},
    };
    unsigned seed = 1;
    for (const auto& note : notes) {
        const int frames = int(note.seconds * Rate) + Rate / 2;
        auto in = voice(note.f0, int(note.seconds * Rate), 0.1, note.vibrato, note.wander, seed++, note.partials);
        in.resize(size_t(frames), 0.f);
        std::mt19937 random(seed);
        std::normal_distribution<float> noise(0.f, 0.001f);
        for (auto& v : in) v += noise(random);
        auto fs = std::make_unique<FeedbackSuppressor>();
        fs->setEnabled(true);
        fs->snap(false);
        int maxNotches = 0;
        double inEnergy = 0, outEnergy = 0, diff = 0;
        for (int n = 0; n < frames; ++n) {
            const float y = fs->process(in[size_t(n)]);
            inEnergy += double(in[size_t(n)]) * in[size_t(n)];
            outEnergy += double(y) * y;
            diff = std::max(diff, double(std::abs(y - in[size_t(n)])));
            if ((n + 1) % 480 == 0) fs->analyze();
            maxNotches = std::max(maxNotches, fs->activeNotches());
        }
        const double change = 10 * std::log10(outEnergy / inEnergy);
        std::printf("%-36s notches %d, level change %+.2f dB\n", note.name, maxNotches, change);
        assert(maxNotches == 0);
        assert(diff == 0.0); // untouched, bit for bit
    }
}

struct HighBand {
    BiquadCoeffs c = biquad::highPass(11000, 0.70710678);
    Biquad s[4];
    float process(float x) { for (auto& b : s) x = b.process(c, x); return x; }
};
/** Engaging, deepening, retuning (LRU) and releasing notches adds no broadband click energy. */
static void noClicks() {
    // A sequence of 10 pure tones (each one is a "howl": stable, no harmonics) at different
    // frequencies, 0.6 s each, over a singer and hiss; then 30 s of the singer only (release).
    const double tones[] = {700, 1100, 1500, 1900, 2300, 2700, 3100, 3500, 3900, 4300};
    const int toneFrames = int(0.6 * Rate), total = 10 * toneFrames + 30 * Rate;
    auto in = voice(196, total, 0.03, 0.01, 0.003, 21);
    std::mt19937 random(5);
    std::normal_distribution<float> noise(0.f, 0.001f);
    double phase = 0;
    for (int n = 0; n < total; ++n) {
        in[size_t(n)] += noise(random);
        if (n < 10 * toneFrames) {
            const double f = tones[n / toneFrames];
            phase += 2 * Pi * f / Rate;
            const int local = n % toneFrames;
            const double env = std::min({1.0, local / 480.0, (toneFrames - local) / 480.0}); // 10 ms fades
            in[size_t(n)] += float(0.2 * env * std::sin(phase));
        }
    }
    auto fs = std::make_unique<FeedbackSuppressor>();
    fs->setEnabled(true);
    fs->snap(false);
    // Click detector: 8th-order high-pass at 11 kHz (the 4.3 kHz tone leaks < -70 dB), 5 ms RMS.
    // A click is broadband; a notch moving on a tone or the voice only changes their own band.
    HighBand inHigh, outHigh;
    double worstRatio = 0, inWindow = 0, outWindow = 0;
    int maxNotches = 0, released = -1, worstAt = 0;
    std::vector<float> out(static_cast<size_t>(total));
    for (int n = 0; n < total; ++n) {
        const float y = fs->process(in[size_t(n)]);
        out[size_t(n)] = y;
        const float a = inHigh.process(in[size_t(n)]), b = outHigh.process(y);
        inWindow += double(a) * a; outWindow += double(b) * b;
        if ((n + 1) % 240 == 0) {
            const double ratio = std::sqrt((outWindow + 1e-12) / (inWindow + 1e-12));
            if (ratio > worstRatio) { worstRatio = ratio; worstAt = n; }
            inWindow = outWindow = 0;
        }
        if ((n + 1) % 480 == 0) fs->analyze();
        maxNotches = std::max(maxNotches, fs->activeNotches());
        if (n > 10 * toneFrames && released < 0 && fs->activeNotches() == 0) released = n - 10 * toneFrames;
    }
    std::printf("10 tones: notches max %d (cap 8), all released %.1f s after the last tone, worst 11 kHz+ band "
                "out/in %+.2f dB (at %.2f s)\n", maxNotches, released / double(Rate), db(worstRatio), worstAt / double(Rate));
    assert(maxNotches == FeedbackSuppressor::MaxNotches);
    assert(released > 5 * Rate && released < 30 * Rate); // holds 5 s, releases over seconds
    assert(db(worstRatio) < 0.5);
    // Toggling the switch every 100 ms while notches are deep: no clicks either.
    auto toggled = std::make_unique<FeedbackSuppressor>();
    toggled->setEnabled(true);
    toggled->snap(false);
    inHigh = HighBand{}; outHigh = HighBand{};
    worstRatio = 0; inWindow = outWindow = 0;
    for (int n = 0; n < 4 * toneFrames; ++n) {
        if (n > 2 * toneFrames && n % 4800 == 0) toggled->setEnabled((n / 4800) % 2 == 0);
        const float y = toggled->process(in[size_t(n)]);
        const float a = inHigh.process(in[size_t(n)]), b = outHigh.process(y);
        inWindow += double(a) * a; outWindow += double(b) * b;
        if ((n + 1) % 240 == 0) {
            worstRatio = std::max(worstRatio, std::sqrt((outWindow + 1e-12) / (inWindow + 1e-12)));
            inWindow = outWindow = 0;
        }
        if ((n + 1) % 480 == 0) toggled->analyze();
    }
    std::printf("toggling every 100 ms: worst 11 kHz+ band out/in %+.2f dB\n", db(worstRatio));
    assert(db(worstRatio) < 0.5);
}

/** Disabled (and a stereo session) is a bit-exact bypass, also right after notches faded out. */
static void bypassIsBitExact() {
    std::mt19937 random(9);
    std::normal_distribution<float> noise(0.f, 0.2f);
    std::vector<float> in(static_cast<size_t>(Rate * 3));
    double phase = 0;
    for (size_t n = 0; n < in.size(); ++n) { phase += 2 * Pi * 1500 / Rate; in[n] = noise(random) * 0.05f + 0.3f * float(std::sin(phase)); }
    auto fs = std::make_unique<FeedbackSuppressor>();
    fs->snap(false);
    for (size_t n = 0; n < in.size(); ++n) { assert(fs->process(in[n]) == in[n]); if (n % 480 == 0) fs->analyze(); }
    assert(fs->activeNotches() == 0);
    auto stereo = std::make_unique<FeedbackSuppressor>();
    stereo->setEnabled(true);
    stereo->snap(true);
    for (size_t n = 0; n < in.size(); ++n) { assert(stereo->process(in[n]) == in[n]); if (n % 480 == 0) stereo->analyze(); }
    assert(stereo->activeNotches() == 0);
    // On: the tone is notched; off again: 20 ms fade, then bit-exact.
    auto on = std::make_unique<FeedbackSuppressor>();
    on->setEnabled(true);
    on->snap(false);
    bool changed = false;
    for (size_t n = 0; n < in.size(); ++n) {
        if (n == in.size() / 2) on->setEnabled(false);
        const float y = on->process(in[n]);
        if (n < in.size() / 2) changed |= y != in[n];
        if (n > in.size() / 2 + Rate / 5) assert(y == in[n]);
        if ((n + 1) % 480 == 0) on->analyze();
    }
    assert(changed);
    assert(on->activeNotches() == 0);
    // A new session clears the notches at once.
    on->setEnabled(true);
    for (size_t n = 0; n < in.size() / 2; ++n) { on->process(in[n]); if ((n + 1) % 480 == 0) on->analyze(); }
    assert(on->activeNotches() > 0);
    on->snap(false);
    for (int n = 0; n < 960; ++n) { assert(on->process(in[size_t(n)]) == in[size_t(n)]); if ((n + 1) % 480 == 0) on->analyze(); }
    assert(on->activeNotches() == 0);
    std::puts("bypass: disabled, stereo and after fading out are bit-exact");
}

/** Silence after a howl ends in exact zeros (no subnormals in the notch states). */
static void noSubnormals() {
    auto fs = std::make_unique<FeedbackSuppressor>();
    fs->setEnabled(true);
    fs->snap(false);
    double phase = 0;
    for (int n = 0; n < Rate; ++n) { phase += 2 * Pi * 2000 / Rate; fs->process(0.4f * float(std::sin(phase))); if ((n + 1) % 480 == 0) fs->analyze(); }
    assert(fs->activeNotches() > 0);
    float last = 1;
    for (int n = 0; n < Rate * 3; ++n) last = fs->process(0.f);
    assert(last == 0.f);
}

static void cpu() {
    constexpr int Channels = 8, Seconds = 3;
    // Worst case: every channel has all 8 notches engaged (8 simultaneous tones).
    std::vector<float> in(static_cast<size_t>(Rate));
    const double tones[8] = {530, 870, 1190, 1730, 2310, 2970, 3730, 4570}; // no two on one harmonic lattice
    for (int n = 0; n < Rate; ++n) {
        double v = 0;
        for (double f : tones) v += 0.05 * std::sin(2 * Pi * f * n / Rate);
        in[size_t(n)] = float(v);
    }
    std::vector<std::unique_ptr<FeedbackSuppressor>> channels;
    for (int c = 0; c < Channels; ++c) {
        channels.push_back(std::make_unique<FeedbackSuppressor>());
        channels.back()->setEnabled(true);
        channels.back()->snap(false);
    }
    for (int n = 0; n < Rate; ++n) for (auto& f : channels) { f->process(in[size_t(n)]); if ((n + 1) % 480 == 0) f->analyze(); }
    for (auto& f : channels) assert(f->activeNotches() == 8);
    float sink = 0;
    double audio = 0, analysis = 0;
    for (int s = 0; s < Seconds; ++s) {
        for (int hop = 0; hop + Hop() <= Rate; hop += Hop()) {
            auto start = std::chrono::steady_clock::now();
            for (int n = hop; n < hop + Hop(); ++n) for (auto& f : channels) sink += f->process(in[size_t(n)]);
            audio += std::chrono::duration<double>(std::chrono::steady_clock::now() - start).count();
            start = std::chrono::steady_clock::now();
            for (auto& f : channels) f->analyze(); // one 25 ms frame each
            analysis += std::chrono::duration<double>(std::chrono::steady_clock::now() - start).count();
        }
    }
    std::fprintf(stderr, "cpu: 8 channels x 8 notches audio thread = %.2f %% of one core (%.1f ns per channel-frame); "
                         "analysis = %.2f %% of one core (%.0f us per 25 ms frame)%s\n",
        100 * audio / Seconds, 1e9 * audio / (double(Seconds) * Rate * Channels), 100 * analysis / Seconds,
        1e6 * analysis / (double(Seconds) * Channels * 40), sink == 12345.f ? "!" : "");
#if defined(__OPTIMIZE__) && !defined(__SANITIZE_ADDRESS__) // timing only means something without sanitizers
    assert(audio / Seconds < 0.03);    // < 3 % of one desktop core for 64 engaged notches (~1.8 % measured)
    assert(analysis / Seconds < 0.05); // < 5 % for 8 channels' FFT analysis
#endif
}

int main() {
    std::setvbuf(stdout, nullptr, _IONBF, 0);
    howlIsCaught();
    singingIsLeftAlone();
    noClicks();
    bypassIsBitExact();
    noSubnormals();
    cpu();
    std::puts("feedback tests passed");
}
