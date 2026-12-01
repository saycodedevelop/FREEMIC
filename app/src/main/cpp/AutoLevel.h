#pragma once
// Automatic vocal level for microphone channels on the main device (docs/MIXER.md "Auto
// level"), shared by Android (Engine.cpp) and Windows (desktop/native/mixer.cpp).
// No lookahead and no added latency: a feed-forward RMS leveler whose gain is applied to the
// current sample; overshoot during the attack is left to the post-fader safety soft clip.
#include "PopFilter.h"

namespace kl {

/**
 * Mono (a microphone channel arrives as l == r). Placed after the pop & wind filter, the
 * feedback notches and the EQ, before the fader (docs/MIXER.md explains the order).
 *
 * Detector: mean square with a 10 ms one-pole (symmetric), read every 16 samples in dB and
 * smoothed with a 10 ms attack and a 300 ms release (the "RMS level").
 * Static curve (gain in dB from the RMS level L): a soft-knee (12 dB) downward compressor
 * plus makeup chosen so the reference singing level R = -20 dBFS RMS stays unchanged:
 *   Light:  2:1 above -26 dBFS, makeup +3 dB  (-10 -> -15, -20 -> -20, -35 -> -32 dBFS)
 *   Medium: 4:1 above -32 dBFS, makeup +9 dB  (-10 -> -17.5, -20 -> -20, -35 -> -26 dBFS)
 * The makeup is the only upward gain (at most +3 / +9 dB, below the knee). It is gate-aware:
 * the positive part of the gain is weighted (smoothed over 100 ms) by how far the RMS level is
 * above -50 dBFS (full from -44 dBFS) and above the room's noise floor + 10 dB (full 6 dB
 * higher). The floor follows the 10 ms level down within 20 ms (breaths, gaps between phrases)
 * and rises by at most 1.5 dB/s, so steady room noise, music bleeding into the phone and a
 * sender's noise gate tail are never pumped up, while a held note keeps its level for many
 * seconds. The boost is also held at 0 dB while the feedback suppressor is catching a howl
 * (more gain would feed the loop). The gain is smoothed with a 5 ms one-pole and interpolated
 * linearly per sample, so it never steps.
 *
 * Off is a bit-exact bypass (states cleared); switching on or off crossfades over 50 ms and
 * Light <-> Medium glides with the gain smoothing. Control threads write the mode; the audio
 * callback alone owns the rest (no locks, no allocation). CPU: one multiply-add per sample for
 * the detector and one for the gain, a log10/pow every 16 samples (tests/autolevel_test.cpp).
 */
class AutoLevel {
public:
    enum Mode : int { Off = 0, Light = 1, Medium = 2 };
    static constexpr float ReferenceDb = -20.f, KneeDb = 12.f;
    static constexpr float LightRatio = 2.f, LightThresholdDb = -26.f;
    static constexpr float MediumRatio = 4.f, MediumThresholdDb = -32.f;
    static constexpr float BoostFloorDb = -50.f, BoostRampDb = 6.f, NoiseMarginDb = 10.f;
    static constexpr int ControlInterval = 16;
    static constexpr int FadeFrames = 2400; // 50 ms
    static constexpr float FloorRiseDbPerSecond = 1.5f;
    static constexpr int WarmupTicks = 60; // 20 ms

    // Control thread. Unknown values are ignored.
    void setMode(int value) { if (value >= Off && value <= Medium) mode.store(value, std::memory_order_relaxed); }
    int modeValue() const { return mode.load(std::memory_order_relaxed); }
    /** A new session starts off (bypass); the control layer sets the microphone's mode. */
    void resetControls() { mode.store(Off, std::memory_order_relaxed); }

    // Audio thread.
    void snap(bool stereoSession) {
        stereo = stereoSession;
        target = wanted();
        mix = target;
        clear();
        countdown = 0;
    }
    /** One mono sample. [holdBoost]: no upward gain (the feedback suppressor is busy). */
    float process(float x, bool holdBoost = false) {
        if (--countdown <= 0) {
            countdown = ControlInterval;
            target = wanted();
            if (mix > 0.f || target > 0.f) control(holdBoost);
        }
        if (mix == 0.f && target == 0.f) return x;
        mix = approach(mix, target, 1.f / FadeFrames);
        meanSquare = undenormal(meanSquare + MeanCoefficient * (x * x - meanSquare));
        gain += gainStep;
        const float y = x * gain;
        if (mix == 0.f && target == 0.f) { clear(); return x; }
        return mix >= 1.f ? y : x + mix * (y - x);
    }
    /** Post-fader safety soft clip (PopFilter::softClip), crossfaded with the mode. Used when
     *  the pop & wind filter is off. */
    float limit(float x) const {
        if (mix == 0.f) return x;
        const float c = PopFilter::softClip(x);
        return mix >= 1.f ? c : x + mix * (c - x);
    }
    bool active() const { return mix > 0.f; }
    bool mono() const { return !stereo; }
    /** Smoothed gain in dB, RMS level and noise floor estimate (tests, diagnostics). */
    float gainDb() const { return gainDbValue; }
    float levelDb() const { return envelopeDb; }
    float noiseFloorDb() const { return floorDb; }

    /** Static curve: gain in dB for an RMS level, before the gate weighting. */
    static float curveDb(int curveMode, float levelDb) {
        const float ratio = curveMode == Medium ? MediumRatio : LightRatio;
        const float threshold = curveMode == Medium ? MediumThresholdDb : LightThresholdDb;
        return reduction(ratio, threshold, ReferenceDb) - reduction(ratio, threshold, levelDb);
    }
private:
    static float reduction(float ratio, float threshold, float level) {
        const float over = level - threshold, slope = 1.f - 1.f / ratio;
        if (2.f * over <= -KneeDb) return 0.f;
        if (2.f * over < KneeDb) { const float t = over + KneeDb / 2.f; return slope * t * t / (2.f * KneeDb); }
        return slope * over;
    }
    float wanted() const { return modeValue() != Off && !stereo ? 1.f : 0.f; }
    static float tickCoefficient(double ms) { return float(1.0 - std::exp(-double(ControlInterval) / (ms * 0.001 * Rate))); }
    inline static const float MeanCoefficient = float(1.0 - std::exp(-1.0 / (0.010 * Rate)));
    inline static const float AttackCoefficient = tickCoefficient(10.0), ReleaseCoefficient = tickCoefficient(300.0);
    inline static const float GainCoefficient = tickCoefficient(5.0), BoostCoefficient = tickCoefficient(100.0);
    inline static const float FloorFall = tickCoefficient(20.0);
    static constexpr float FloorRise = FloorRiseDbPerSecond * ControlInterval / Rate;
    void control(bool holdBoost) {
        const float level = 10.f * std::log10(meanSquare + 1e-12f);
        envelopeDb += (level > envelopeDb ? AttackCoefficient : ReleaseCoefficient) * (level - envelopeDb);
        // Room noise floor: follows the 10 ms level down at once (a breath, a gap between
        // phrases), rises by at most 1.5 dB/s (a held note does not become "noise" for seconds;
        // steady noise is never louder than its own floor). Starts at the level of the first
        // 20 ms (the detector needs that long to settle; no boost meanwhile).
        if (warmup < WarmupTicks) { floorDb = level; ++warmup; }
        else if (level < floorDb) floorDb += FloorFall * (level - floorDb);
        else floorDb = std::min(level, floorDb + FloorRise);
        const int m = modeValue() == Off ? lastMode : modeValue();
        lastMode = m;
        float wantedDb = curveDb(m, envelopeDb);
        const float absolute = std::clamp((envelopeDb - BoostFloorDb) / BoostRampDb, 0.f, 1.f);
        const float aboveNoise = std::clamp((envelopeDb - floorDb - NoiseMarginDb) / BoostRampDb, 0.f, 1.f);
        const float weight = holdBoost || warmup < WarmupTicks ? 0.f : std::min(absolute, aboveNoise);
        boostWeight += BoostCoefficient * (weight - boostWeight);
        if (wantedDb > 0.f) wantedDb *= boostWeight;
        gainDbValue += GainCoefficient * (wantedDb - gainDbValue);
        const float next = std::pow(10.f, gainDbValue / 20.f);
        gainStep = (next - gain) / float(ControlInterval);
    }
    void clear() {
        meanSquare = 0.f;
        envelopeDb = -100.f;
        gain = 1.f; gainStep = 0.f; gainDbValue = 0.f;
        floorDb = -100.f; warmup = 0; boostWeight = 0.f;
    }
    std::atomic<int> mode{Off};
    // Audio thread only.
    float meanSquare = 0.f, envelopeDb = -100.f, gain = 1.f, gainStep = 0.f, gainDbValue = 0.f;
    float floorDb = -100.f, boostWeight = 0.f;
    int warmup = 0;
    int lastMode = Light;
    float target = 0.f, mix = 0.f;
    bool stereo = false;
    int countdown = 0;
};
} // namespace kl
