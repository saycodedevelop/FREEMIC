// Latency probe (LatencyProbe.h): matched filter, state machine and full-loop simulations.
// Loop: main-device mix (+ other channels' music, + the probe's sweeps) -> speaker/Bluetooth
// delay -> room (reflections, noise, the phone's distance over time) -> sender processing
// (old Android Dsp gate/echo, browser-like AGC + noise suppression, or the MEASURE bypass) ->
// 5 ms packets, PCM16 -> network jitter/loss -> fixed playout delay -> the probe's capture.
#include "LatencyProbe.h"
#include <cassert>
#include <cstdio>
#include <functional>
#include <random>
using namespace kl;
using Probe = LatencyProbe;

static constexpr double Pi = 3.14159265358979323846;
static float dbGain(float db) { return std::pow(10.f, db / 20.f); }

// ---- Detector ----
static void detectorFindsSweepsAndRejectsNoise() {
    Probe probe;
    SweepDetector detector(probe.sweep().data(), Probe::SweepFrames, Probe::MaxLagFrames, Probe::MinRatio);
    assert(detector.segment() == Probe::SegmentFrames);
    std::mt19937 random(3);
    std::normal_distribution<float> noise(0.f, 1.f);
    std::vector<float> x(size_t(detector.segment()));
    for (int offset : {0, 1, 960, 23456, Probe::MaxLagFrames}) {
        for (float sign : {1.f, -1.f}) {
            for (auto& v : x) v = 0.02f * noise(random);
            for (int i = 0; i < Probe::SweepFrames; ++i) {
                x[size_t(offset + i)] += sign * 0.2f * probe.sweep()[size_t(i)];
                // A later, stronger room reflection: the onset is still the direct sound.
                if (offset + 96 + i < detector.segment()) x[size_t(offset + 96 + i)] += 0.3f * probe.sweep()[size_t(i)];
            }
            const auto match = detector.find(x.data());
            assert(std::abs(match.lag - offset) <= 1);
            assert(match.ratio >= Probe::MinRatio && match.normalized >= Probe::MinNormalized);
        }
    }
    // Noise, tones and silence never reach the detection ratio.
    for (unsigned seed = 1; seed <= 6; ++seed) {
        std::mt19937 r(seed);
        float low = 0.f;
        for (size_t i = 0; i < x.size(); ++i) {
            const float w = noise(r);
            low += 0.05f * (w - low);
            const double t = double(i) / Rate;
            x[i] = seed % 2 ? 0.1f * w : low + 0.2f * float(std::sin(2 * Pi * 440 * t) + 0.5 * std::sin(2 * Pi * 1320 * t));
        }
        assert(detector.find(x.data()).ratio < Probe::MinRatio);
    }
    std::fill(x.begin(), x.end(), 0.f);
    assert(detector.find(x.data()).lag == -1);
}
static void sweepIsALoudBandLimitedLogSweep() {
    Probe probe;
    float peak = 0.f;
    for (float v : probe.sweep()) peak = std::max(peak, std::abs(v));
    assert(peak <= Probe::Level && peak > 0.49f);
    assert(probe.sweep().front() == 0.f && std::abs(probe.sweep().back()) < 1e-3f);
    assert(Probe::SweepFrames >= 80 * 48 && Probe::SweepFrames <= 150 * 48);
    assert(Probe::Repeats >= 6 && Probe::Period >= Rate);
    // Nothing of the next sweep is inside one repeat's window: no ambiguity up to 1 s.
    assert(Probe::Period >= Probe::SegmentFrames && Probe::MaxLagFrames >= Rate);
    // Zero crossings: the instantaneous frequency rises from ~500 Hz to ~4 kHz.
    auto crossings = [&](int from, int to) {
        int count = 0;
        for (int i = from + 1; i < to; ++i) if ((probe.sweep()[size_t(i - 1)] < 0) != (probe.sweep()[size_t(i)] < 0)) ++count;
        return count * double(Rate) / (2.0 * (to - from));
    };
    auto expected = [](int from, int to) { return 500.0 * std::pow(8.0, (from + to) / 2.0 / Probe::SweepFrames); };
    for (int from : {0, 1200, 2400, 4320}) assert(std::abs(crossings(from, from + 480) / expected(from, from + 480) - 1) < 0.1);
    assert(crossings(0, 480) < 650 && crossings(4320, 4800) > 3500);
}

// ---- Full loop simulation ----
/** What the sending phone does to its microphone signal before sending it. */
enum class Sender { Raw, OldAndroidGate, BrowserAgcNs, Muted };
struct Scenario {
    const char* name = "";
    int speakerMs = 20;        // output buffer + DAC + speaker (Bluetooth: 150-300 ms)
    float airMetres = 1.f;     // speaker to phone
    float speakerDb = -12.f;   // sweep level at the phone mic when it is near (dB re full scale)
    float noiseDb = -65.f;     // room noise RMS at the mic (white + low rumble)
    float musicDb = -200.f;    // other channels' music in the mix (dB re full scale)
    float lateSeconds = 0.f;   // the phone reaches the speaker only this long after the first sweep
    float farDb = -45.f;       // ... and is this much quieter before
    Sender sender = Sender::Raw;
    int jitterMs = 4;          // network: uniform 0..jitter extra delay per 5 ms packet
    float loss = 0.f;          // packet loss probability
    int playoutMs = 15;        // host playout delay (fixed here, so the truth is exact)
    int playoutStepMs = 0;     // the playout buffer shrinks by this much 5 s into the run
    int callbackFrames = 240;
    unsigned seed = 1;
};
/** Old Android sender DSP (kl::Dsp in AudioCore.h) with a noise gate and the echo effect. */
struct OldAndroid {
    Effects effects;
    Dsp dsp;
    OldAndroid() { effects.gate.store(0.08f); effects.echoMix.store(1.f); effects.feedback.store(0.2f); effects.reverb.store(0.3f); }
    float process(float x) { return dsp.process(x, effects); }
};
/** Browser/phone voice processing stand-in: slow AGC (to -20 dBFS, up to +30 dB) and a
 *  10 ms block noise suppressor (minimum-statistics noise floor, Wiener-like gain >= -26 dB). */
struct AgcNs {
    float agc = 1.f, level = 1e-3f, noise = 1e-6f, nsGain = 1.f, blockEnergy = 0.f;
    int position = 0;
    float process(float x) {
        level = std::max(std::abs(x), level * 0.9998f);
        const float target = std::clamp(0.1f / std::max(level, 1e-5f), 0.1f, 31.6f);
        agc += 0.0005f * (target - agc);
        x *= agc;
        blockEnergy += x * x;
        if (++position == 480) {
            const float e = blockEnergy / 480;
            noise = e < noise ? e : noise * 1.002f; // rises 0.9 dB/s, falls at once
            nsGain = std::clamp(1.f - 2.f * noise / std::max(e, 1e-12f), 0.05f, 1.f);
            position = 0; blockEnergy = 0.f;
        }
        return x * nsGain;
    }
};
struct Outcome { Probe::Result result; float expectedMs; int duckedFrames; int measuredFrames; };

static Outcome simulate(const Scenario& s, const std::function<void(Probe&, int)>& onCallback = {}) {
    auto probe = std::make_unique<Probe>();
    constexpr int Slot = 2;
    constexpr uint32_t Session = 77;
    std::mt19937 random(s.seed);
    std::normal_distribution<float> gauss(0.f, 1.f);
    std::uniform_real_distribution<float> uniform(0.f, 1.f);
    const int acoustic = s.speakerMs * 48 + int(std::lround(s.airMetres / 343.f * Rate));
    const int playout = s.playoutMs * 48;
    // A sample captured at u is in packet u / 240, complete at its end and played `playout`
    // after that: always u + 240 + playout at the host, unless the packet came too late.
    int network = Frames + playout;
    const float expectedMs = float(acoustic + network) / 48.f;
    struct Tap { int delay; float gain; };
    const std::array<Tap, 4> room{{{0, 1.f}, {150, 0.55f}, {530, 0.4f}, {1100, 0.25f}}};
    const float sweepToMic = dbGain(s.speakerDb) / Probe::Level; // speaker + air gain when near
    const float noiseLevel = dbGain(s.noiseDb);
    std::vector<float> output(1u << 17, 0.f), sent(1u << 17, 0.f);
    const size_t mask = output.size() - 1;
    std::vector<bool> late(64, false);
    OldAndroid old;
    AgcNs agcNs;
    float rumble = 0.f;
    int64_t t = 0, nowMs = 0;
    int64_t firstSweep = -1;
    int duckedFrames = 0, measuredFrames = 0;
    assert(probe->start(Slot));
    auto mic = [&](int64_t u) {
        float acousticIn = 0.f;
        for (const auto& tap : room) {
            const int64_t at = u - acoustic - tap.delay;
            if (at >= 0) acousticIn += tap.gain * output[size_t(at) & mask];
        }
        // Speakers distort a little when loud.
        acousticIn = std::tanh(acousticIn * 1.2f) / 1.2f;
        float near = 1.f;
        if (firstSweep >= 0 && s.lateSeconds > 0 && u < firstSweep + int64_t(s.lateSeconds * Rate)) near = dbGain(s.farDb);
        if (firstSweep < 0 && s.lateSeconds > 0) near = dbGain(s.farDb);
        const float w = gauss(random);
        rumble += 0.01f * (gauss(random) * 10.f - rumble);
        return near * sweepToMic * acousticIn + noiseLevel * (0.7f * w + 0.3f * rumble);
    };
    for (int block = 0; block < 4000 && !Probe::terminal(probe->result().phase); ++block) {
        if (onCallback) onCallback(*probe, block);
        const bool running = probe->block([&](int slot) { return slot == Slot ? Session : 0u; });
        const int ducked = probe->duckSlot();
        for (int i = 0; i < s.callbackFrames; ++i, ++t) {
            if (s.playoutStepMs && t == 10 * Rate) network -= s.playoutStepMs * 48; // drops a block, like the real buffer
            // Sender: the sample captured at u = t - network reaches the mixer now.
            const int64_t u = t - network;
            float received = 0.f;
            if (u >= 0) {
                float x = mic(u);
                switch (s.sender) {
                    case Sender::Raw: break;
                    case Sender::OldAndroidGate: x = old.process(x); break;
                    case Sender::BrowserAgcNs: x = agcNs.process(x); break;
                    case Sender::Muted: x = 0.f; break;
                }
                // PCM16 like a KLA1 packet.
                x = std::round(std::clamp(x, -1.f, 1.f) * 32767.f) / 32767.f;
                const int64_t packet = u / Frames;
                if (u % Frames == 0) {
                    const int arrival = Frames + int(uniform(random) * float(s.jitterMs * 48));
                    late[size_t(packet) % late.size()] = arrival > network || uniform(random) < s.loss;
                }
                received = late[size_t(packet) % late.size()] ? 0.f : x; // concealed as silence
            }
            const float duck = ducked >= 0 ? probe->duck() : 1.f;
            if (ducked >= 0 && duck == 0.f) ++duckedFrames;
            const double seconds = double(t) / Rate;
            const float music = dbGain(s.musicDb) * float(0.5 * std::sin(2 * Pi * 220 * seconds) + 0.3 * std::sin(2 * Pi * 659 * seconds)
                + 0.2 * std::sin(2 * Pi * 1318 * seconds * (1 + 0.002 * std::sin(seconds))) + 0.2 * gauss(random)) * float(0.6 + 0.4 * std::sin(2 * Pi * 1.7 * seconds));
            float mix = music + received * duck; // the measured channel itself, ducked
            if (running) {
                const float sweep = probe->tick(received); // pre-mute, pre-fader capture
                if (sweep != 0.f && firstSweep < 0) firstSweep = t;
                if (sweep != 0.f) ++measuredFrames;
                mix += sweep;
            }
            output[size_t(t) & mask] = std::clamp(mix, -1.f, 1.f);
            sent[size_t(t) & mask] = received;
        }
        nowMs = t / 48;
        probe->analyze(nowMs);
    }
    for (int i = 0; i < 40 && !Probe::terminal(probe->result().phase); ++i) probe->analyze(++nowMs);
    return {probe->result(), expectedMs, duckedFrames, measuredFrames};
}
static const char* phaseName(int phase) {
    static const char* names[] = {"idle", "requested", "preparing", "measuring", "analyzing", "done",
                                  "quiet", "noisy", "silent", "channelGone", "timeout", "starting"};
    return phase >= 0 && phase <= 11 ? names[phase] : "?";
}
static Outcome expectDone(const Scenario& s, float tolerance = 5.f) {
    const auto o = simulate(s);
    const auto& r = o.result;
    std::fprintf(stderr, "%-40s -> %-8s %7.2f ms (expected %7.2f, error %+.2f) confidence %.2f, %d/%d agree\n",
                 s.name, phaseName(r.phase), r.ms, o.expectedMs, r.ms - o.expectedMs, r.confidence, r.detections, Probe::Repeats);
    assert(r.phase == Probe::Done && r.slot == 2);
    assert(std::abs(r.ms - o.expectedMs) <= tolerance);
    assert(r.confidence > 0.f && r.confidence <= 1.f && r.detections >= Probe::MinDetections);
    return o;
}
static void expectFailure(const Scenario& s, int phase) {
    const auto o = simulate(s);
    std::fprintf(stderr, "%-40s -> %-8s (expected %s), %d detections\n", s.name, phaseName(o.result.phase), phaseName(phase), o.result.detections);
    assert(o.result.phase == phase);
}

static void loopMeasuresRoundTripsFrom20To900Ms() {
    unsigned seed = 10;
    const int frames[] = {240, 192, 1024, 480};
    for (int speakerMs : {20, 60, 150, 300, 500, 700, 880}) {
        Scenario s;
        s.name = "delay sweep";
        s.speakerMs = speakerMs; s.callbackFrames = frames[seed % 4]; s.seed = seed++;
        const auto o = expectDone(s, 1.f);
        assert(o.result.detections == Probe::Repeats);
        assert(o.result.confidence > 0.9f);
    }
}
static void loopRealWorldCases() {
    Scenario bluetooth;
    bluetooth.name = "Bluetooth 300 ms + Stable buffer + jitter";
    bluetooth.speakerMs = 300; bluetooth.playoutMs = 80; bluetooth.jitterMs = 60; bluetooth.loss = 0.01f; bluetooth.airMetres = 3.f;
    expectDone(bluetooth);

    Scenario shrink;
    shrink.name = "playout buffer drops 5 ms mid-run";
    shrink.playoutMs = 30; shrink.playoutStepMs = 5; shrink.jitterMs = 2;
    expectDone(shrink); // either side of the step is within 5 ms of the truth before it

    Scenario late;
    late.name = "phone reaches the speaker 3.5 s late";
    late.lateSeconds = 3.5f; late.farDb = -80.f; // in another room: the first 3 sweeps are lost
    auto o = expectDone(late);
    assert(o.result.detections >= 4 && o.result.detections < Probe::Repeats);

    Scenario noisy;
    noisy.name = "noisy room (noise RMS 6 dB under sweep)";
    noisy.speakerDb = -20.f; noisy.noiseDb = -26.f;
    expectDone(noisy);

    Scenario karaoke;
    karaoke.name = "karaoke music playing in another channel";
    karaoke.musicDb = -8.f; karaoke.speakerDb = -14.f;
    expectDone(karaoke);

    Scenario quiet;
    quiet.name = "quiet speaker far away (-50 dBFS)";
    quiet.speakerDb = -50.f; quiet.noiseDb = -70.f; quiet.airMetres = 6.f;
    expectDone(quiet);

    Scenario gate;
    gate.name = "old sender: gate 0.08 + echo + reverb";
    gate.sender = Sender::OldAndroidGate; gate.speakerDb = -10.f; gate.noiseDb = -55.f;
    expectDone(gate);

    Scenario gateLate = gate;
    gateLate.name = "old sender with gate, phone 2.5 s late";
    gateLate.lateSeconds = 2.5f; gateLate.farDb = -80.f;
    expectDone(gateLate);

    Scenario browser;
    browser.name = "browser AGC + noise suppression";
    browser.sender = Sender::BrowserAgcNs; browser.speakerDb = -24.f; browser.noiseDb = -45.f;
    expectDone(browser);

    Scenario everything;
    everything.name = "Bluetooth, late, noisy, AGC/NS, loss";
    everything.speakerMs = 250; everything.playoutMs = 30; everything.jitterMs = 20; everything.loss = 0.02f;
    everything.lateSeconds = 2.f; everything.sender = Sender::BrowserAgcNs; everything.speakerDb = -22.f; everything.noiseDb = -34.f;
    expectDone(everything);
}
static void loopClassifiesFailures() {
    Scenario muted;
    muted.name = "sender muted (digital silence)";
    muted.sender = Sender::Muted;
    expectFailure(muted, Probe::FailedSilent);

    Scenario tooQuiet;
    tooQuiet.name = "speaker far too soft (-95 dBFS)";
    tooQuiet.speakerDb = -95.f; tooQuiet.noiseDb = -60.f;
    expectFailure(tooQuiet, Probe::FailedQuiet);

    Scenario tooLate;
    tooLate.name = "phone never got near (9 s late)";
    tooLate.lateSeconds = 9.f; tooLate.farDb = -80.f;
    expectFailure(tooLate, Probe::FailedQuiet);

    Scenario tooNoisy;
    tooNoisy.name = "very noisy room (sweep 34 dB under noise)";
    tooNoisy.speakerDb = -54.f; tooNoisy.noiseDb = -20.f;
    expectFailure(tooNoisy, Probe::FailedNoisy);

    Scenario gated;
    gated.name = "old sender gate never opens (sweep < gate)";
    gated.sender = Sender::OldAndroidGate; gated.speakerDb = -40.f; gated.noiseDb = -70.f;
    expectFailure(gated, Probe::FailedSilent);
}
static void loopDucksPreparesAndReportsProgress() {
    Scenario s;
    s.name = "progress";
    int lastLeft = Probe::PrepareFrames / 48 + 1;
    float lastProgress = 0.f;
    bool sawPreparing = false, sawMeasuring = false;
    const auto o = simulate(s, [&](Probe& probe, int) {
        const auto r = probe.result();
        if (r.phase == Probe::Requested || r.phase == Probe::Preparing) {
            sawPreparing = sawPreparing || r.phase == Probe::Preparing;
            assert(r.prepareLeftMs <= lastLeft && r.prepareLeftMs >= 0 && r.prepareLeftMs <= 5000);
            lastLeft = r.prepareLeftMs;
            assert(r.progress == 0.f);
        } else if (r.phase == Probe::Measuring) {
            sawMeasuring = true;
            assert(r.progress >= lastProgress && r.progress <= 1.f && r.prepareLeftMs == 0);
            lastProgress = r.progress;
        }
    });
    assert(sawPreparing && sawMeasuring && o.result.phase == Probe::Done);
    // Ducked (silent in the mix) through the whole preparation and measurement.
    assert(o.duckedFrames >= Probe::TotalFrames - 2 * MuteRamp::RampFrames);
    assert(o.measuredFrames >= Probe::Repeats * (Probe::SweepFrames - 4) && o.measuredFrames <= Probe::Repeats * Probe::SweepFrames);
}
static void cancelStopsAtAnyPoint() {
    for (int at : {10, 1200, 2500}) { // preparing, measuring, measuring later
        Scenario s;
        s.name = "cancel";
        bool cancelled = false;
        const auto o = simulate(s, [&](Probe& probe, int block) {
            if (block == at) { assert(probe.cancel()); cancelled = true; assert(!probe.cancel()); }
        });
        assert(cancelled && o.result.phase == Probe::Idle);
    }
    // After a cancel the channel fades back in and a new measurement can start.
    Probe probe;
    assert(probe.start(1));
    assert(probe.block([](int) { return 5u; }));
    for (int i = 0; i < 480; ++i) { probe.duck(); probe.tick(0.f); }
    assert(probe.duckSlot() == 1);
    assert(probe.result().phase == Probe::Preparing);
    assert(probe.cancel() && probe.result().phase == Probe::Idle);
    assert(!probe.block([](int) { return 5u; }));
    float gain = 0.f;
    for (int i = 0; i < 480; ++i) gain = probe.duck();
    assert(gain == 1.f && probe.duckSlot() == -1);
    assert(probe.start(1) && probe.result().phase == Probe::Requested);
    assert(probe.result().prepareLeftMs == 5000);
}
static void lostChannelsAndTimeouts() {
    Probe empty;
    assert(empty.start(5));
    assert(!empty.start(5)); // busy
    empty.block([](int) { return 0u; });
    assert(empty.result().phase == Probe::FailedChannelGone);
    // The session in the slot changes while preparing or measuring.
    for (int frames : {1000, Probe::PrepareFrames + 1000}) {
        Probe gone;
        uint32_t session = 9;
        gone.start(0);
        for (int done = 0; done < frames; done += 240) {
            assert(gone.block([&](int) { return session; }));
            for (int i = 0; i < 240; ++i) gone.tick(0.f);
        }
        session = 10;
        assert(!gone.block([&](int) { return session; }));
        assert(gone.result().phase == Probe::FailedChannelGone);
    }
    // No audio callback at all (output stopped): the request times out.
    Probe stalled;
    assert(stalled.start(0));
    stalled.analyze(0);
    stalled.analyze(Probe::RequestTimeoutMs + 1);
    assert(stalled.result().phase == Probe::FailedTimeout);
    // Callbacks stop while preparing.
    Probe halted;
    halted.start(0);
    halted.block([](int) { return 3u; });
    for (int i = 0; i < 240; ++i) halted.tick(0.f);
    halted.analyze(100);
    halted.analyze(100 + Probe::StallTimeoutMs + 1);
    assert(halted.result().phase == Probe::FailedTimeout);
    assert(!halted.block([](int) { return 3u; })); // a late callback changes nothing
    assert(halted.result().phase == Probe::FailedTimeout);
    assert(halted.start(0)); // a failed probe can start again
}
int main() {
    detectorFindsSweepsAndRejectsNoise();
    sweepIsALoudBandLimitedLogSweep();
    loopMeasuresRoundTripsFrom20To900Ms();
    loopRealWorldCases();
    loopClassifiesFailures();
    loopDucksPreparesAndReportsProgress();
    cancelStopsAtAnyPoint();
    lostChannelsAndTimeouts();
    std::puts("latency probe tests passed");
}
