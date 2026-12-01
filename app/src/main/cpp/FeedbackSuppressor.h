#pragma once
// Automatic feedback (howl) suppression for microphone channels on the main device
// (docs/MIXER.md "Feedback suppression"), shared by Android (Engine.cpp) and Windows
// (desktop/native/mixer.cpp). No lookahead and no added latency: the audio thread only runs up
// to 8 narrow bell cuts (TPT state-variable filters) and copies its input into a lock-free
// ring; the FFT analysis runs on another thread (FeedbackWorker).
#include "MixerDsp.h"
#include <chrono>
#include <cstring>
#include <functional>
#include <thread>

namespace kl {

/**
 * Mono (a microphone channel arrives as l == r).
 *
 * Audio thread ([process]): the channel's signal (after the pop & wind filter) goes through up
 * to [MaxNotches] bell cuts in series, y = x + (G - 1) * BP(x), where BP is the unity-peak
 * band-pass of a trapezoidal state-variable filter (Q 30: 33 Hz wide at 1 kHz) and G the
 * notch's linear gain (down to -18 dB). G moves per sample (5 ms one-pole when deepening,
 * 20 ms when releasing) and the filter state does not depend on it, so engaging, deepening or
 * releasing a notch never clicks; a notch that has to move further than its own bandwidth
 * fades out (5 ms) before it is retuned. States are flushed every 32 samples (no subnormals). The input (pre-notch: what the loop really does) is
 * copied into a 16384-sample ring.
 *
 * Analyzer ([analyze], one non-audio thread): every 25 ms (1200 samples) a 4096-point Hann
 * FFT (85 ms, 11.7 Hz bins; a 2048-point complex FFT of the packed real input) of the newest
 * input. Up to 12 local maxima between 100 Hz and 14 kHz above -60 dBFS whose level is at
 * least 15 dB over the median of their neighbourhood (+-max(24 bins, 1/6 of the frequency),
 * +-4 bins excluded) are interpolated (parabola on dB) and followed as tracks (a track
 * continues within max(15 Hz, 1.5 %) per frame). A track is a howl when, over its last 10
 * frames (250 ms; 8 frames = 200 ms while its prominence grows, 5 frames = 125 ms within half
 * a notch bandwidth of an existing notch):
 *  - its frequency is stable: the RMS residual of a straight line through the 3-frame moving
 *    average of its estimates is <= max(0.75 Hz, 0.08 %). A slow drift is a straight line;
 *    the average removes estimation jitter and two unresolved loop modes beating, but keeps
 *    most of a vibrato or a voice's pitch wander;
 *  - it is a near-pure tone: in at most half of those frames does it have a harmonic partner,
 *    i.e. a prominent peak (>= 10 dB over its neighbourhood, within 30 dB of it) at 2f, 3f,
 *    f/2 or f/3 (within max(5 Hz, 0.6 %)) or any other peak of the frame k = 2..16 times
 *    above or below it (a sung note has harmonics or is one). A loud peak (>= -15 dBFS) whose
 *    only partners are odd multiples >= 15 dB weaker is a howl with speaker distortion.
 *    The partner test is skipped when the peak grows (its prominence rises >= 4 dB over 200 ms,
 *    in both halves) by >= 4 dB more than its strongest partner: a howl sitting on a voice
 *    harmonic. A note's onset raises its harmonics (and the spectrum around them) together.
 * A howl places a notch at -9 dB (or moves the notch already within half its bandwidth 80 %
 * of the way to the new estimate) and deepens it by 3 dB every 75 ms while the peak is not
 * decaying faster than 15 dB/s, down to -18 dB. A notch not triggered for 5 s releases by
 * 1 dB/s (-18 dB -> free in 23 s). With all 8 in use, a new howl replaces the least recently
 * triggered one (it fades out in 5 ms, then moves).
 *
 * Enabling/disabling: disabled fades every notch out (5 ms time constant) and is then a
 * bit-exact bypass (ring not written, analyzer idle). A new session ([snap]) clears
 * everything; the generation counter keeps the analyzer from applying results of the
 * previous session.
 * Control threads write the flag; the audio callback alone owns the filters; one analyzer
 * thread owns the analysis state. No locks or allocation on the audio thread.
 * CPU (tests/feedback_test.cpp, x86 laptop core, -O2): ~5 ns per engaged notch per sample
 * (8 channels x 8 notches 1.7 % of a core, worst case); analysis ~70 us per channel per 25 ms
 * frame with sound (8 channels 2.3 %), ~6 us for a silent one. Memory ~110 KB per channel
 * (64 KB ring, FFT buffers allocated by the analyzer on first use).
 */
class FeedbackSuppressor {
public:
    static constexpr int MaxNotches = 8;
    static constexpr int FftSize = 4096, Hop = 1200, RingSize = 16384;
    static constexpr int ControlInterval = 32;
    static constexpr float NotchQ = 30.f;
    static constexpr float FirstDepthDb = 9.f, StepDb = 3.f, MaxDepthDb = 18.f;
    static constexpr double MinHz = 100.0, MaxHz = 14000.0;
    static constexpr float FloorDb = -60.f;        // peaks below this are ignored
    static constexpr float SilenceDb = -70.f;      // frames below this RMS skip the FFT
    static constexpr float ProminenceDb = 15.f;    // peak over its neighbourhood median
    static constexpr float HarmonicRangeDb = 30.f; // a partner within this counts as harmonic
    static constexpr float PartnerProminenceDb = 10.f;
    static constexpr int MaxPeaks = 12, MaxTracks = 16, History = 16;
    static constexpr int SteadyFrames = 10, GrowingFrames = 8, RetriggerFrames = 5;
    static constexpr double StableHz = 0.75, StableRatio = 0.0008; // smoothed residual limit
    static constexpr float GrowthDb = 4.f, DecayDbPerSecond = 15.f;
    static constexpr float LoudDb = -15.f, DistortionDb = 15.f; // distortion of a loud howl (see findPeaks)
    static constexpr int DeepenFrames = 3;
    static constexpr float RecenterWeight = 0.8f; // a retriggered notch moves most of the way to the howl
    static constexpr int HoldFrames = 200;              // 5 s
    static constexpr float ReleaseDbPerFrame = 0.025f;  // 1 dB/s
    static constexpr int HowlFlagFrames = 120;          // [howling] stays set 3 s after a trigger

    FeedbackSuppressor() {
        for (auto& n : notchHz) n.store(0.f, std::memory_order_relaxed);
        for (auto& n : notchGain) n.store(1.f, std::memory_order_relaxed);
        for (auto& v : ring) v.store(0.f, std::memory_order_relaxed);
    }

    // Control thread.
    void setEnabled(bool on) { enabled.store(on, std::memory_order_relaxed); }
    bool enabledValue() const { return enabled.load(std::memory_order_relaxed); }
    /** A new session starts disabled (bypass); the control layer turns it on for microphones. */
    void resetControls() { enabled.store(false, std::memory_order_relaxed); }
    /** Notches in use (engaged or releasing), for the "Stopping feedback" status. Any thread. */
    int activeNotches() const { return active.load(std::memory_order_relaxed); }
    /** A howl was caught within the last 3 s (auto level holds its boost meanwhile). */
    bool howling() const { return howl.load(std::memory_order_relaxed); }

    // Audio thread.
    /** A new session: cleared filters, no notches. Stereo sessions (music) are never processed. */
    void snap(bool stereoSession) {
        stereo = stereoSession;
        for (auto& n : live) n = Live{};
        running = false;
        countdown = 0;
        generation.store(generation.load(std::memory_order_relaxed) + 1, std::memory_order_release);
        mono.store(!stereoSession, std::memory_order_relaxed);
        howl.store(false, std::memory_order_relaxed);
    }
    /** One mono sample through the notches (bit-exact bypass while disabled and idle). */
    float process(float x) {
        if (--countdown <= 0) { countdown = ControlInterval; control(); }
        if (!running) return x;
        if (analyzing) {
            ring[writePos & (RingSize - 1)].store(x, std::memory_order_relaxed);
            write.store(++writePos, std::memory_order_release);
        }
        float y = x;
        for (auto& n : live) if (n.on) y = n.tick(y);
        return y;
    }
    /** True while the notches can change the signal (not a bit-exact bypass). */
    bool processing() const { return running; }
    /** Current linear gain of a notch (tests). */
    float notchGainNow(int i) const { return live[size_t(i)].on ? live[size_t(i)].gain : 1.f; }
    float notchHzNow(int i) const { return live[size_t(i)].on ? live[size_t(i)].hz : 0.f; }

    // Analyzer thread.
    /** Analyses every complete 25 ms hop written since the previous call (at most 8 per call;
     *  if it fell further behind it skips to the newest audio). Call every 5-25 ms. */
    void analyze() {
        const uint32_t gen = generation.load(std::memory_order_acquire);
        if (gen != seenGeneration) {
            seenGeneration = gen;
            clearAnalysis();
            readPos = write.load(std::memory_order_acquire);
            publish();
        }
        if (!enabledValue() || !mono.load(std::memory_order_relaxed)) {
            if (anyNotch() || active.load(std::memory_order_relaxed)) { clearAnalysis(); publish(); }
            readPos = write.load(std::memory_order_acquire);
            return;
        }
        prepare(); // first use: ~100 KB of FFT buffers, allocated here (never on the audio thread)
        const uint32_t w = write.load(std::memory_order_acquire);
        if (uint32_t(w - readPos) > uint32_t(RingSize - FftSize)) readPos = w - uint32_t(FftSize);
        for (int budget = 8; budget > 0 && int32_t(w - (readPos + Hop)) >= 0; --budget) {
            readPos += Hop;
            frame(readPos);
        }
    }
    /** Analyzer view (tests): notches in use with their centre and depth. */
    struct NotchInfo { bool used; float hz, depthDb; };
    NotchInfo notch(int i) const { const auto& n = notches[size_t(i)]; return {n.used, n.hz, n.depthDb}; }
    /** Frames analysed so far (25 ms each). */
    int framesAnalyzed() const { return frameCount; }

private:
    // ---- audio side ----
    struct Live {
        bool on = false, retune = false;
        float hz = 0.f, gain = 1.f, target = 1.f, rate = 0.f;
        float k = 1.f / NotchQ, a1 = 0.f, a2 = 0.f, a3 = 0.f, ic1 = 0.f, ic2 = 0.f;
        void tune(float frequency) {
            hz = frequency;
            const double g = std::tan(biquad::Pi * std::clamp(double(frequency), 20.0, 20000.0) / Rate);
            const double kk = 1.0 / NotchQ;
            const double b1 = 1.0 / (1.0 + g * (g + kk));
            a1 = float(b1); a2 = float(g * b1); a3 = float(g * g * b1);
        }
        float tick(float x) {
            const float v3 = x - ic2;
            const float v1 = a1 * ic1 + a2 * v3;
            const float v2 = ic2 + a2 * ic1 + a3 * v3;
            ic1 = 2.f * v1 - ic1; // flushed every ControlInterval in control() (Q 30 decays slowly)
            ic2 = 2.f * v2 - ic2;
            if (gain != target) {
                gain += rate * (target - gain);
                if (std::abs(target - gain) < 1e-4f) gain = target; // float steps stall below this (-80 dB)
            }
            return x + (gain - 1.f) * k * v1;
        }
    };
    static float coefficient(double ms) { return float(1.0 - std::exp(-1.0 / (ms * 0.001 * Rate))); }
    inline static const float Attack = coefficient(5.0), Release = coefficient(20.0), Fade = coefficient(5.0);
    void control() {
        const bool on = enabledValue() && !stereo;
        const bool valid = on && published.load(std::memory_order_acquire) == generation.load(std::memory_order_relaxed);
        bool any = false;
        for (int i = 0; i < MaxNotches; ++i) {
            auto& n = live[size_t(i)];
            n.ic1 = undenormal(n.ic1); n.ic2 = undenormal(n.ic2);
            const float hz = notchHz[size_t(i)].load(std::memory_order_relaxed);
            float target = valid && hz > 0.f ? std::clamp(notchGain[size_t(i)].load(std::memory_order_relaxed), 0.05f, 1.f) : 1.f;
            if (!n.on) {
                if (target >= 1.f) continue;
                n = Live{};
                n.tune(hz);
                n.on = true;
            } else if (hz > 0.f && hz != n.hz) {
                if (!n.retune && std::abs(hz - n.hz) <= n.hz / NotchQ) n.tune(hz); // glide: TPT state stays valid
                else { n.retune = true; target = 1.f; }
            }
            n.target = target;
            n.rate = n.retune || !on ? Fade : target < n.gain ? Attack : Release;
            if (n.gain >= 1.f && target >= 1.f) { n.on = false; n.retune = false; continue; } // retuned on the next pass
            any = true;
        }
        analyzing = on;
        running = on || any;
    }
    std::atomic<bool> enabled{false}, mono{true}, howl{false};
    std::atomic<int> active{0};
    std::atomic<uint32_t> generation{0}, published{0}, write{0};
    std::array<std::atomic<float>, MaxNotches> notchHz, notchGain;
    std::array<std::atomic<float>, RingSize> ring;
    // Audio thread only.
    std::array<Live, MaxNotches> live{};
    uint32_t writePos = 0;
    bool stereo = false, running = false, analyzing = false;
    int countdown = 0;

    // ---- analyzer side ----
    struct Track {
        bool used = false;
        int count = 0, missed = 0;
        bool matched = false;
        std::array<float, History> hz{}, level{}, prominence{};
        std::array<bool, History> harmonic{};
        std::array<float, History> partner{}; // strongest harmonic partner's level (dB)
        float lastHz() const { return hz[size_t((count - 1) % History)]; }
        void push(float f, float l, float p, bool h, float partnerLevel) {
            const size_t i = size_t(count % History);
            hz[i] = f; level[i] = l; prominence[i] = p; harmonic[i] = h; partner[i] = partnerLevel;
            ++count; missed = 0; matched = true;
        }
        /** Value [back] frames before the newest (0 = newest). */
        float hzAt(int back) const { return hz[size_t((count - 1 - back) % History)]; }
        float levelAt(int back) const { return level[size_t((count - 1 - back) % History)]; }
        float prominenceAt(int back) const { return prominence[size_t((count - 1 - back) % History)]; }
        bool harmonicAt(int back) const { return harmonic[size_t((count - 1 - back) % History)]; }
        float partnerAt(int back) const { return partner[size_t((count - 1 - back) % History)]; }
    };
    struct Notch { bool used = false; float hz = 0.f, depthDb = 0.f; int lastTrigger = 0, lastDeepen = 0; };
    struct Peak { int bin; float hz, level, prominence; };

    static float binHz() { return float(Rate) / FftSize; }
    static constexpr int Half = FftSize / 2; // the real FFT runs as a complex FFT of N/2 points
    void prepare() {
        if (!window.empty()) return;
        window.resize(FftSize); re.resize(Half); im.resize(Half); power.resize(Half + 1); scratch.resize(Half + 1);
        floorCache.resize(Half + 1); floorStamp.assign(Half + 1, -1);
        stageRe.resize(Half); stageIm.resize(Half); twiddles.resize(Half); reversed.resize(Half);
        for (int n = 0; n < FftSize; ++n) window[size_t(n)] = float(0.5 - 0.5 * std::cos(2 * biquad::Pi * n / FftSize));
        for (int n = 0; n < Half; ++n) twiddles[size_t(n)] = std::polar(1.f, float(-2 * biquad::Pi * n / FftSize));
        // Stage with butterflies [half] apart uses stageRe/Im[half + j], j < half (contiguous).
        for (int half = 1; half < Half; half <<= 1)
            for (int j = 0; j < half; ++j) {
                stageRe[size_t(half + j)] = float(std::cos(-biquad::Pi * j / half));
                stageIm[size_t(half + j)] = float(std::sin(-biquad::Pi * j / half));
            }
        int bits = 0;
        while ((1 << bits) < Half) ++bits;
        for (int n = 0; n < Half; ++n) {
            int r = 0;
            for (int b = 0; b < bits; ++b) if (n & (1 << b)) r |= 1 << (bits - 1 - b);
            reversed[size_t(n)] = r;
        }
    }
    /** In-place radix-2 FFT of [re]/[im] (Half points) on split arrays (vectorizes well). */
    void fft() {
        for (int n = 0; n < Half; ++n) {
            const int r = reversed[size_t(n)];
            if (n < r) { std::swap(re[size_t(n)], re[size_t(r)]); std::swap(im[size_t(n)], im[size_t(r)]); }
        }
        for (int half = 1; half < Half; half <<= 1) {
            const float* cr = &stageRe[size_t(half)];
            const float* ci = &stageIm[size_t(half)];
            for (int start = 0; start < Half; start += 2 * half) {
                float* ar = &re[size_t(start)];
                float* ai = &im[size_t(start)];
                float* br = &re[size_t(start + half)];
                float* bi = &im[size_t(start + half)];
                for (int j = 0; j < half; ++j) {
                    const float tr = br[j] * cr[j] - bi[j] * ci[j], ti = br[j] * ci[j] + bi[j] * cr[j];
                    br[j] = ar[j] - tr; bi[j] = ai[j] - ti;
                    ar[j] += tr; ai[j] += ti;
                }
            }
        }
    }
    /** 10*log10(x) within ~0.001 dB (exponent + a quartic for ln of the mantissa), x > 0. */
    static float fastDb(float x) {
        uint32_t bits;
        std::memcpy(&bits, &x, sizeof(bits));
        const float exponent = float(int((bits >> 23) & 255) - 127);
        bits = (bits & 0x007FFFFFu) | 0x3F800000u;
        float m;
        std::memcpy(&m, &bits, sizeof(m)); // 1 <= m < 2
        const float lnm = -1.7417939f + (2.8212026f + (-1.4699568f + (0.44717955f - 0.056570851f * m) * m) * m) * m;
        return 3.0103f * exponent + 4.3429448f * lnm;
    }
    void clearAnalysis() {
        for (auto& t : tracks) t = Track{};
        for (auto& n : notches) n = Notch{};
        howlFrame = -100000;
    }
    bool anyNotch() const {
        for (const auto& n : notches) if (n.used) return true;
        return false;
    }
    void publish() {
        int count = 0;
        for (int i = 0; i < MaxNotches; ++i) {
            const auto& n = notches[size_t(i)];
            if (n.used) ++count;
            notchHz[size_t(i)].store(n.used ? n.hz : 0.f, std::memory_order_relaxed);
            notchGain[size_t(i)].store(n.used ? std::pow(10.f, -n.depthDb / 20.f) : 1.f, std::memory_order_relaxed);
        }
        published.store(seenGeneration, std::memory_order_release);
        active.store(count, std::memory_order_relaxed);
        howl.store(frameCount - howlFrame < HowlFlagFrames, std::memory_order_relaxed);
    }
    /** Median level (dB) of the neighbourhood of [bin], without +-4 bins around it. */
    float neighbourhood(int bin) {
        if (floorStamp[size_t(bin)] == frameCount) return floorCache[size_t(bin)];
        floorStamp[size_t(bin)] = frameCount;
        return floorCache[size_t(bin)] = median(bin);
    }
    float median(int bin) {
        // Wide neighbourhoods are sampled (at most ~48 bins), so a median costs well under a us.
        const int half = std::max(24, bin / 6), step = std::max(1, half / 24);
        const int last = FftSize / 2;
        size_t count = 0;
        for (int k = std::max(1, bin - half); k <= std::min(last, bin + half); k += step)
            if (std::abs(k - bin) > 4) scratch[count++] = power[size_t(k)];
        if (count == 0) return FloorDb - 40.f;
        auto middle = scratch.begin() + std::ptrdiff_t(count / 2);
        std::nth_element(scratch.begin(), middle, scratch.begin() + std::ptrdiff_t(count));
        return *middle;
    }
    /** Level of a prominent peak near [hz] within [HarmonicRangeDb] of [level], else -1000. */
    float partner(double hz, float level) {
        constexpr float none = -1000.f;
        if (hz < 60.0 || hz > Rate / 2 - 200.0) return none;
        // A local maximum whose interpolated frequency is within max(5 Hz, 0.6 %) of [hz].
        const double tolerance = std::max(5.0, 0.006 * hz), centre = hz / binHz();
        const int reach = int(std::ceil(tolerance / binHz())) + 1;
        float best = none;
        for (int k = std::max(2, int(centre) - reach); k <= std::min(FftSize / 2 - 2, int(centre) + reach + 1); ++k) {
            const float p = power[size_t(k)], a = power[size_t(k - 1)], c = power[size_t(k + 1)];
            if (!(p > a && p >= c) || p < level - HarmonicRangeDb || p < FloorDb - 10.f || p <= best) continue;
            const float d = a - 2 * p + c;
            const float delta = d < 0.f ? std::clamp(0.5f * (a - c) / d, -0.5f, 0.5f) : 0.f;
            if (std::abs((k + delta) * binHz() - hz) > tolerance) continue;
            if (p - neighbourhood(k) >= PartnerProminenceDb) best = p;
        }
        return best;
    }
    void frame(uint32_t end) {
        ++frameCount;
        const uint32_t start = end - uint32_t(FftSize);
        double energy = 0;
        for (int n = 0; n < FftSize; ++n) {
            const float v = ring[(start + uint32_t(n)) & (RingSize - 1)].load(std::memory_order_relaxed);
            energy += double(v) * v;
            const float x = v * window[size_t(n)];
            if (n & 1) im[size_t(n / 2)] = x; else re[size_t(n / 2)] = x;
        }
        const bool overwritten = uint32_t(write.load(std::memory_order_acquire) - start) > uint32_t(RingSize);
        const bool silent = 10 * std::log10(energy / FftSize + 1e-20) < SilenceDb;
        int peakCount = 0;
        if (!overwritten && !silent) peakCount = findPeaks();
        updateTracks(peakCount);
        release();
        publish();
    }
    int findPeaks() {
        fft();
        // Real spectrum from the packed N/2 FFT: X[k] = E[k] + W^k O[k] with E/O the even/odd parts.
        // dB relative to a full-scale sine: |X| = A * N / 4 for a Hann-windowed sine of amplitude A.
        const float scale = 4.f / FftSize, scale2 = scale * scale;
        for (int k = 0; k <= Half; ++k) {
            const size_t a = size_t(k % Half), b = size_t((Half - k) % Half);
            const std::complex<float> z{re[a], im[a]}, zc{re[b], -im[b]};
            const float er = 0.5f * (z.real() + zc.real()), ei = 0.5f * (z.imag() + zc.imag());
            const float orr = 0.5f * (z.imag() - zc.imag()), oi = -0.5f * (z.real() - zc.real()); // (z - zc) / 2j
            const auto w = k < Half ? twiddles[size_t(k)] : std::complex<float>(-1.f, 0.f);
            const float xr = er + orr * w.real() - oi * w.imag(), xi = ei + orr * w.imag() + oi * w.real();
            power[size_t(k)] = fastDb((xr * xr + xi * xi) * scale2 + 1e-14f);
        }
        const int low = std::max(3, int(MinHz / binHz())), high = std::min(FftSize / 2 - 3, int(MaxHz / binHz()));
        int count = 0;
        for (int k = low; k <= high; ++k) {
            const float p = power[size_t(k)];
            if (p < FloorDb || !(p > power[size_t(k - 1)] && p >= power[size_t(k + 1)] && p > power[size_t(k - 2)] && p >= power[size_t(k + 2)])) continue;
            // Keep the strongest MaxPeaks (insertion into a small sorted array).
            if (count == MaxPeaks && p <= peaks[MaxPeaks - 1].level) continue;
            int at = std::min(count, MaxPeaks - 1);
            while (at > 0 && peaks[size_t(at - 1)].level < p) { peaks[size_t(at)] = peaks[size_t(at - 1)]; --at; }
            peaks[size_t(at)] = {k, 0.f, p, 0.f};
            count = std::min(count + 1, MaxPeaks);
        }
        int kept = 0;
        for (int i = 0; i < count; ++i) {
            const int k = peaks[size_t(i)].bin;
            const float p = power[size_t(k)];
            const float prominence = p - neighbourhood(k);
            if (prominence < ProminenceDb) continue;
            const float a = power[size_t(k - 1)], c = power[size_t(k + 1)];
            const float d = a - 2 * p + c;
            const float delta = d < 0.f ? std::clamp(0.5f * (a - c) / d, -0.5f, 0.5f) : 0.f;
            peaks[size_t(kept++)] = {k, (float(k) + delta) * binHz(), p - 0.25f * (a - c) * delta, prominence};
        }
        for (int i = 0; i < kept; ++i) {
            const auto& pk = peaks[size_t(i)];
            const float second = partner(2.0 * pk.hz, pk.level), third = partner(3.0 * pk.hz, pk.level);
            const float half = partner(pk.hz / 2.0, pk.level), thirdBelow = partner(pk.hz / 3.0, pk.level);
            // A loud tone whose only partner is a much weaker 3rd harmonic: the speaker's (or the
            // safety soft clip's) odd-order distortion of a howl, not a voice (which has 2f).
            const bool loud = pk.level >= LoudDb;
            float strongest = std::max(second, half);
            strongest = std::max(strongest, thirdBelow);
            if (!(loud && third <= pk.level - DistortionDb)) strongest = std::max(strongest, third);
            // Any other prominent peak of this frame on the same harmonic lattice (one is k times
            // the other, k <= 16): a voice's high harmonics often have no partner at 2f/3f/f/2/f/3.
            for (int j = 0; j < kept; ++j) {
                const auto& other = peaks[size_t(j)];
                if (j == i || other.level < pk.level - HarmonicRangeDb) continue;
                const bool above = other.hz > pk.hz;
                const double low = above ? pk.hz : other.hz, high = above ? other.hz : pk.hz;
                if (low < 70.0) continue;
                const double k = std::round(high / low);
                if (k < 2 || k > 16 || std::abs(high - k * low) > std::max(3.0, 0.004 * high)) continue;
                const bool oddDistortion = above && loud && int(k) % 2 == 1 && other.level <= pk.level - DistortionDb;
                if (!oddDistortion) strongest = std::max(strongest, other.level);
            }
            harmonicFlags[size_t(i)] = strongest > -999.f;
            // Without a partner, the level a partner would need to count (for growth comparisons).
            partnerLevels[size_t(i)] = strongest > -999.f ? strongest : pk.level - HarmonicRangeDb;
        }
        return kept;
    }
    void updateTracks(int count) {
        for (auto& t : tracks) t.matched = false;
        for (int i = 0; i < count; ++i) {
            const auto& pk = peaks[size_t(i)];
            const float tolerance = std::max(15.f, 0.015f * pk.hz);
            Track* best = nullptr;
            float bestDistance = tolerance;
            for (auto& t : tracks) {
                if (!t.used || t.matched) continue;
                const float distance = std::abs(t.lastHz() - pk.hz);
                if (distance <= bestDistance) { bestDistance = distance; best = &t; }
            }
            if (!best) {
                for (auto& t : tracks) if (!t.used) { best = &t; break; }
                if (!best) continue; // all tracks busy: the weakest peaks wait
                *best = Track{};
                best->used = true;
            }
            best->push(pk.hz, pk.level, pk.prominence, harmonicFlags[size_t(i)], partnerLevels[size_t(i)]);
            decide(*best);
        }
        for (auto& t : tracks) if (t.used && !t.matched && ++t.missed > 1) t = Track{};
    }
    int nearestNotch(float hz) const {
        int best = -1;
        float bestDistance = 1e9f;
        for (int i = 0; i < MaxNotches; ++i) {
            const auto& n = notches[size_t(i)];
            if (!n.used) continue;
            const float distance = std::abs(n.hz - hz);
            if (distance <= std::max(4.f, 0.5f * n.hz / NotchQ) && distance < bestDistance) { bestDistance = distance; best = i; }
        }
        return best;
    }
    void decide(const Track& t) {
        const float hz = t.lastHz();
        const int near = nearestNotch(hz);
        bool growing = false;
        if (t.count >= GrowingFrames) {
            // Sustained growth of the peak over its own neighbourhood (a loop gain above 1):
            // >= GrowthDb over the window and at least a quarter of it in each half, no step down
            // > 3 dB. A note's onset (or the analysis window filling) raises the harmonics and the
            // spectrum around them together, so their prominence does not grow.
            const int last = GrowingFrames - 1, mid = GrowingFrames / 2;
            const float late = t.prominenceAt(0) - t.prominenceAt(mid), early = t.prominenceAt(mid) - t.prominenceAt(last);
            growing = late + early >= GrowthDb && late >= GrowthDb / 4 && early >= GrowthDb / 4;
            for (int b = 0; b < last && growing; ++b) growing = t.prominenceAt(b) >= t.prominenceAt(b + 1) - 3.f;
        }
        const int needed = near >= 0 ? RetriggerFrames : growing ? GrowingFrames : SteadyFrames;
        if (t.count < needed) return;
        // Frequency stability: RMS residual of a least-squares line through the 3-frame moving
        // average of the estimates. The average removes frame-to-frame jitter (estimation noise,
        // two unresolved loop modes beating) but keeps most of a 4-7 Hz vibrato or pitch wander.
        const int points = needed - 2;
        double sx = 0, sy = 0, sxx = 0, sxy = 0;
        std::array<double, History> smooth{};
        for (int b = 0; b < points; ++b) {
            smooth[size_t(b)] = (t.hzAt(b) + t.hzAt(b + 1) + t.hzAt(b + 2)) / 3.0 - hz;
            const double x = b, y = smooth[size_t(b)];
            sx += x; sy += y; sxx += x * x; sxy += x * y;
        }
        const double n = points, slope = (n * sxy - sx * sy) / std::max(1e-9, n * sxx - sx * sx), offset = (sy - slope * sx) / n;
        double residual = 0;
        for (int b = 0; b < points; ++b) {
            const double e = smooth[size_t(b)] - (offset + slope * b);
            residual += e * e;
        }
        residual = std::sqrt(residual / n);
        if (residual > std::max(StableHz, StableRatio * hz)) return;
        // Near-pure tone: a sung note has harmonics (or is one). A peak that keeps growing while its
        // partners do not (by GrowthDb more over the window) is a howl sitting on a voice harmonic.
        const bool outgrows = growing && (t.levelAt(0) - t.levelAt(GrowingFrames - 1)) -
            (t.partnerAt(0) - t.partnerAt(GrowingFrames - 1)) >= GrowthDb;
        if (!outgrows) {
            int harmonics = 0;
            for (int b = 0; b < needed; ++b) harmonics += t.harmonicAt(b) ? 1 : 0;
            if (2 * harmonics > needed) return;
        }
        const float decay = t.count >= 4 ? (t.levelAt(0) - t.levelAt(3)) / (3.f * Hop / Rate) : 0.f;
        trigger(hz, near, decay);
    }
    void trigger(float hz, int near, float slopeDbPerSecond) {
        howlFrame = frameCount;
        if (near >= 0) {
            auto& n = notches[size_t(near)];
            n.hz += RecenterWeight * (hz - n.hz);
            n.lastTrigger = frameCount;
            if (frameCount - n.lastDeepen >= DeepenFrames && slopeDbPerSecond > -DecayDbPerSecond) {
                n.depthDb = std::min(MaxDepthDb, std::max(n.depthDb, FirstDepthDb - StepDb) + StepDb);
                n.lastDeepen = frameCount;
            }
            return;
        }
        int slot = -1;
        for (int i = 0; i < MaxNotches && slot < 0; ++i) if (!notches[size_t(i)].used) slot = i;
        if (slot < 0) { // least recently triggered
            slot = 0;
            for (int i = 1; i < MaxNotches; ++i) if (notches[size_t(i)].lastTrigger < notches[size_t(slot)].lastTrigger) slot = i;
        }
        notches[size_t(slot)] = Notch{true, hz, FirstDepthDb, frameCount, frameCount};
    }
    void release() {
        for (auto& n : notches) {
            if (!n.used || frameCount - n.lastTrigger <= HoldFrames) continue;
            n.depthDb -= ReleaseDbPerFrame;
            if (n.depthDb <= 0.f) n = Notch{};
        }
    }
    // Analyzer thread only.
    std::vector<float> window, power, scratch, floorCache;
    std::vector<int> floorStamp;
    std::vector<float> re, im, stageRe, stageIm;
    std::vector<std::complex<float>> twiddles;
    std::vector<int> reversed;
    std::array<Peak, MaxPeaks> peaks{};
    std::array<bool, MaxPeaks> harmonicFlags{};
    std::array<float, MaxPeaks> partnerLevels{};
    std::array<Track, MaxTracks> tracks{};
    std::array<Notch, MaxNotches> notches{};
    uint32_t readPos = 0, seenGeneration = 0;
    int frameCount = 0, howlFrame = -100000;
};

/** Runs [FeedbackSuppressor::analyze] for every channel every 10 ms on its own thread, created
 *  with the mixer (control thread) and joined when it is destroyed. Never touches the audio
 *  thread; a channel without a session or with the switch off costs one atomic read. */
class FeedbackWorker {
public:
    ~FeedbackWorker() { stop(); }
    /** [analyzeAll] calls analyze() on each channel. Returns false if no thread could start. */
    bool start(std::function<void()> analyzeAll) {
        stop();
        work = std::move(analyzeAll);
        running.store(true, std::memory_order_release);
        try {
            thread = std::thread([this] {
                while (running.load(std::memory_order_acquire)) {
                    work();
                    std::this_thread::sleep_for(std::chrono::milliseconds(10));
                }
            });
        } catch (...) {
            running.store(false);
            return false;
        }
        return true;
    }
    void stop() {
        running.store(false, std::memory_order_release);
        if (thread.joinable()) thread.join();
    }
private:
    std::function<void()> work;
    std::atomic<bool> running{false};
    std::thread thread;
};
} // namespace kl
