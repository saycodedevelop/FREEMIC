#pragma once
// Song key change (0.7) for music channels on the main device, shared by Android (Engine.cpp)
// and Windows (desktop/native/mixer.cpp). Contract: docs/MIXER.md "Pitch shift".
// Audio-thread methods never lock, allocate or call the OS.
#include "AudioCore.h"
#include <cstring>

namespace kl {
namespace pitch {
constexpr int MaxSemitones = 6;
/** Windowed-sinc interpolator: 16 taps (x[i-7] .. x[i+8]), 128 phases, linear between phases. */
constexpr int Taps = 16, Phases = 128, TapsBefore = 7;
/** One kernel per upward shift (+1..+6, cutoff lowered to avoid aliasing) and one shared by
 *  0 and every downward shift (reading slower is an upsampler: full band). */
constexpr int KernelCount = MaxSemitones + 1;
constexpr int FadeFrames = 384; // 8 ms crossfades (splices and setting changes)
constexpr double Pi = 3.14159265358979323846;
inline double besselI0(double x) {
    double sum = 1, term = 1;
    for (int k = 1; k < 40; ++k) {
        term *= (x / (2 * k)) * (x / (2 * k));
        sum += term;
        if (term < 1e-12 * sum) break;
    }
    return sum;
}
inline float ratio(int semitones) { return float(std::pow(2.0, semitones / 12.0)); }
struct Tables {
    // kernel[k][p][t]: tap t for fractional position p / Phases (row Phases = one sample later).
    float kernel[KernelCount][Phases + 1][Taps];
    float fadeIn[FadeFrames + 1]; // raised cosine 0 -> 1; fade-out is 1 - fadeIn
    Tables() {
        constexpr double Beta = 5.0, Half = Taps / 2.0;
        for (int k = 0; k < KernelCount; ++k) {
            // Cutoff relative to Nyquist: 0.9 (21.6 kHz) for reading at <= 1x, 0.9 / ratio when
            // reading faster so nothing folds back (+6 semitones: 15.3 kHz).
            const double cutoff = 0.9 / (k == 0 ? 1.0 : double(ratio(k)));
            for (int p = 0; p <= Phases; ++p) {
                const double frac = double(p) / Phases;
                double sum = 0, h[Taps];
                for (int t = 0; t < Taps; ++t) {
                    const double u = (t - TapsBefore) - frac; // distance from the read point
                    const double x = cutoff * u;
                    const double sinc = std::abs(x) < 1e-12 ? 1.0 : std::sin(Pi * x) / (Pi * x);
                    const double edge = u / Half;
                    const double window = std::abs(edge) >= 1 ? 0.0 : besselI0(Beta * std::sqrt(1 - edge * edge)) / besselI0(Beta);
                    h[t] = cutoff * sinc * window;
                    sum += h[t];
                }
                for (int t = 0; t < Taps; ++t) kernel[k][p][t] = float(h[t] / sum); // unity DC gain
            }
        }
        for (int i = 0; i <= FadeFrames; ++i) fadeIn[i] = float(0.5 - 0.5 * std::cos(Pi * i / FadeFrames));
    }
};
/** Built once (58 KB, static). PitchShifter's constructor touches it so the audio thread never
 *  runs the initialization. */
inline const Tables& tables() {
    static const Tables instance;
    return instance;
}
} // namespace pitch

/**
 * Pitch shift of one channel by -6..+6 semitones without changing its tempo: a real-time
 * WSOLA-style shifter in the time domain.
 *
 * The input is kept in a 2048-frame history. A reader walks through it at `ratio` = 2^(n/12)
 * input frames per output frame with a 16-tap Kaiser-windowed sinc interpolator (cutoff lowered
 * by the ratio when shifting up), so its output is the input transposed by n semitones. Because
 * it reads faster (or slower) than the input arrives, its delay behind the input drifts; when it
 * leaves [MinDelay, MaxDelay] a second reader starts at a delay MinJump..MinJump+Search frames
 * away, at the offset whose upcoming waveform best matches the current reader's (normalized
 * cross-correlation over the crossfade, coarse search on every 4th frame then refined to one
 * frame), and the two are crossfaded with a raised cosine over 8 ms. Matching the waveform keeps
 * the splice phase-continuous (no warble on tonal music); tempo is unchanged because the delay
 * stays bounded. Delay: 11.7..34.7 ms (about 23 ms on average) on this channel only.
 *
 * Stereo: left and right share the readers, interpolation phase, splice points and fades, and
 * the correlation runs on (L+R)/2, so the stereo image does not smear. Mono channels process
 * one side.
 *
 * 0 semitones is a bypass: the output is the input, bit-exact, with no delay (the history is
 * still written so switching on is immediate). Every setting change crossfades over 8 ms from
 * the current output (dry or shifted) to the new one; changes arriving during a crossfade are
 * applied after it. Control threads write the atomic; the audio callback owns everything else.
 */
class PitchShifter {
public:
    static constexpr int MaxSemitones = pitch::MaxSemitones;
    static constexpr int History = 2048; // frames per side (stored twice for wrap-free reads)
    static constexpr int FadeFrames = pitch::FadeFrames;
    static constexpr int ControlInterval = 32;
    /** The reader looks ahead ratio * FadeFrames frames (+ the interpolator's 8) when splicing. */
    static constexpr int MinDelay = 560;
    static constexpr int MinJump = 384, Search = 720;
    static constexpr int MaxDelay = MinDelay + MinJump + Search; // 1664 frames = 34.7 ms
    static_assert(MinDelay > 1.4143 * FadeFrames + pitch::Taps, "look-ahead of a splice");
    static_assert(MaxDelay + FadeFrames / 2 + pitch::Taps < History, "history holds every reader");

    PitchShifter() { (void)pitch::tables(); }

    // Control thread.
    /** Clamped to -6..+6. */
    void setSemitones(int value) {
        semitones.store(std::clamp(value, -MaxSemitones, MaxSemitones), std::memory_order_relaxed);
    }
    int semitonesValue() const { return semitones.load(std::memory_order_relaxed); }
    void resetControls() { semitones.store(0, std::memory_order_relaxed); }

    // Audio thread.
    /** A new session: cleared history, the target setting applied at once (no crossfade). */
    void snap(bool stereoSession) {
        stereo = stereoSession;
        left.fill(0.f); right.fill(0.f); mono.fill(0.f);
        written = 0;
        countdown = ControlInterval;
        fade = 0;
        current = semitonesValue();
        dry = current == 0;
        if (!dry) active = placed(current);
    }
    /** One frame in place (a mono channel arrives as l == r and stays so). */
    void process(float& l, float& r) {
        const uint32_t slot = written & (History - 1);
        left[slot] = left[slot + History] = l;
        if (stereo) right[slot] = right[slot + History] = r;
        mono[slot] = mono[slot + History] = stereo ? 0.5f * (l + r) : l;
        ++written;
        if (--countdown <= 0) { countdown = ControlInterval; control(); }
        if (dry && fade == 0) return; // bypass: bit-exact, no delay
        float outL, outR;
        if (dry) { outL = l; outR = r; }
        else { read(active, outL, outR); advance(active); }
        if (fade > 0) {
            float oldL, oldR;
            if (fadingDry) { oldL = l; oldR = r; }
            else { read(fading, oldL, oldR); advance(fading); }
            const float in = pitch::tables().fadeIn[FadeFrames - fade];
            outL = oldL + in * (outL - oldL);
            outR = oldR + in * (outR - oldR);
            --fade;
        } else if (!dry) {
            spliceIfNeeded();
        }
        l = outL;
        r = stereo ? outR : outL;
    }
    /** Current delay of the shifted signal behind the input in frames (0 when bypassed). */
    float delayFrames() const { return dry ? 0.f : delay(active); }
    /** Semitones the output is moving to or playing (the applied setting). */
    int appliedSemitones() const { return current; }
    bool crossfading() const { return fade > 0; }
    /** Splices so far (tests). */
    uint32_t splices() const { return spliceCount; }

private:
    struct Reader {
        uint32_t index = 0; // input frame (a running count, wraps with `written`)
        float frac = 0.f;   // 0..1 between index and index + 1
        float ratio = 1.f;  // input frames per output frame
        int kernel = 0;
    };
    float delay(const Reader& reader) const {
        return float(int32_t(written - reader.index)) - reader.frac;
    }
    Reader placed(int value) const {
        Reader reader;
        reader.ratio = pitch::ratio(value);
        reader.kernel = value > 0 ? value : 0;
        // Middle of the range the splices land in (see spliceIfNeeded).
        const int start = value > 0 ? MinDelay + MinJump + Search / 2 : MinDelay + Search / 2;
        reader.index = written - uint32_t(start);
        return reader;
    }
    void control() {
        const int target = semitonesValue();
        if (fade > 0 || target == current) return;
        if (target == 0) {
            fading = active; fadingDry = false; dry = true;
        } else {
            fadingDry = dry;
            if (!dry) fading = active;
            active = placed(target);
            dry = false;
        }
        current = target;
        fade = FadeFrames;
    }
    static void advance(Reader& reader) {
        reader.frac += reader.ratio;
        const int whole = int(reader.frac);
        reader.index += uint32_t(whole);
        reader.frac -= float(whole);
    }
    void read(const Reader& reader, float& outL, float& outR) const {
        const auto& kernel = pitch::tables().kernel[reader.kernel];
        const float position = reader.frac * pitch::Phases;
        const int phase = std::min(int(position), pitch::Phases - 1);
        const float blend = position - float(phase);
        const float* c0 = kernel[phase];
        const float* c1 = kernel[phase + 1];
        // One blended kernel for both sides; four independent sums so it vectorizes.
        alignas(16) float c[pitch::Taps];
        for (int t = 0; t < pitch::Taps; ++t) c[t] = c0[t] + blend * (c1[t] - c0[t]);
        const uint32_t base = (reader.index - pitch::TapsBefore) & (History - 1);
        outL = dot(c, left.data() + base);
        outR = stereo ? dot(c, right.data() + base) : outL;
    }
    static float dot(const float* c, const float* x) {
        float s[4] = {0.f, 0.f, 0.f, 0.f};
        for (int t = 0; t < pitch::Taps; t += 4)
            for (int k = 0; k < 4; ++k) s[k] += c[t + k] * x[t + k];
        return (s[0] + s[1]) + (s[2] + s[3]);
    }
    /** Correlation of the next `length` frames after `from` with those after `candidate`
     *  (mono history), every `step` frames, as signed dot^2 / energy. */
    float score(uint32_t from, uint32_t candidate, int length, int step) const {
        const float* a = mono.data() + (from & (History - 1));
        const float* b = mono.data() + (candidate & (History - 1));
        float dot[4] = {0.f, 0.f, 0.f, 0.f}, energy[4] = {1e-9f, 0.f, 0.f, 0.f};
        int i = 0;
        for (; i + 3 * step < length; i += 4 * step) {
            for (int k = 0; k < 4; ++k) {
                const float x = a[i + k * step], y = b[i + k * step];
                dot[k] += x * y; energy[k] += y * y;
            }
        }
        for (; i < length; i += step) { dot[0] += a[i] * b[i]; energy[0] += b[i] * b[i]; }
        const float d = (dot[0] + dot[1]) + (dot[2] + dot[3]);
        const float e = (energy[0] + energy[1]) + (energy[2] + energy[3]);
        return (d >= 0.f ? d * d : -d * d) / e;
    }
    void spliceIfNeeded() {
        const float d = delay(active);
        const bool up = active.ratio > 1.f;
        if (up ? d > float(MinDelay) : d < float(MaxDelay)) return;
        // Both readers cover ratio * FadeFrames input frames during the crossfade.
        const int length = std::min(int(active.ratio * FadeFrames) + 1, History / 2);
        // Up: jump back (more delay); down: jump forward (less delay).
        auto at = [&](int jump) { return up ? active.index - uint32_t(jump) : active.index + uint32_t(jump); };
        int best = MinJump + Search / 2;
        float bestScore = -1e30f;
        for (int jump = MinJump; jump <= MinJump + Search; jump += 4) {
            const float s = score(active.index, at(jump), length, 4);
            if (s > bestScore) { bestScore = s; best = jump; }
        }
        const int coarse = best;
        bestScore = -1e30f;
        for (int jump = coarse - 3; jump <= coarse + 3; ++jump) {
            const float s = score(active.index, at(jump), length, 1);
            if (s > bestScore) { bestScore = s; best = jump; }
        }
        fading = active; fadingDry = false;
        active.index = at(best);
        fade = FadeFrames;
        ++spliceCount;
    }

    std::atomic<int> semitones{0};
    // Audio thread only.
    std::array<float, 2 * History> left{}, right{}, mono{};
    uint32_t written = 0;
    Reader active, fading;
    bool dry = true, fadingDry = false, stereo = false;
    int current = 0, fade = 0, countdown = 0;
    uint32_t spliceCount = 0;
};
} // namespace kl
