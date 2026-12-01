#pragma once
// Pop & wind filter for microphone channels on the main device (docs/MIXER.md "Pop & wind
// filter"), shared by Android (Engine.cpp) and Windows (desktop/native/mixer.cpp).
// No lookahead and no added latency: every stage is a causal IIR filter or a memoryless curve.
#include "MixerDsp.h"

namespace kl {
namespace biquad {
inline BiquadCoeffs highPass(double hz, double q) {
    const double w = 2 * Pi * hz / Rate, c = std::cos(w), alpha = std::sin(w) / (2 * q);
    return normalized((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + alpha, -2 * c, 1 - alpha);
}
inline BiquadCoeffs allPass(double hz, double q) {
    const double w = 2 * Pi * hz / Rate, c = std::cos(w), alpha = std::sin(w) / (2 * q);
    return normalized(1 - alpha, -2 * c, 1 + alpha, 1 + alpha, -2 * c, 1 - alpha);
}
} // namespace biquad

/**
 * Mono (a microphone channel arrives as l == r). Three stages while enabled:
 *
 * 1. High-pass, 2nd-order Butterworth at 90 Hz (12 dB/oct): -3 dB at 90 Hz, -1.6 dB at 110 Hz,
 *    -0.5 dB at 150 Hz; E2 (82 Hz, the lowest note most male singers use) is -3.9 dB. Pitch is
 *    heard from the harmonics, and singing a few cm from a phone lifts this range by 6-10 dB
 *    (proximity effect), so low male voices keep their weight. Wind, breath and handling rumble
 *    fall fast: -12 dB at 45 Hz, -19 dB at 30 Hz, -26 dB at 20 Hz.
 * 2. Dynamic plosive suppressor: the signal is split at 180 Hz into a 4th-order Linkwitz-Riley
 *    low band and its complement (2nd-order allpass - low band = the LR4 high band, in phase
 *    with the low band, so high + g * low never bumps). Peak envelopes (1 ms attack, 30 ms
 *    release) of the low band and of a 300 Hz-3 kHz detector band (the voice's formants) give
 *    the low/mid ratio. A "normal ratio" follows it while a voice is present (falls with 0.5 s,
 *    rises with 1 s, or 3 s while cutting; -30..+6 dB), so a bassy voice or a long low note
 *    becomes the new normal. Only a jump more than 8 dB above normal (reference clamped to
 *    -8..+6 dB) is cut: the low band is held at the reference ratio, at most -18 dB, and only
 *    while it is above -36 dBFS (quiet rumble is never modulated). The gain moves per sample with
 *    a 1 ms attack and a 100 ms release, so it never steps. Above the split nothing changes
 *    (-0.9 dB at 300 Hz and -0.3 dB at 400 Hz at full cut, 0 otherwise).
 * 3. Safety soft clip ([limit], applied post-fader): identity up to -3 dBFS, then a smooth curve
 *    with a continuous slope that approaches but never reaches full scale, so a residual burst
 *    (or a fader at 200 %) rounds off instead of crackling against the hard clamp.
 *
 * Enabling or disabling crossfades over 10 ms; disabled is a bit-exact bypass (states cleared).
 * Control threads write the flag; the audio callback alone owns the rest (no locks, no
 * allocation). CPU: 6 biquads + 2 envelopes per sample, a log10/pow every 16 samples
 * (~22 ns per channel-frame on a desktop core: tests/pop_filter_test.cpp).
 */
class PopFilter {
public:
    static constexpr double HighPassHz = 90.0, SplitHz = 180.0, DetectLowHz = 300.0, DetectHighHz = 3000.0;
    static constexpr float MaxCutDb = 18.f, MarginDb = 8.f;
    static constexpr float NormalMinDb = -30.f, NormalMaxDb = 6.f, NormalStartDb = -8.f;
    static constexpr float ReferenceMinDb = -8.f, ReferenceMaxDb = 6.f;
    static constexpr float LowGate = 0.0158f;   // -36 dBFS: the low band must be louder to be cut
    static constexpr float VoiceFloor = 0.004f; // -48 dBFS: detector band level that counts as a voice
    static constexpr float LimitThreshold = 0.70794578f; // -3 dBFS
    static constexpr int ControlInterval = 16;
    static constexpr int FadeFrames = 480; // 10 ms

    // Control thread.
    void setEnabled(bool on) { enabled.store(on, std::memory_order_relaxed); }
    bool enabledValue() const { return enabled.load(std::memory_order_relaxed); }
    /** A new session starts disabled (bypass); the control layer turns it on for microphones. */
    void resetControls() { enabled.store(false, std::memory_order_relaxed); }

    // Audio thread.
    /** A new session: target state without fading, cleared filters. Stereo sessions (music)
     *  are never filtered, whatever the flag says. */
    void snap(bool stereoSession) {
        stereo = stereoSession;
        target = wanted();
        mix = target;
        clear();
        countdown = ControlInterval;
    }
    /** Pre-EQ stages (high-pass + plosive suppressor) for one mono sample. */
    float process(float x) {
        if (--countdown <= 0) {
            countdown = ControlInterval;
            target = wanted();
            if (mix > 0.f || target > 0.f) control();
        }
        if (mix == 0.f && target == 0.f) return x;
        mix = approach(mix, target, 1.f / FadeFrames);
        const float h = highPass.process(highPassCoeffs, x);
        const float low = split2.process(lowCoeffs, split1.process(lowCoeffs, h));
        const float high = allPassStage.process(allPassCoeffs, h) - low;
        const float mid = detectLow.process(detectLowCoeffs, detectHigh.process(detectHighCoeffs, h));
        envLow = follow(envLow, std::abs(low), EnvRelease);
        envMid = follow(envMid, std::abs(mid), EnvRelease);
        gain += (gainTarget < gain ? GainAttack : GainRelease) * (gainTarget - gain);
        const float y = high + gain * low;
        if (mix == 0.f && target == 0.f) { clear(); return x; }
        return mix >= 1.f ? y : x + mix * (y - x);
    }
    /** Post-fader safety soft clip; follows the same crossfade (identity while disabled). */
    float limit(float x) const {
        if (mix == 0.f) return x;
        const float c = softClip(x);
        return mix >= 1.f ? c : x + mix * (c - x);
    }
    static float softClip(float x) {
        const float a = std::abs(x);
        if (!(a > LimitThreshold)) return x;
        constexpr float room = 1.f - LimitThreshold;
        const float u = (a - LimitThreshold) / room;
        const float y = LimitThreshold + room * (u / (1.f + u));
        return x < 0.f ? -y : y;
    }
    /** Current low-band gain (1 = no cut) and normal ratio in dB (tests, diagnostics). */
    float lowGain() const { return gain; }
    float normalRatioDb() const { return normalDb; }
    float lowLevel() const { return envLow; }
    float midLevel() const { return envMid; }
    bool active() const { return mix > 0.f; }
    /** The session is mono (a microphone): [process] applies. Stereo sessions skip it. */
    bool mono() const { return !stereo; }
private:
    float wanted() const { return enabledValue() && !stereo ? 1.f : 0.f; }
    static float coefficient(double ms) { return float(1.0 - std::exp(-1.0 / (ms * 0.001 * Rate))); }
    inline static const float EnvAttack = coefficient(1.0), EnvRelease = coefficient(30.0);
    inline static const float GainAttack = coefficient(1.0), GainRelease = coefficient(100.0);
    // Normal ratio: updated every ControlInterval samples.
    inline static const float NormalRise = float(1.0 - std::exp(-double(ControlInterval) / (1.0 * Rate)));
    inline static const float NormalRiseCutting = float(1.0 - std::exp(-double(ControlInterval) / (3.0 * Rate)));
    inline static const float NormalFall = float(1.0 - std::exp(-double(ControlInterval) / (0.5 * Rate)));
    static float follow(float env, float value, float release) {
        return undenormal(env + (value > env ? EnvAttack : release) * (value - env));
    }
    void control() {
        const float midLevel = std::max(envMid, 1e-6f);
        const float ratioDb = 20.f * std::log10(std::max(envLow, 1e-9f) / midLevel);
        if (envMid > VoiceFloor) {
            const float rate = ratioDb <= normalDb ? NormalFall : gainTarget < 1.f ? NormalRiseCutting : NormalRise;
            normalDb += rate * (ratioDb - normalDb);
            normalDb = std::clamp(normalDb, NormalMinDb, NormalMaxDb);
        }
        const float reference = std::clamp(normalDb + MarginDb, ReferenceMinDb, ReferenceMaxDb);
        const float excess = std::min(ratioDb - reference, 20.f * std::log10(std::max(envLow, 1e-9f) / LowGate));
        const float cut = std::clamp(excess, 0.f, MaxCutDb);
        gainTarget = cut > 0.f ? std::pow(10.f, -cut / 20.f) : 1.f;
    }
    void clear() {
        highPass.reset(); split1.reset(); split2.reset(); allPassStage.reset(); detectHigh.reset(); detectLow.reset();
        envLow = envMid = 0.f;
        gain = gainTarget = 1.f;
        normalDb = NormalStartDb;
    }
    std::atomic<bool> enabled{false};
    // Audio thread only.
    inline static const BiquadCoeffs highPassCoeffs = biquad::highPass(HighPassHz, 0.70710678);
    inline static const BiquadCoeffs lowCoeffs = biquad::lowPass(SplitHz, 0.70710678); // x2 = LR4
    inline static const BiquadCoeffs allPassCoeffs = biquad::allPass(SplitHz, 0.70710678); // LR4 low + high
    inline static const BiquadCoeffs detectHighCoeffs = biquad::highPass(DetectLowHz, 0.70710678);
    inline static const BiquadCoeffs detectLowCoeffs = biquad::lowPass(DetectHighHz, 0.70710678);
    Biquad highPass, split1, split2, allPassStage, detectHigh, detectLow;
    float envLow = 0.f, envMid = 0.f, gain = 1.f, gainTarget = 1.f, normalDb = NormalStartDb;
    float mix = 0.f, target = 0.f;
    bool stereo = false;
    int countdown = 0;
};
} // namespace kl
