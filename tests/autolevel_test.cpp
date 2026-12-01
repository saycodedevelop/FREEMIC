// Auto level (AutoLevel.h): quiet and loud singers converge (Light, Medium), the reference
// level is unchanged, no pumping on a steady tone or a held note, room noise is not boosted,
// smooth switching, Off is bit-exact, CPU.
#include "AutoLevel.h"
#include <cassert>
#include <chrono>
#include <cstdio>
#include <memory>
#include <random>
#include <vector>
using namespace kl;

static constexpr double Pi = 3.14159265358979323846;
static double db(double ratio) { return 20 * std::log10(std::max(ratio, 1e-12)); }

/** Sung phrases: a vowel (harmonics of f0 through three formants, 1 % vibrato) at RMS [rms] for
 *  [phrase] s, then [gap] s of room noise only; room noise ([noise] RMS) throughout. */
static std::vector<float> phrases(double f0, double rms, double seconds, double phrase, double gap, double noise, unsigned seed) {
    const int frames = int(seconds * Rate), period = int((phrase + gap) * Rate), voiced = int(phrase * Rate);
    std::vector<double> v(static_cast<size_t>(frames), 0.0);
    const double formants[3] = {700, 1200, 2600}, widths[3] = {130, 150, 250};
    double phase[64] = {};
    for (int n = 0; n < frames; ++n) {
        const double f = f0 * (1 + 0.01 * std::sin(2 * Pi * 5.5 * n / Rate));
        double s = 0;
        for (int k = 1; k * f0 < 5000 && k < 64; ++k) {
            double shape = 0.05;
            for (int i = 0; i < 3; ++i) shape += 1.0 / (1 + std::pow((k * f0 - formants[i]) / widths[i], 2)) / (i + 1);
            phase[k] += 2 * Pi * k * f / Rate;
            s += shape / k * std::sin(phase[k]);
        }
        v[size_t(n)] = s;
    }
    double sum = 0;
    for (double x : v) sum += x * x;
    const double scale = rms / std::sqrt(sum / frames);
    std::mt19937 random(seed);
    std::normal_distribution<double> hiss(0, noise);
    std::vector<float> out(static_cast<size_t>(frames));
    for (int n = 0; n < frames; ++n) {
        const int local = n % period;
        // 30 ms fades at each phrase edge, like a singer's onset and release.
        const double env = local >= voiced ? 0.0 : std::min({1.0, local / 1440.0, (voiced - local) / 1440.0});
        out[size_t(n)] = float(v[size_t(n)] * scale * env + hiss(random));
    }
    return out;
}
/** RMS (dB) of [x] over the voiced parts of the phrases from [fromSecond] on. */
static double voicedRms(const std::vector<float>& x, double phrase, double gap, double fromSecond) {
    const int period = int((phrase + gap) * Rate), voiced = int(phrase * Rate);
    double sum = 0;
    long count = 0;
    for (size_t n = size_t(fromSecond * Rate); n < x.size(); ++n) {
        const int local = int(n) % period;
        if (local < 4800 || local > voiced - 4800) continue; // the steady middle of each phrase
        sum += double(x[n]) * x[n];
        ++count;
    }
    return 10 * std::log10(sum / double(count) + 1e-20);
}
static double rmsDb(const std::vector<float>& x, size_t from, size_t to) {
    double sum = 0;
    for (size_t n = from; n < to; ++n) sum += double(x[n]) * x[n];
    return 10 * std::log10(sum / double(to - from) + 1e-20);
}
static std::vector<float> run(const std::vector<float>& in, int mode, std::vector<float>* gains = nullptr) {
    auto level = std::make_unique<AutoLevel>();
    level->setMode(mode);
    level->snap(false);
    std::vector<float> out(in.size());
    for (size_t n = 0; n < in.size(); ++n) {
        out[n] = level->process(in[n]);
        if (gains && n % 16 == 0) gains->push_back(level->gainDb());
    }
    return out;
}

static void curve() {
    // The static curve keeps the reference level and maps quiet/loud closer together.
    for (int mode : {int(AutoLevel::Light), int(AutoLevel::Medium)}) {
        assert(std::abs(AutoLevel::curveDb(mode, AutoLevel::ReferenceDb)) < 1e-4f);
        float previous = 1e9f;
        for (float l = -70.f; l <= 0.f; l += 0.5f) {
            const float out = l + AutoLevel::curveDb(mode, l);
            assert(out <= previous + 1e9f); // finite
            if (previous < 1e8f) assert(out >= previous); // monotonic: louder in stays louder out
            previous = out;
        }
    }
    std::printf("curve: light -35/-20/-10 -> %.1f/%.1f/%.1f, medium -> %.1f/%.1f/%.1f dBFS\n",
        -35 + AutoLevel::curveDb(1, -35), -20 + AutoLevel::curveDb(1, -20), -10 + AutoLevel::curveDb(1, -10),
        -35 + AutoLevel::curveDb(2, -35), -20 + AutoLevel::curveDb(2, -20), -10 + AutoLevel::curveDb(2, -10));
}

/** Quiet, typical and loud singers (phrases with breaths in a quiet room) end up closer. */
static void singersConverge() {
    const double phrase = 1.6, gap = 0.4, seconds = 10.0, noise = 0.0007; // room noise -63 dBFS
    const double levels[3] = {-35, -20, -10};
    double out[3][3];
    for (int i = 0; i < 3; ++i) {
        const auto in = phrases(196, std::pow(10, levels[i] / 20), seconds, phrase, gap, noise, 3u + unsigned(i));
        const double inDb = voicedRms(in, phrase, gap, 2.0);
        for (int mode = 0; mode <= 2; ++mode) out[i][mode] = voicedRms(run(in, mode), phrase, gap, 2.0) - inDb + levels[i];
    }
    const double spreadIn = levels[2] - levels[0];
    const double spreadLight = out[2][1] - out[0][1], spreadMedium = out[2][2] - out[0][2];
    std::printf("singers -35/-20/-10 dBFS: light %.1f/%.1f/%.1f (spread %.1f dB), medium %.1f/%.1f/%.1f (spread %.1f dB), input spread %.0f dB\n",
        out[0][1], out[1][1], out[2][1], spreadLight, out[0][2], out[1][2], out[2][2], spreadMedium, spreadIn);
    for (int i = 0; i < 3; ++i) assert(std::abs(out[i][0] - levels[i]) < 0.01); // Off
    assert(std::abs(out[1][1] - levels[1]) < 1.0 && std::abs(out[1][2] - levels[1]) < 1.0); // typical unchanged
    assert(spreadLight <= spreadIn - 7);
    assert(spreadMedium <= spreadIn - 14);
    assert(out[0][2] - levels[0] <= 9.5); // the boost is limited (+9 dB)
}

/** A steady tone and a long held note: the gain settles and does not pump. */
static void noPumping() {
    for (double hz : {100.0, 220.0, 1000.0}) {
        for (int mode : {1, 2}) {
            // 0.5 s of a quiet room (-63 dBFS), then the tone (-23 dBFS RMS) for 3.5 s.
            std::vector<float> in(static_cast<size_t>(Rate * 4));
            std::mt19937 random(1);
            std::normal_distribution<float> hiss(0.f, 0.0007f);
            for (size_t n = 0; n < in.size(); ++n)
                in[n] = hiss(random) + (n >= size_t(Rate / 2) ? float(0.1 * std::sin(2 * Pi * hz * double(n) / Rate)) : 0.f);
            std::vector<float> gains;
            run(in, mode, &gains);
            float low = 1e9f, high = -1e9f;
            for (size_t i = gains.size() / 2; i < gains.size(); ++i) { low = std::min(low, gains[i]); high = std::max(high, gains[i]); }
            std::printf("steady %4.0f Hz %s: gain %.2f dB, ripple %.3f dB\n", hz, mode == 1 ? "light " : "medium", high, high - low);
            assert(high - low < 0.3f);
        }
    }
    // A quiet singer holding one note for 8 s (after 1 s of a quiet room): the boost is kept.
    auto held = phrases(262, std::pow(10, -35 / 20.0), 9.0, 8.5, 0.5, 0.0007, 9);
    std::vector<float> room(static_cast<size_t>(Rate), 0.f);
    std::mt19937 random(6);
    std::normal_distribution<float> hiss(0.f, 0.0007f);
    for (auto& v : room) v = hiss(random);
    held.insert(held.begin(), room.begin(), room.end());
    std::vector<float> gains;
    run(held, 2, &gains);
    const auto at = [&](double second) { return gains[size_t((second + 1.0) * Rate / 16)]; };
    std::printf("held quiet note, medium: gain %.1f dB at 1 s, %.1f dB at 4 s, %.1f dB at 8 s\n", at(1), at(4), at(8));
    assert(at(1) > 7 && at(8) > 7 && std::abs(at(8) - at(1)) < 1.5);
}

/** Room noise alone (steady hiss, or music bleeding in) is not boosted. */
static void noiseIsNotBoosted() {
    std::mt19937 random(4);
    for (double noiseDb : {-60.0, -50.0, -45.0, -40.0}) {
        std::normal_distribution<float> hiss(0.f, float(std::pow(10, noiseDb / 20)));
        std::vector<float> in(static_cast<size_t>(Rate * 6));
        for (auto& v : in) v = hiss(random);
        for (int mode : {1, 2}) {
            const auto out = run(in, mode);
            const double change = rmsDb(out, Rate / 2, out.size()) - rmsDb(in, Rate / 2, in.size());
            std::printf("noise %.0f dBFS %s: %+.2f dB\n", noiseDb, mode == 1 ? "light " : "medium", change);
            assert(change < 0.5);
        }
    }
    // Noise that starts later (music bleeding into the phone after 2 s of a quiet room): the
    // floor follows it up at 1.5 dB/s: lifted by up to the makeup for a few seconds, then not.
    for (double noiseDb : {-45.0, -40.0}) {
        std::normal_distribution<float> quiet(0.f, 0.0007f), loud(0.f, float(std::pow(10, noiseDb / 20)));
        std::vector<float> in(static_cast<size_t>(Rate * 20));
        for (size_t n = 0; n < in.size(); ++n) in[n] = n < size_t(2 * Rate) ? quiet(random) : loud(random);
        const auto out = run(in, 2);
        double worst = -100;
        int lifted = 0; // seconds lifted by more than 1 dB
        for (int s = 2; s < 20; ++s) {
            const double change = rmsDb(out, size_t(s * Rate), size_t((s + 1) * Rate)) - rmsDb(in, size_t(s * Rate), size_t((s + 1) * Rate));
            worst = std::max(worst, change);
            lifted += change > 1.0 ? 1 : 0;
        }
        const double last = rmsDb(out, size_t(15 * Rate), out.size()) - rmsDb(in, size_t(15 * Rate), in.size());
        std::printf("noise %.0f dBFS starting after 2 s, medium: worst second %+.2f dB, lifted > 1 dB for %d s, after 15 s %+.2f dB\n", noiseDb, worst, lifted, last);
        assert(worst < 9.5 && last < 0.5);
    }
    // Phrases at -35 dBFS: the gaps between them (room noise at -55 dBFS) are not pumped up.
    const double phrase = 1.6, gap = 0.6;
    const auto in = phrases(196, std::pow(10, -35 / 20.0), 8.8, phrase, gap, 0.0018, 7);
    const auto out = run(in, 2);
    const int period = int((phrase + gap) * Rate);
    double worst = -100;
    for (int p = 1; p < 4; ++p) {
        const size_t from = size_t(p * period + int((phrase + 0.4) * Rate)), to = size_t((p + 1) * period); // 0.4 s into the gap
        worst = std::max(worst, rmsDb(out, from, to) - rmsDb(in, from, to));
    }
    std::printf("gaps between quiet phrases (noise -55 dBFS), medium: %+.2f dB\n", worst);
    assert(worst < 1.0);
}

/** Holding the boost (feedback suppressor busy) leaves only the compression. */
static void holdBoost() {
    const auto in = phrases(196, std::pow(10, -35 / 20.0), 4.0, 1.6, 0.4, 0.0007, 5);
    auto level = std::make_unique<AutoLevel>();
    level->setMode(AutoLevel::Medium);
    level->snap(false);
    std::vector<float> out(in.size());
    for (size_t n = 0; n < in.size(); ++n) out[n] = level->process(in[n], true);
    const double change = voicedRms(out, 1.6, 0.4, 1.0) - voicedRms(in, 1.6, 0.4, 1.0);
    std::printf("boost held: quiet singer %+.2f dB\n", change);
    assert(std::abs(change) < 0.5);
}

/** Off is bit-exact (also a stereo session); switching modes never steps. */
static void bypassAndSwitching() {
    std::mt19937 random(2);
    std::normal_distribution<float> noise(0.f, 0.1f);
    std::vector<float> in(static_cast<size_t>(Rate * 3));
    for (auto& v : in) v = noise(random);
    auto off = std::make_unique<AutoLevel>();
    off->snap(false);
    for (float v : in) assert(off->process(v) == v);
    auto stereo = std::make_unique<AutoLevel>();
    stereo->setMode(AutoLevel::Medium);
    stereo->snap(true);
    for (float v : in) assert(stereo->process(v) == v);
    // Off -> light -> medium -> off every 250 ms on a loud singer: no gain step larger than a
    // 5 ms glide allows, and bit-exact again 60 ms after the last switch to off.
    const auto voice = phrases(220, 0.3, 3.0, 3.0, 0.0, 0.0005, 8);
    auto level = std::make_unique<AutoLevel>();
    level->snap(false);
    double worstJump = 0;
    float previousGain = 1.f;
    const int last = Rate * 2;
    for (int n = 0; n < Rate * 3; ++n) {
        if (n % 12000 == 0 && n <= last) level->setMode((n / 12000) % 3 == 2 || n == last ? AutoLevel::Off : (n / 12000) % 3);
        const float x = voice[size_t(n)];
        const float y = level->process(x);
        if (std::abs(x) > 0.05f) {
            const float g = y / x;
            if (n > 0) worstJump = std::max(worstJump, double(std::abs(db(g) - db(previousGain))));
            previousGain = g;
        }
        if (n > last + Rate * 6 / 100) assert(y == x);
    }
    std::printf("switching modes every 250 ms: largest per-sample gain change %.3f dB\n", worstJump);
    assert(worstJump < 0.1);
}

static void cpu() {
    constexpr int Channels = 8, Seconds = 4;
    std::vector<std::unique_ptr<AutoLevel>> levels;
    for (int c = 0; c < Channels; ++c) {
        levels.push_back(std::make_unique<AutoLevel>());
        levels.back()->setMode(AutoLevel::Medium);
        levels.back()->snap(false);
    }
    const auto voice = phrases(196, 0.05, 1.0, 0.8, 0.2, 0.001, 1);
    float sink = 0;
    const auto start = std::chrono::steady_clock::now();
    for (int s = 0; s < Seconds; ++s)
        for (int n = 0; n < Rate; ++n)
            for (auto& l : levels) sink += l->process(voice[size_t(n)]);
    const double elapsed = std::chrono::duration<double>(std::chrono::steady_clock::now() - start).count();
    std::fprintf(stderr, "cpu: 8 channels auto level = %.2f %% of one core (%.1f ns per channel-frame)%s\n",
        100 * elapsed / Seconds, 1e9 * elapsed / (double(Seconds) * Rate * Channels), sink == 12345.f ? "!" : "");
#if defined(__OPTIMIZE__) && !defined(__SANITIZE_ADDRESS__) // timing only means something without sanitizers
    assert(elapsed / Seconds < 0.01); // < 1 % of one desktop core
#endif
}

int main() {
    std::setvbuf(stdout, nullptr, _IONBF, 0);
    curve();
    singersConverge();
    noPumping();
    noiseIsNotBoosted();
    holdBoost();
    bypassAndSwitching();
    cpu();
    std::puts("auto level tests passed");
}
