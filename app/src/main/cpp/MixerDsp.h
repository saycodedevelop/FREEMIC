#pragma once
// Main-device mixer DSP shared by Android (Engine.cpp) and Windows (desktop/native/mixer.cpp):
// per-channel vocal removal + bass/treble EQ + reverb send (ChannelStrip), one shared stereo
// reverb on the master bus (Reverb) and the round-trip latency probe (LatencyProbe).
// Contract: docs/MIXER.md. Audio-thread methods never lock, allocate or call the OS.
#include "AudioCore.h"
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

/** In-place radix-2 FFT (analysis threads only: no real-time constraints). */
inline void fft(std::vector<std::complex<double>>& a, const std::vector<std::complex<double>>& twiddles, bool inverse) {
    const size_t n = a.size();
    for (size_t i = 1, j = 0; i < n; ++i) {
        size_t bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) std::swap(a[i], a[j]);
    }
    for (size_t len = 2; len <= n; len <<= 1) {
        const size_t stride = n / len, half = len / 2;
        for (size_t i = 0; i < n; i += len) {
            for (size_t k = 0; k < half; ++k) {
                const auto w = inverse ? std::conj(twiddles[k * stride]) : twiddles[k * stride];
                const auto u = a[i + k], v = a[i + k + half] * w;
                a[i + k] = u + v; a[i + k + half] = u - v;
            }
        }
    }
}
struct ChirpMatch {
    int lag = -1;          // template start in the analysed segment, -1 when nothing usable
    float confidence = 0;  // normalized envelope correlation 0..1
};
/**
 * Normalized matched filter for a known short signal in a segment of `size` samples (power of
 * two). The segment is correlated with the analytic (Hilbert) version of the template through
 * FFTs, so the result is the correlation envelope: polarity-independent and without carrier
 * ripple. Confidence = envelope / (|template| * |segment window|), 1 for an exact (scaled)
 * copy, ~0.2 at most for white noise over a 10 ms window. The onset is the earliest envelope
 * peak within 2.5 ms before the strongest one that reaches 70 % of it (direct sound before a
 * stronger reflection). Allocates in the constructor; not for audio threads.
 */
class ChirpDetector {
public:
    ChirpDetector(const float* tmpl, int length, int size) : m(length), n(size), twiddles(size / 2),
        spectrum(size), work(size), energy(size + 1), envelope(size) {
        for (int k = 0; k < n / 2; ++k) twiddles[k] = std::polar(1.0, -2 * biquad::Pi * k / n);
        double norm = 0;
        for (int i = 0; i < m; ++i) { spectrum[i] = tmpl[i]; norm += double(tmpl[i]) * tmpl[i]; }
        templateNorm = std::sqrt(norm);
        fft(spectrum, twiddles, false);
        // Analytic template: positive frequencies doubled, negative ones removed. Stored
        // conjugated, ready to multiply.
        for (int k = 0; k < n; ++k) {
            const double scale = (k == 0 || k == n / 2) ? 1.0 : (k < n / 2 ? 2.0 : 0.0);
            spectrum[k] = std::conj(spectrum[k] * scale);
        }
    }
    ChirpMatch find(const float* x) {
        energy[0] = 0;
        for (int i = 0; i < n; ++i) { work[i] = x[i]; energy[i + 1] = energy[i] + double(x[i]) * x[i]; }
        fft(work, twiddles, false);
        for (int k = 0; k < n; ++k) work[k] *= spectrum[k];
        fft(work, twiddles, true);
        int best = -1;
        float bestValue = 0;
        const int last = n - m;
        for (int k = 0; k <= last; ++k) {
            const double window = energy[k + m] - energy[k];
            const double value = window > 1e-12 ? std::abs(work[k]) / n / (templateNorm * std::sqrt(window)) : 0.0;
            envelope[k] = float(std::min(1.0, value));
            if (envelope[k] > bestValue) { bestValue = envelope[k]; best = k; }
        }
        if (best < 0) return {};
        int onset = best;
        for (int k = std::max(1, best - 120); k < best; ++k) {
            if (envelope[k] >= 0.7f * bestValue && envelope[k] >= envelope[k - 1] && envelope[k] >= envelope[k + 1]) {
                onset = k;
                break;
            }
        }
        return {onset, envelope[onset]};
    }
private:
    int m, n;
    double templateNorm = 1;
    std::vector<std::complex<double>> twiddles, spectrum, work;
    std::vector<double> energy;
    std::vector<float> envelope;
};

/**
 * Round-trip latency of one channel, measured acoustically on the main device:
 * a 10 ms Hann-windowed 1-5 kHz linear chirp (peak 0.35, about -9 dBFS) is added to the master
 * output once per Period (32768 frames, 683 ms), Repeats times. The measured channel's decoded,
 * pre-fader playout samples are captured on the same frame clock, so
 *   latency = frame where the chirp is found in the channel - frame where it was rendered,
 * i.e. output buffer + DAC/speaker + air + sender mic capture/DSP/packetizing + network +
 * host queue + playout buffer. (= what a singer hears of themselves, plus ~2.9 ms per metre
 * between speaker and phone.) Detectable range 0..672 ms. The measured channel is ducked out of
 * the mix while measuring (no feedback loop of the chirp). Result: median of the detections
 * (confidence >= MinConfidence) that agree within 5 ms with it (the playout buffer adapts by a
 * few ms during the 3.4 s); at least MinDetections of them, otherwise FailedNotDetected.
 *
 * Threads: control (start/result), one audio callback (block/duck/tick), one analyzer
 * (analyze, never the audio thread: it runs FFTs and allocates once). Lock free; the audio
 * side only touches preallocated memory.
 */
class LatencyProbe {
public:
    static constexpr int ChirpFrames = 480, Period = 32768, Repeats = 5, MinDetections = 3;
    static constexpr int TotalFrames = Period * Repeats;
    static constexpr int ConsistentFrames = 240;
    static constexpr float Level = 0.35f, MinConfidence = 0.3f;
    static constexpr int64_t RequestTimeoutMs = 2000;
    static constexpr int64_t MeasureTimeoutMs = TotalFrames / 48 + 3000;
    enum Phase : int {
        Idle = 0, Requested = 1, Measuring = 2, Analyzing = 3, Done = 4,
        FailedNotDetected = 5, FailedChannelGone = 6, FailedTimeout = 7,
        Starting = 8, // start() is preparing the request (internal)
    };
    struct Result { int phase = Idle; int slot = -1; float ms = 0.f; float confidence = 0.f; int detections = 0; };
    LatencyProbe() {
        for (int i = 0; i < ChirpFrames; ++i) {
            const double t = double(i) / Rate, duration = double(ChirpFrames) / Rate;
            const double f0 = 1000, f1 = 5000;
            const double phaseValue = 2 * biquad::Pi * (f0 * t + (f1 - f0) * t * t / (2 * duration));
            const double window = 0.5 - 0.5 * std::cos(2 * biquad::Pi * i / (ChirpFrames - 1));
            signal[i] = float(Level * window * std::sin(phaseValue));
        }
    }
    static bool terminal(int phase) { return phase == Idle || phase == Done || failed(phase); }
    static bool failed(int phase) { return phase >= FailedNotDetected && phase <= FailedTimeout; }

    /** Control thread: measure slot [slotIndex] (0-based). False while a measurement runs. */
    bool start(int slotIndex) {
        int current = phase.load();
        if (!terminal(current) || !phase.compare_exchange_strong(current, Starting)) return false;
        if (analyzing.load()) { phase.store(current); return false; } // analyzer still reads the previous run
        if (capture.empty()) capture.assign(TotalFrames, 0.f); // first use only, never on the audio thread
        slot.store(slotIndex, std::memory_order_relaxed);
        requests.fetch_add(1, std::memory_order_relaxed);
        phase.store(Requested, std::memory_order_release);
        return true;
    }
    Result result() const {
        Result r;
        r.phase = phase.load(std::memory_order_acquire);
        if (r.phase == Starting) r.phase = Requested;
        r.slot = slot.load(std::memory_order_relaxed);
        r.ms = ms.load(std::memory_order_relaxed);
        r.confidence = confidence.load(std::memory_order_relaxed);
        r.detections = detections.load(std::memory_order_relaxed);
        return r;
    }
    /** Analyzer thread (one only), called often (every few ms): analyses at most one finished
     *  repeat per call (two FFTs of 32768 points) and applies the timeouts. */
    void analyze(int64_t nowMs) {
        analyzing.store(true);
        const int p = phase.load();
        if (p == Requested) {
            const uint32_t request = requests.load(std::memory_order_relaxed);
            if (request != seenRequest) { seenRequest = request; since = nowMs; }
            else if (nowMs - since > RequestTimeoutMs) {
                int expected = Requested;
                phase.compare_exchange_strong(expected, FailedTimeout);
            }
        } else if (p == Measuring || p == Analyzing) {
            const uint32_t run = runs.load(std::memory_order_relaxed);
            if (run != seenRun) { seenRun = run; analyzed = 0; since = nowMs; }
            if (analyzed < segmentsDone.load(std::memory_order_acquire)) {
                if (!detector) detector = std::make_unique<ChirpDetector>(signal.data(), ChirpFrames, Period);
                matches[analyzed] = detector->find(capture.data() + size_t(analyzed) * Period);
                ++analyzed;
            }
            if (p == Analyzing && analyzed == Repeats) finish();
            else if (p == Measuring && nowMs - since > MeasureTimeoutMs) {
                int expected = Measuring;
                phase.compare_exchange_strong(expected, FailedTimeout);
            }
        }
        analyzing.store(false);
    }

    // Audio thread.
    /** Once per callback before the frame loop. [sessionOf](slot) returns the session id the
     *  callback is playing in that slot (0 when empty). True while this block measures. */
    template<class SessionOf> bool block(SessionOf sessionOf) {
        int p = phase.load(std::memory_order_acquire);
        active = false;
        if (p == Requested) {
            const int s = slot.load(std::memory_order_relaxed);
            const uint32_t session = s >= 0 ? sessionOf(s) : 0;
            if (!session) {
                phase.compare_exchange_strong(p, FailedChannelGone);
            } else {
                runSlot = s; runSession = session; frame = 0;
                segmentsDone.store(0, std::memory_order_relaxed);
                runs.fetch_add(1, std::memory_order_relaxed);
                active = phase.compare_exchange_strong(p, Measuring, std::memory_order_acq_rel);
            }
        } else if (p == Measuring) {
            if (sessionOf(runSlot) != runSession) phase.compare_exchange_strong(p, FailedChannelGone);
            else active = true;
        }
        if (active) duckingSlot = runSlot;
        duckTarget = active ? 0.f : 1.f;
        return active;
    }
    /** Slot ducked out of the mix this block (-1: none); multiply its gain by duck(). */
    int duckSlot() const { return duckingSlot; }
    /** Once per frame when duckSlot() >= 0: 5 ms ramps out of and back into the mix. */
    float duck() {
        duckGain = approach(duckGain, duckTarget, 1.f / MuteRamp::RampFrames);
        if (duckGain >= 1.f) duckingSlot = -1;
        return duckGain;
    }
    /** Slot being measured this block (valid while block() returned true). */
    int measuredSlot() const { return runSlot; }
    /** Once per frame while measuring: stores the measured channel's pre-fader sample and
     *  returns the test signal to add to the master output for this frame. */
    float tick(float captured) {
        if (!active || frame >= TotalFrames) return 0.f;
        capture[size_t(frame)] = captured;
        const int position = frame % Period;
        const float out = position < ChirpFrames ? signal[position] : 0.f;
        if (++frame % Period == 0) {
            segmentsDone.store(frame / Period, std::memory_order_release);
            if (frame == TotalFrames) {
                int expected = Measuring;
                phase.compare_exchange_strong(expected, Analyzing, std::memory_order_acq_rel);
                active = false;
            }
        }
        return out;
    }
    const std::array<float, ChirpFrames>& chirp() const { return signal; }
private:
    void finish() {
        std::array<ChirpMatch, Repeats> found{};
        int count = 0;
        for (const auto& m : matches) if (m.lag >= 0 && m.confidence >= MinConfidence) found[count++] = m;
        int phaseOut = FailedNotDetected, agreeing = 0;
        float msOut = 0.f, confidenceOut = 0.f;
        if (count >= MinDetections) {
            std::sort(found.begin(), found.begin() + count, [](auto a, auto b) { return a.lag < b.lag; });
            const int median = found[count / 2].lag;
            std::array<ChirpMatch, Repeats> close{};
            for (int i = 0; i < count; ++i) if (std::abs(found[i].lag - median) <= ConsistentFrames) close[agreeing++] = found[i];
            if (agreeing >= MinDetections) {
                // `close` is sorted by lag; the median of the agreeing ones (upper middle).
                msOut = close[agreeing / 2].lag / 48.f;
                std::array<float, Repeats> confidences{};
                for (int i = 0; i < agreeing; ++i) confidences[i] = close[i].confidence;
                std::sort(confidences.begin(), confidences.begin() + agreeing);
                confidenceOut = confidences[agreeing / 2];
                phaseOut = Done;
            }
        }
        ms.store(msOut, std::memory_order_relaxed);
        confidence.store(confidenceOut, std::memory_order_relaxed);
        detections.store(phaseOut == Done ? agreeing : count, std::memory_order_relaxed);
        int expected = Analyzing;
        phase.compare_exchange_strong(expected, phaseOut, std::memory_order_acq_rel);
    }
    std::array<float, ChirpFrames> signal{};
    std::vector<float> capture; // TotalFrames (640 KB), allocated by the first start()
    std::atomic<int> phase{Idle}, slot{-1}, segmentsDone{0}, detections{0};
    std::atomic<uint32_t> runs{0}, requests{0};
    std::atomic<float> ms{0.f}, confidence{0.f};
    std::atomic<bool> analyzing{false};
    // Audio thread only.
    int frame = 0, runSlot = -1, duckingSlot = -1;
    uint32_t runSession = 0;
    float duckGain = 1.f, duckTarget = 1.f;
    bool active = false;
    // Analyzer thread only.
    std::unique_ptr<ChirpDetector> detector;
    std::array<ChirpMatch, Repeats> matches{};
    uint32_t seenRun = ~0u, seenRequest = ~0u;
    int analyzed = 0;
    int64_t since = 0;
};
} // namespace kl
