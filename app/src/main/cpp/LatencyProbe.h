#pragma once
// Acoustic round-trip latency probe of the main devices (Android Engine.cpp, PC mixer.cpp),
// included through MixerDsp.h. Contract and rationale: docs/MIXER.md "Latency measurement".
#include "AudioCore.h"
#include <algorithm>
#include <complex>
#include <memory>
#include <vector>

namespace kl {
namespace probe {
constexpr double Pi = 3.14159265358979323846;
}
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
struct SweepMatch {
    int lag = -1;          // onset of the template in the analysed segment, -1 when nothing usable
    float ratio = 0;       // strongest correlation envelope / median envelope (the noise floor)
    float normalized = 0;  // strongest envelope / (|template| * |signal under it|), 0..1
};
/**
 * Matched filter for a known signal at lags 0..maxLag of a segment of maxLag + length samples.
 * The segment is correlated with the analytic (Hilbert) version of the template through FFTs,
 * so the output is the correlation envelope: polarity independent, without carrier ripple.
 *  - ratio: peak / median of the envelope over all lags. The median is the noise floor of the
 *    correlation, so the ratio is the matched filter's output SNR whatever the input level.
 *    Noise alone stays below ~5; a sweep through a closed noise gate (zeros around it) is huge.
 *  - normalized: the usual normalized cross-correlation at the peak (1 for an exact copy),
 *    used to reject a gate that opened on unrelated sound (where the floor is also ~0).
 *  - lag: the onset, i.e. the earliest local envelope peak within OnsetWindow before the
 *    strongest one that reaches half of it and is itself a detection (direct sound before
 *    stronger reflections, a sender echo effect or speaker distortion products).
 * Allocates in the constructor; not for audio threads.
 */
class SweepDetector {
public:
    static constexpr int OnsetWindow = 9600; // 200 ms
    SweepDetector(const float* tmpl, int length, int maxLagFrames, float minRatio)
        : m(length), maxLag(maxLagFrames), detectRatio(minRatio) {
        n = 1;
        while (n < maxLag + m) n <<= 1;
        twiddles.resize(size_t(n / 2)); spectrum.assign(size_t(n), {}); work.assign(size_t(n), {});
        energy.assign(size_t(maxLag + m + 1), 0.0); envelope.assign(size_t(maxLag + 1), 0.f); sorted = envelope;
        for (int k = 0; k < n / 2; ++k) twiddles[size_t(k)] = std::polar(1.0, -2 * probe::Pi * k / n);
        double norm = 0;
        for (int i = 0; i < m; ++i) { spectrum[size_t(i)] = tmpl[i]; norm += double(tmpl[i]) * tmpl[i]; }
        templateNorm = std::sqrt(norm);
        fft(spectrum, twiddles, false);
        // Analytic template: positive frequencies doubled, negative ones removed. Stored
        // conjugated, ready to multiply.
        for (int k = 0; k < n; ++k) {
            const double scale = (k == 0 || k == n / 2) ? 1.0 : (k < n / 2 ? 2.0 : 0.0);
            spectrum[size_t(k)] = std::conj(spectrum[size_t(k)] * scale);
        }
    }
    /** Samples [find] reads. */
    int segment() const { return maxLag + m; }
    SweepMatch find(const float* x) {
        const int length = segment();
        energy[0] = 0;
        for (int i = 0; i < n; ++i) work[size_t(i)] = i < length ? x[i] : 0.f;
        for (int i = 0; i < length; ++i) energy[size_t(i + 1)] = energy[size_t(i)] + double(x[i]) * x[i];
        fft(work, twiddles, false);
        for (int k = 0; k < n; ++k) work[size_t(k)] *= spectrum[size_t(k)];
        fft(work, twiddles, true);
        int best = 0;
        for (int k = 0; k <= maxLag; ++k) {
            envelope[size_t(k)] = float(std::abs(work[size_t(k)]) / n);
            if (envelope[size_t(k)] > envelope[size_t(best)]) best = k;
        }
        const float peak = envelope[size_t(best)];
        if (!(peak > 1e-9f)) return {};
        sorted = envelope;
        auto middle = sorted.begin() + sorted.size() / 2;
        std::nth_element(sorted.begin(), middle, sorted.end());
        // A floor of exactly 0 (a gate closed around the signal) still gives a finite ratio.
        const float floor = std::max(*middle, peak * 1e-4f);
        int onset = best;
        for (int k = std::max(0, best - OnsetWindow); k < best; ++k) {
            const float v = envelope[size_t(k)];
            if (v >= 0.5f * peak && v >= detectRatio * floor && (k == 0 || v >= envelope[size_t(k - 1)]) && v >= envelope[size_t(k + 1)]) {
                onset = k;
                break;
            }
        }
        const double window = energy[size_t(best + m)] - energy[size_t(best)];
        const double normalized = window > 1e-15 ? peak / (templateNorm * std::sqrt(window)) : 0.0;
        return {onset, peak / floor, float(std::min(1.0, normalized))};
    }
private:
    int m, maxLag, n = 1;
    float detectRatio;
    double templateNorm = 1;
    std::vector<std::complex<double>> twiddles, spectrum, work;
    std::vector<double> energy;
    std::vector<float> envelope, sorted;
};

/**
 * Round-trip latency of one channel, measured acoustically on the main device (0.7.5).
 *
 * 1. Prepare (PrepareFrames, 5 s): the measured channel is ducked out of the mix (5 ms ramp)
 *    and nothing plays, so the user can bring the sending phone to the speaker without a
 *    feedback howl. The control layer tells the sender to bypass its own processing
 *    (KL1 MEASURE, docs/PROTOCOL.md) meanwhile.
 * 2. Measure: Repeats logarithmic sweeps (SweepFrames = 100 ms, 500 Hz..4 kHz, 5 ms raised-
 *    cosine fades, peak Level = 0.5, -6 dBFS) are added to the master output, one per Period
 *    (1.2 s). The measured channel's decoded, pre-mute/pre-fader/pre-DSP playout samples are
 *    captured on the same frame clock for CaptureFrames (9.5 s).
 * 3. Analyse (another thread): per repeat a matched filter over lags 0..MaxLagFrames (1 s;
 *    the next sweep starts later than the window ends, so there is no ambiguity) finds the
 *    onset. Detections (ratio >= MinRatio, normalized >= MinNormalized) are clustered within
 *    ClusterFrames; the largest cluster must have >= MinDetections members and more than half
 *    of all detections. Result = its median lag, so early repeats missed because the phone
 *    was not yet near the speaker, a sender gate that swallows a sweep, or one wrong pick are
 *    harmless.
 *
 *   latency = frame where the sweep is found in the channel - frame where it was rendered
 *           = output buffer + DAC/speaker (incl. Bluetooth) + air + sender mic capture/DSP/
 *             packetizing + network + host queue + this channel's playout buffer.
 *
 * Failures: FailedSilent (the channel carried digital silence: sender muted or no audio),
 * FailedNoisy (loud background, or detections that disagree), FailedQuiet (sweeps not heard
 * over a quiet background: speaker too soft or phone too far), FailedChannelGone, FailedTimeout
 * (no audio callbacks for StallTimeoutMs). cancel() returns to Idle at any point.
 *
 * Threads: control (start/cancel/result), one audio callback (block/duck/tick), one analyzer
 * (analyze; FFTs, allocates the detector once). Lock free; the audio side only touches
 * preallocated memory (the capture buffer is allocated by the first start()).
 */
class LatencyProbe {
public:
    static constexpr int SweepFrames = 4800, FadeFrames = 240, Period = 57600, Repeats = 8;
    static constexpr int MaxLagFrames = 48000;
    static constexpr int SegmentFrames = MaxLagFrames + SweepFrames;
    static constexpr int CaptureFrames = (Repeats - 1) * Period + SegmentFrames;
    static constexpr int PrepareFrames = 5 * Rate;
    static constexpr int TotalFrames = PrepareFrames + CaptureFrames;
    static constexpr int MinDetections = 3, ClusterFrames = 288; // 6 ms
    static constexpr float Level = 0.5f, MinRatio = 10.f, MinNormalized = 0.05f;
    static constexpr float SweepLowHz = 500.f, SweepHighHz = 4000.f;
    /** Below this peak the channel is digital silence (PCM16 dither is ~3e-5). */
    static constexpr float SilentPeak = 1e-4f;
    /** 25th percentile of 25 ms block RMS above this (-40 dBFS) = a loud background. */
    static constexpr float NoisyRms = 0.01f;
    static constexpr int64_t RequestTimeoutMs = 2000, StallTimeoutMs = 2000;
    enum Phase : int {
        Idle = 0, Requested = 1, Preparing = 2, Measuring = 3, Analyzing = 4, Done = 5,
        FailedQuiet = 6, FailedNoisy = 7, FailedSilent = 8, FailedChannelGone = 9, FailedTimeout = 10,
        Starting = 11, // start() is preparing the request (internal)
    };
    struct Result {
        int phase = Idle; int slot = -1; float ms = 0.f; float confidence = 0.f; int detections = 0;
        int prepareLeftMs = 0; // Preparing: time until the first sweep
        float progress = 0.f;  // Measuring: share of the capture done, 0..1 (1 while analysing)
    };
    LatencyProbe() : signal(size_t(SweepFrames)) {
        // Exponential (log) sweep: equal time per octave, so most energy sits low where small
        // speakers and phone mics are good, and a gate or AGC that clips its start keeps most.
        const double duration = double(SweepFrames) / Rate, rate = std::log(double(SweepHighHz) / SweepLowHz);
        for (int i = 0; i < SweepFrames; ++i) {
            const double t = double(i) / Rate;
            const double phaseValue = 2 * probe::Pi * SweepLowHz * duration / rate * (std::exp(t / duration * rate) - 1);
            const int edge = std::min(i, SweepFrames - 1 - i);
            const double window = edge < FadeFrames ? 0.5 - 0.5 * std::cos(probe::Pi * edge / FadeFrames) : 1.0;
            signal[size_t(i)] = float(Level * window * std::sin(phaseValue));
        }
    }
    static bool terminal(int phase) { return phase == Idle || phase == Done || failed(phase); }
    static bool failed(int phase) { return phase >= FailedQuiet && phase <= FailedTimeout; }
    /** Preparing, measuring or analysing (what a UI shows as "busy"). */
    static bool running(int phase) { return !terminal(phase); }

    /** Control thread: measure slot [slotIndex] (0-based). False while a measurement runs. */
    bool start(int slotIndex) {
        int current = phase.load();
        if (!terminal(current) || !phase.compare_exchange_strong(current, Starting)) return false;
        if (analyzing.load()) { phase.store(current); return false; } // analyzer still reads the previous run
        if (capture.empty()) capture.assign(size_t(CaptureFrames), 0.f); // first use only, never on the audio thread
        slot.store(slotIndex, std::memory_order_relaxed);
        requests.fetch_add(1, std::memory_order_relaxed);
        phase.store(Requested, std::memory_order_release);
        return true;
    }
    /** Control thread: stops a running measurement (back to Idle, the channel fades back in).
     *  False when none runs. */
    bool cancel() {
        int current = phase.load();
        while (running(current) && current != Starting) {
            if (phase.compare_exchange_weak(current, Idle, std::memory_order_acq_rel)) return true;
        }
        return false;
    }
    Result result() const {
        Result r;
        r.phase = phase.load(std::memory_order_acquire);
        if (r.phase == Starting) r.phase = Requested;
        r.slot = slot.load(std::memory_order_relaxed);
        r.ms = ms.load(std::memory_order_relaxed);
        r.confidence = confidence.load(std::memory_order_relaxed);
        r.detections = detections.load(std::memory_order_relaxed);
        const int frames = published.load(std::memory_order_relaxed);
        if (r.phase == Requested) r.prepareLeftMs = PrepareFrames / 48;
        else if (r.phase == Preparing) r.prepareLeftMs = std::max(0, PrepareFrames - frames) / 48;
        else if (r.phase == Measuring) r.progress = std::clamp(float(frames - PrepareFrames) / CaptureFrames, 0.f, 1.f);
        else if (r.phase == Analyzing) r.progress = 1.f;
        return r;
    }
    /** Analyzer thread (one only), called often (every few ms): analyses at most one finished
     *  repeat per call (two FFTs of 65536 points) and applies the timeouts. */
    void analyze(int64_t nowMs) {
        analyzing.store(true);
        const int p = phase.load(std::memory_order_acquire);
        if (p == Requested) {
            const uint32_t request = requests.load(std::memory_order_relaxed);
            if (request != seenRequest) { seenRequest = request; since = nowMs; }
            else if (nowMs - since > RequestTimeoutMs) {
                int expected = Requested;
                phase.compare_exchange_strong(expected, FailedTimeout);
            }
        } else if (p == Preparing || p == Measuring || p == Analyzing) {
            const uint32_t run = runs.load(std::memory_order_relaxed);
            if (run != seenRun) { seenRun = run; analyzed = 0; lastFrames = -1; since = nowMs; }
            const int frames = published.load(std::memory_order_acquire);
            if (frames != lastFrames) { lastFrames = frames; since = nowMs; }
            else if (p != Analyzing && nowMs - since > StallTimeoutMs) {
                int expected = p;
                phase.compare_exchange_strong(expected, FailedTimeout);
            }
            const int captured = frames - PrepareFrames;
            if (analyzed < Repeats && captured >= analyzed * Period + SegmentFrames) {
                if (!detector) detector = std::make_unique<SweepDetector>(signal.data(), SweepFrames, MaxLagFrames, MinRatio);
                matches[size_t(analyzed)] = detector->find(capture.data() + size_t(analyzed) * Period);
                ++analyzed;
            }
            if (p == Analyzing && analyzed == Repeats) finish();
        }
        analyzing.store(false);
    }

    // Audio thread.
    /** Once per callback before the frame loop. [sessionOf](slot) returns the session id the
     *  callback is playing in that slot (0 when empty). True while this block runs the probe
     *  (preparing or measuring): call tick() once per frame then. */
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
                published.store(0, std::memory_order_relaxed);
                runs.fetch_add(1, std::memory_order_relaxed);
                active = phase.compare_exchange_strong(p, Preparing, std::memory_order_acq_rel);
            }
        } else if (p == Preparing || p == Measuring) {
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
        constexpr float step = 1.f / MuteRamp::RampFrames;
        duckGain = duckGain < duckTarget ? std::min(duckTarget, duckGain + step) : std::max(duckTarget, duckGain - step);
        if (duckGain >= 1.f) duckingSlot = -1;
        return duckGain;
    }
    /** Slot being measured this block (valid while block() returned true). */
    int measuredSlot() const { return runSlot; }
    /** Once per frame while block() returned true: stores the measured channel's decoded
     *  pre-fader sample and returns the test signal to add to the master output. */
    float tick(float captured) {
        if (!active) return 0.f;
        const int f = frame++;
        if (f < PrepareFrames) {
            published.store(frame, std::memory_order_relaxed);
            if (frame == PrepareFrames) {
                int expected = Preparing;
                if (!phase.compare_exchange_strong(expected, Measuring, std::memory_order_acq_rel)) active = false;
            }
            return 0.f;
        }
        const int c = f - PrepareFrames;
        capture[size_t(c)] = captured;
        const int position = c % Period;
        const float out = c / Period < Repeats && position < SweepFrames ? signal[size_t(position)] : 0.f;
        published.store(frame, std::memory_order_release);
        if (frame == TotalFrames) {
            int expected = Measuring;
            phase.compare_exchange_strong(expected, Analyzing, std::memory_order_acq_rel);
            active = false;
        }
        return out;
    }
    const std::vector<float>& sweep() const { return signal; }
private:
    void finish() {
        std::array<SweepMatch, Repeats> found{};
        int count = 0;
        for (const auto& m : matches)
            if (m.lag >= 0 && m.ratio >= MinRatio && m.normalized >= MinNormalized) found[size_t(count++)] = m;
        int phaseOut = FailedQuiet, agreeing = 0;
        float msOut = 0.f, confidenceOut = 0.f;
        // Largest group of detections within ClusterFrames of one of them (ties: stronger).
        int bestCenter = -1, bestSize = 0;
        float bestStrength = 0.f;
        for (int i = 0; i < count; ++i) {
            int size = 0;
            float strength = 0.f;
            for (int j = 0; j < count; ++j)
                if (std::abs(found[size_t(j)].lag - found[size_t(i)].lag) <= ClusterFrames) { ++size; strength += found[size_t(j)].ratio; }
            if (size > bestSize || (size == bestSize && strength > bestStrength)) { bestCenter = i; bestSize = size; bestStrength = strength; }
        }
        if (bestCenter >= 0 && bestSize >= MinDetections && 2 * bestSize > count) {
            std::array<int, Repeats> lags{};
            std::array<float, Repeats> ratios{};
            for (int j = 0; j < count; ++j) {
                if (std::abs(found[size_t(j)].lag - found[size_t(bestCenter)].lag) > ClusterFrames) continue;
                lags[size_t(agreeing)] = found[size_t(j)].lag; ratios[size_t(agreeing)] = found[size_t(j)].ratio; ++agreeing;
            }
            insertionSort(lags, agreeing);
            insertionSort(ratios, agreeing);
            const float lag = agreeing % 2 ? float(lags[size_t(agreeing / 2)])
                                           : 0.5f * float(lags[size_t(agreeing / 2 - 1)] + lags[size_t(agreeing / 2)]);
            msOut = lag / 48.f;
            // Share of repeats that agree, scaled down when the median detection is only just
            // above the threshold (0.5 at the threshold, 1 from 12 dB above it).
            const float margin = 20.f * std::log10(ratios[size_t(agreeing / 2)] / MinRatio);
            confidenceOut = float(agreeing) / Repeats * std::clamp(0.5f + margin / 24.f, 0.5f, 1.f);
            phaseOut = Done;
        } else {
            phaseOut = classifyFailure(count);
        }
        ms.store(msOut, std::memory_order_relaxed);
        confidence.store(confidenceOut, std::memory_order_relaxed);
        detections.store(phaseOut == Done ? agreeing : count, std::memory_order_relaxed);
        int expected = Analyzing;
        phase.compare_exchange_strong(expected, phaseOut, std::memory_order_acq_rel);
    }
    /** Sorts the first [count] values (std::sort on these tiny arrays trips GCC's
     *  -Warray-bounds at -O2). */
    template<class T> static void insertionSort(std::array<T, Repeats>& values, int count) {
        for (int i = 1; i < count; ++i)
            for (int j = i; j > 0 && values[size_t(j)] < values[size_t(j - 1)]; --j) std::swap(values[size_t(j)], values[size_t(j - 1)]);
    }
    /** Why nothing consistent was found, from the captured channel itself. */
    int classifyFailure(int count) const {
        constexpr int BlockFrames = 1200;
        std::vector<float> blocks;
        blocks.reserve(size_t(CaptureFrames / BlockFrames));
        float peak = 0.f;
        for (int start = 0; start + BlockFrames <= CaptureFrames; start += BlockFrames) {
            double sum = 0;
            for (int i = start; i < start + BlockFrames; ++i) {
                const float v = capture[size_t(i)];
                sum += double(v) * v;
                peak = std::max(peak, std::abs(v));
            }
            blocks.push_back(float(std::sqrt(sum / BlockFrames)));
        }
        if (peak < SilentPeak) return FailedSilent;
        if (count >= MinDetections) return FailedNoisy; // heard, but the detections disagree
        auto quarter = blocks.begin() + blocks.size() / 4;
        std::nth_element(blocks.begin(), quarter, blocks.end());
        return *quarter >= NoisyRms ? FailedNoisy : FailedQuiet;
    }
    std::vector<float> signal;
    std::vector<float> capture; // CaptureFrames (1.8 MB), allocated by the first start()
    std::atomic<int> phase{Idle}, slot{-1}, detections{0}, published{0};
    std::atomic<uint32_t> runs{0}, requests{0};
    std::atomic<float> ms{0.f}, confidence{0.f};
    std::atomic<bool> analyzing{false};
    // Audio thread only.
    int frame = 0, runSlot = -1, duckingSlot = -1;
    uint32_t runSession = 0;
    float duckGain = 1.f, duckTarget = 1.f;
    bool active = false;
    // Analyzer thread only.
    std::unique_ptr<SweepDetector> detector;
    std::array<SweepMatch, Repeats> matches{};
    uint32_t seenRun = ~0u, seenRequest = ~0u;
    int analyzed = 0, lastFrames = -1;
    int64_t since = 0;
};
} // namespace kl
