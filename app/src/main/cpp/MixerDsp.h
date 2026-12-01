#pragma once
// Main-device mixer DSP shared by Android (Engine.cpp) and Windows (desktop/native/mixer.cpp):
// per-channel vocal removal + bass/treble EQ + reverb send (ChannelStrip), one shared stereo
// reverb on the master bus (Reverb); the round-trip latency probe is in LatencyProbe.h.
// Contract: docs/MIXER.md. Audio-thread methods never lock, allocate or call the OS.
#include "AudioCore.h"
#include "LatencyProbe.h"
#include <complex>
#include <cstdlib>
#include <memory>
#include <vector>

namespace kl {
/** Values this small would decay into subnormals (very slow on x86 and on ARM cores without
 *  flush-to-zero); the mixer's feedback paths flush them to exact zero instead. */
inline float undenormal(float v) { return std::abs(v) < 1e-20f ? 0.f : v; }

struct BiquadCoeffs { float b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0; };
/** RBJ "Audio EQ Cookbook" designs at 48 kHz, computed in double, used in float. */
namespace biquad {
constexpr double Pi = 3.14159265358979323846;
inline BiquadCoeffs normalized(double b0, double b1, double b2, double a0, double a1, double a2) {
    return {float(b0 / a0), float(b1 / a0), float(b2 / a0), float(a1 / a0), float(a2 / a0)};
}
inline BiquadCoeffs lowPass(double hz, double q) {
    const double w = 2 * Pi * hz / Rate, c = std::cos(w), alpha = std::sin(w) / (2 * q);
    return normalized((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + alpha, -2 * c, 1 - alpha);
}
} // namespace biquad
/** Transposed direct form II section with fixed coefficients (passed in, shareable). */
class Biquad {
public:
    float process(const BiquadCoeffs& c, float x) {
        const float y = c.b0 * x + s1;
        s1 = undenormal(c.b1 * x - c.a1 * y + s2);
        s2 = undenormal(c.b2 * x - c.a2 * y);
        return y;
    }
    void reset() { s1 = s2 = 0.f; }
private:
    float s1 = 0.f, s2 = 0.f;
};
inline float approach(float value, float target, float step) {
    if (value < target) return std::min(target, value + step);
    if (value > target) return std::max(target, value - step);
    return value;
}

/** Trapezoidal (TPT/bilinear) one-pole low-pass. Its state is the integrator, so changing the
 *  cutoff never makes the output jump (safe to modulate, unlike a direct-form biquad). */
class OnePole {
public:
    /** Coefficient for a prewarped analog cutoff given as t = tan(pi * fc / Rate). */
    static float coefficient(double t) { return float(t / (1 + t)); }
    float lowpass(float coefficientValue, float x) {
        const float v = (x - s) * coefficientValue;
        const float y = v + s;
        s = undenormal(y + v);
        return y;
    }
    void reset() { s = 0.f; }
private:
    float s = 0.f;
};

/**
 * One main-device channel's processing between the playout buffer and its fader:
 * vocal removal (stereo channels only) -> bass and treble shelves. The reverb send level is
 * smoothed here and applied by the mixer to the post-fader signal.
 *
 * Shelves: first-order bilinear shelving filters (a Baxandall-style tone control) with the
 * half-gain point fixed at 120 Hz (bass) and 6 kHz (treble) for every setting, +-12 dB:
 *   bass:   y = x + (g - 1) * LP(x),  LP cutoff = 120 Hz / sqrt(g)
 *   treble: y = x + (g - 1) * (x - LP(x)), LP cutoff = 6 kHz * sqrt(g)
 * (g = 10^(dB/20); cutoffs prewarped). The linear gains move toward their targets by at most
 * 1/480 per sample (0 -> +12 dB in 30 ms), cutoffs follow every ControlInterval samples, and the
 * one-pole states never jump, so slider moves are zipper- and click-free. At 0 dB the output is
 * bit-exact. Vocal removal crossfades over 20 ms and the send over 10 ms.
 *
 * Control threads write the atomics (any time); the audio callback alone owns the rest.
 */
class ChannelStrip {
public:
    static constexpr float MaxEqDb = 12.f;
    static constexpr double BassHz = 120.0, TrebleHz = 6000.0, CrossoverHz = 150.0;
    static constexpr int ControlInterval = 32;
    static constexpr float GainStep = 1.f / 480.f;
    static constexpr int VocalFadeFrames = 960; // 20 ms
    static constexpr int SendFadeFrames = 480;  // 10 ms

    // Control thread. Non-finite values are ignored; others are clamped.
    void setEq(float bassDb, float trebleDb) {
        if (std::isfinite(bassDb)) bass.store(std::clamp(bassDb, -MaxEqDb, MaxEqDb), std::memory_order_relaxed);
        if (std::isfinite(trebleDb)) treble.store(std::clamp(trebleDb, -MaxEqDb, MaxEqDb), std::memory_order_relaxed);
    }
    void setReverbSend(float value) {
        if (std::isfinite(value)) send.store(std::clamp(value, 0.f, 1.f), std::memory_order_relaxed);
    }
    /** Only stereo sessions remove vocals; the flag is kept but ignored for mono ones. */
    void setVocalRemoval(bool on) { vocal.store(on, std::memory_order_relaxed); }
    float bassValue() const { return bass.load(std::memory_order_relaxed); }
    float trebleValue() const { return treble.load(std::memory_order_relaxed); }
    float sendValue() const { return send.load(std::memory_order_relaxed); }
    bool vocalRemovalValue() const { return vocal.load(std::memory_order_relaxed); }
    /** Control thread: back to defaults (flat, dry, vocals kept) for a new session. */
    void resetControls() {
        bass.store(0.f, std::memory_order_relaxed); treble.store(0.f, std::memory_order_relaxed);
        send.store(0.f, std::memory_order_relaxed); vocal.store(false, std::memory_order_relaxed);
    }

    // Audio thread.
    /** A new session starts at its target settings without smoothing, with cleared filters. */
    void snap(bool stereoSession) {
        stereo = stereoSession;
        targets();
        bassGain = bassTarget; trebleGain = trebleTarget;
        design();
        for (auto* f : {&bassL, &bassR, &trebleL, &trebleR}) f->reset();
        cross1.reset(); cross2.reset();
        vocalMix = vocalTarget;
        sendLevel = sendTarget;
        countdown = ControlInterval;
    }
    /** Processes one frame in place (a mono channel arrives as l == r and stays so). */
    void process(float& l, float& r) {
        if (--countdown <= 0) { countdown = ControlInterval; targets(); design(); }
        sendLevel = approach(sendLevel, sendTarget, 1.f / SendFadeFrames);
        if (vocalMix > 0.f || vocalTarget > 0.f) {
            vocalMix = approach(vocalMix, vocalTarget, 1.f / VocalFadeFrames);
            // L = M + S, R = M - S. Removing the centre above the crossover keeps the sides and
            // the centre's low band: L' = S + low(M), R' = -S + low(M).
            const float mid = 0.5f * (l + r);
            const float low = cross2.process(crossover, cross1.process(crossover, mid));
            const float removed = vocalMix * (mid - low);
            l -= removed; r -= removed;
            if (vocalMix == 0.f && vocalTarget == 0.f) { cross1.reset(); cross2.reset(); }
        }
        bassGain = approach(bassGain, bassTarget, GainStep);
        trebleGain = approach(trebleGain, trebleTarget, GainStep);
        l = shelve(l, bassL, trebleL);
        r = stereo ? shelve(r, bassR, trebleR) : l;
    }
    /** Smoothed reverb send (0..1) for the frame just processed. */
    float sendGain() const { return sendLevel; }
    bool isStereo() const { return stereo; }
private:
    float shelve(float x, OnePole& low, OnePole& high) const {
        const float y = x + (bassGain - 1.f) * low.lowpass(bassCoefficient, x);
        return y + (trebleGain - 1.f) * (y - high.lowpass(trebleCoefficient, y));
    }
    void targets() {
        bassTarget = std::pow(10.f, bassValue() / 20.f);
        trebleTarget = std::pow(10.f, trebleValue() / 20.f);
        vocalTarget = (stereo && vocalRemovalValue()) ? 1.f : 0.f;
        sendTarget = sendValue();
    }
    void design() {
        constexpr double bassWarp = 0.007854143128983589; // tan(pi * BassHz / Rate)
        constexpr double trebleWarp = 0.41421356237309503; // tan(pi * TrebleHz / Rate)
        bassCoefficient = OnePole::coefficient(bassWarp / std::sqrt(double(bassGain)));
        trebleCoefficient = OnePole::coefficient(trebleWarp * std::sqrt(double(trebleGain)));
    }
    std::atomic<float> bass{0.f}, treble{0.f}, send{0.f};
    std::atomic<bool> vocal{false};
    // Audio thread only.
    const BiquadCoeffs crossover = biquad::lowPass(CrossoverHz, 0.70710678); // x2 = LR4
    Biquad cross1, cross2;
    OnePole bassL, bassR, trebleL, trebleR;
    float bassGain = 1.f, trebleGain = 1.f, bassTarget = 1.f, trebleTarget = 1.f;
    float bassCoefficient = 0.f, trebleCoefficient = 0.f;
    float vocalMix = 0.f, vocalTarget = 0.f, sendLevel = 0.f, sendTarget = 0.f;
    bool stereo = false;
    int countdown = 0;
};

/**
 * One shared stereo reverb on the master bus: Freeverb (Jezar's public-domain design: 8
 * damped parallel combs + 4 series allpasses per side, right side spread by 25 samples),
 * tunings scaled to 48 kHz. Room 0.84 feedback, damping 0.2, input gain 0.015 on the summed
 * send, wet return 1.0 (Freeverb's defaults). ~108 KB of preallocated delay lines; every
 * stored value is flushed, so the tail ends in exact zeros instead of subnormals.
 */
namespace freeverb {
constexpr int CombCount = 8, AllpassCount = 4, Spread = 25;
constexpr std::array<int, CombCount> CombTuning{1215, 1293, 1390, 1476, 1548, 1623, 1695, 1760};
constexpr std::array<int, AllpassCount> AllpassTuning{605, 480, 371, 245};
constexpr int poolSize() {
    int total = 0;
    for (int v : CombTuning) total += 2 * v + Spread;
    for (int v : AllpassTuning) total += 2 * v + Spread;
    return total;
}
} // namespace freeverb
class Reverb {
public:
    static constexpr int CombCount = freeverb::CombCount, AllpassCount = freeverb::AllpassCount, Spread = freeverb::Spread;
    static constexpr const std::array<int, CombCount>& CombTuning = freeverb::CombTuning;
    static constexpr const std::array<int, AllpassCount>& AllpassTuning = freeverb::AllpassTuning;
    static constexpr float Feedback = 0.84f, Damp = 0.2f, InputGain = 0.015f, AllpassFeedback = 0.5f;
    Reverb() {
        int offset = 0;
        for (int side = 0; side < 2; ++side) {
            for (int i = 0; i < CombCount; ++i) {
                combs[side][i] = Line{offset, CombTuning[i] + side * Spread};
                offset += combs[side][i].size;
            }
            for (int i = 0; i < AllpassCount; ++i) {
                allpasses[side][i] = Line{offset, AllpassTuning[i] + side * Spread};
                offset += allpasses[side][i].size;
            }
        }
    }
    /** Audio thread. [in] is the summed send (L+R of every channel times its send level). */
    void process(float in, float& outL, float& outR) {
        const float input = in * InputGain;
        float acc[2] = {0.f, 0.f};
        for (int side = 0; side < 2; ++side) {
            for (auto& comb : combs[side]) {
                float& cell = pool[comb.offset + comb.pos];
                const float out = cell;
                comb.store = undenormal(out * (1.f - Damp) + comb.store * Damp);
                cell = undenormal(input + comb.store * Feedback);
                if (++comb.pos == comb.size) comb.pos = 0;
                acc[side] += out;
            }
            for (auto& allpass : allpasses[side]) {
                float& cell = pool[allpass.offset + allpass.pos];
                const float buffered = cell;
                cell = undenormal(acc[side] + buffered * AllpassFeedback);
                acc[side] = buffered - acc[side];
                if (++allpass.pos == allpass.size) allpass.pos = 0;
            }
        }
        outL = acc[0]; outR = acc[1];
    }
    /** Largest stored magnitude (tests). */
    float peakState() const {
        float peak = 0.f;
        for (float v : pool) peak = std::max(peak, std::abs(v));
        return peak;
    }
    /** Smallest non-zero stored magnitude (tests: must never be subnormal). */
    float smallestState() const {
        float low = 1.f;
        for (float v : pool) if (v != 0.f) low = std::min(low, std::abs(v));
        return low;
    }
private:
    struct Line { int offset = 0, size = 1, pos = 0; float store = 0.f; };
    std::array<float, freeverb::poolSize()> pool{};
    std::array<std::array<Line, CombCount>, 2> combs{};
    std::array<std::array<Line, AllpassCount>, 2> allpasses{};
};

} // namespace kl
