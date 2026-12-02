// Main-device DSP (MixerDsp.h): channel EQ, vocal removal, reverb, echo. The latency probe has its
// own test (latency_probe_test.cpp).
#include "MixerDsp.h"
#include <cassert>
#include <cstdio>
#include <random>
#include <vector>
using namespace kl;

static constexpr double Pi = 3.14159265358979323846;
static float sine(double hz, int n, float amplitude = 0.25f) { return float(amplitude * std::sin(2 * Pi * hz * n / Rate)); }
static double db(double ratio) { return 20 * std::log10(std::max(ratio, 1e-12)); }

/** Steady-state gain of a strip for a sine on both sides (centered) or opposite sides. */
static double gainAt(ChannelStrip& strip, double hz, bool stereo, bool sides = false) {
    strip.snap(stereo);
    double in = 0, out = 0;
    for (int n = 0; n < Rate; ++n) { // settle for 1 s, measure the second
        float l = sine(hz, n), r = sides ? -l : l;
        const float x = l;
        strip.process(l, r);
        if (n >= Rate / 2) { in += double(x) * x; out += double(l) * l; }
    }
    return std::sqrt(out / in);
}
static void eqResponse() {
    auto strip = std::make_unique<ChannelStrip>();
    // Defaults are flat: bit-exact passthrough.
    strip->snap(false);
    for (int n = 0; n < 4800; ++n) { float l = sine(440, n), r = l; strip->process(l, r); assert(l == sine(440, n) && r == l); }
    strip->setEq(12, 0);
    assert(std::abs(db(gainAt(*strip, 20, false)) - 12) < 1.0);
    assert(std::abs(db(gainAt(*strip, 120, false)) - 6) < 0.5); // half-gain point
    assert(std::abs(db(gainAt(*strip, 2000, false))) < 0.5);
    strip->setEq(-12, 0);
    assert(std::abs(db(gainAt(*strip, 20, false)) + 12) < 1.0);
    assert(std::abs(db(gainAt(*strip, 120, false)) + 6) < 0.5);
    assert(std::abs(db(gainAt(*strip, 2000, false))) < 0.5);
    strip->setEq(0, 12);
    assert(std::abs(db(gainAt(*strip, 20000, false)) - 12) < 1.0);
    assert(std::abs(db(gainAt(*strip, 6000, false)) - 6) < 0.5);
    assert(std::abs(db(gainAt(*strip, 500, false))) < 0.5);
    strip->setEq(0, -12);
    assert(std::abs(db(gainAt(*strip, 20000, false)) + 12) < 1.0);
    assert(std::abs(db(gainAt(*strip, 6000, false)) + 6) < 0.5);
    // Stereo channels get the same curve on both sides.
    strip->setEq(6, -6);
    strip->snap(true);
    for (int n = 0; n < Rate; ++n) { float l = sine(80, n), r = sine(80, n); strip->process(l, r); assert(std::abs(l - r) < 1e-6f); }
    // Clamping and non-finite input.
    strip->setEq(40, -40);
    assert(strip->bassValue() == 12 && strip->trebleValue() == -12);
    strip->setEq(NAN, INFINITY);
    assert(strip->bassValue() == 12 && strip->trebleValue() == -12);
    strip->setEchoSend(0.6f);
    strip->resetControls();
    assert(strip->bassValue() == 0 && strip->trebleValue() == 0 && strip->sendValue() == 0 && strip->echoValue() == 0 && !strip->vocalRemovalValue());
}
/** Largest sample-to-sample step: a click shows as a jump far above the signal's own slope. */
static void eqChangesAreSmooth() {
    auto strip = std::make_unique<ChannelStrip>();
    strip->snap(false);
    float previous = 0, maxStep = 0;
    for (int n = 0; n < 3 * Rate; ++n) {
        if (n == Rate / 2) strip->setEq(12, 12);
        if (n == Rate) strip->setEq(-12, -12);
        if (n == 2 * Rate) strip->setEq(0, 0);
        float l = sine(100, n), r = l;
        strip->process(l, r);
        if (n > 0) maxStep = std::max(maxStep, std::abs(l - previous));
        previous = l;
    }
    std::fprintf(stderr, "eq max step %.4f\n", maxStep);
    // 100 Hz at 0.25 moves at most 0.0033 per sample; +12 dB makes that 0.013.
    assert(maxStep < 0.02f);
    // After returning to flat the strip bypasses again (exact passthrough).
    for (int n = 0; n < 4800; ++n) { float l = sine(440, n), r = l; strip->process(l, r); if (n > 2400) assert(l == sine(440, n)); }
}
static void vocalRemoval() {
    auto strip = std::make_unique<ChannelStrip>();
    strip->setVocalRemoval(true);
    // Centered 1 kHz (a lead vocal) is removed by more than 30 dB.
    assert(db(gainAt(*strip, 1000, true)) < -30);
    assert(db(gainAt(*strip, 3000, true)) < -30);
    // Side content (L = -R) is untouched.
    assert(std::abs(db(gainAt(*strip, 1000, true, true))) < 0.1);
    assert(std::abs(db(gainAt(*strip, 60, true, true))) < 0.1);
    // Centered bass (kick, bass guitar) stays.
    assert(db(gainAt(*strip, 60, true)) > -0.5);
    assert(db(gainAt(*strip, 40, true)) > -0.3);
    // Output stays stereo: the side signal L - R passes exactly (a hard-left 1 kHz becomes
    // +-half on both sides, as with any centre cancellation).
    strip->snap(true);
    for (int n = 0; n < Rate; ++n) {
        const float inL = sine(1000, n) + sine(50, n), inR = sine(300, n, 0.1f) + sine(50, n);
        float l = inL, r = inR;
        strip->process(l, r);
        assert(std::abs((l - r) - (inL - inR)) < 1e-5f);
    }
    // Mono channels ignore the flag (they would lose everything but the bass).
    assert(std::abs(db(gainAt(*strip, 1000, false))) < 0.01);
}
static void vocalToggleIsSmooth() {
    auto strip = std::make_unique<ChannelStrip>();
    strip->snap(true);
    float previous = 0, maxStep = 0, maxInputStep = 0, previousInput = 0;
    double bassOnly = 0;
    for (int n = 0; n < 2 * Rate; ++n) {
        if (n == Rate / 2) strip->setVocalRemoval(true);
        if (n == Rate) strip->setVocalRemoval(false);
        const float x = sine(1000, n) + sine(70, n, 0.2f);
        float l = x, r = x;
        strip->process(l, r);
        if (n > 0) { maxStep = std::max(maxStep, std::abs(l - previous)); maxInputStep = std::max(maxInputStep, std::abs(x - previousInput)); }
        previous = l; previousInput = x;
        if (n >= Rate - 4800 && n < Rate) bassOnly += double(l) * l; // only the (phase-shifted) bass is left
    }
    const double rms = std::sqrt(bassOnly / 4800);
    assert(std::abs(rms - 0.2 / std::sqrt(2.0)) < 0.015);
    assert(maxStep <= maxInputStep * 1.05f + 1e-3f);
    // Back to the original after the fade.
    for (int n = 2 * Rate; n < 2 * Rate + 4800; ++n) { const float x = sine(1000, n); float l = x, r = x; strip->process(l, r); if (n > 2 * Rate + 2400) assert(std::abs(l - x) < 1e-6f); }
}
static void reverbSendSmoothing() {
    auto strip = std::make_unique<ChannelStrip>();
    strip->snap(false);
    assert(strip->sendGain() == 0);
    strip->setReverbSend(0.8f);
    float previous = 0;
    for (int n = 0; n < 960; ++n) {
        float l = 0, r = 0;
        strip->process(l, r);
        assert(strip->sendGain() - previous <= 1.f / ChannelStrip::SendFadeFrames + 1e-6f);
        previous = strip->sendGain();
    }
    assert(std::abs(strip->sendGain() - 0.8f) < 1e-6f);
    strip->setReverbSend(5); assert(strip->sendValue() == 1);
    strip->setReverbSend(-1); assert(strip->sendValue() == 0);
    // A new session snaps to its targets.
    strip->setReverbSend(0.5f); strip->snap(true); assert(strip->sendGain() == 0.5f);
}
static void reverbIsStableBoundedAndDecaysToZero() {
    auto reverb = std::make_unique<Reverb>();
    std::mt19937 random(7);
    std::uniform_real_distribution<float> noise(-1.f, 1.f);
    float peak = 0, left = 0, right = 0;
    double difference = 0;
    // 10 s of full-scale noise at full send from 8 channels (L+R each): the worst case input.
    for (int n = 0; n < 10 * Rate; ++n) {
        float l, r;
        reverb->process(16.f * noise(random), l, r);
        assert(std::isfinite(l) && std::isfinite(r));
        peak = std::max(peak, std::max(std::abs(l), std::abs(r)));
        difference += std::abs(l - r);
        left = l; right = r;
    }
    std::fprintf(stderr, "reverb peak %.2f\n", peak);
    assert(peak < 16.f && peak > 0.1f);
    assert(difference > 1000); // decorrelated stereo sides
    (void)left; (void)right;
    // Silence: the tail decays to exact zeros, never through subnormals.
    bool silent = false;
    for (int n = 0; n < 30 * Rate; ++n) {
        float l, r;
        reverb->process(0, l, r);
        assert(std::fpclassify(l) != FP_SUBNORMAL && std::fpclassify(r) != FP_SUBNORMAL);
        if (n % Rate == 0) assert(reverb->smallestState() >= 1e-20f);
        if (l == 0 && r == 0 && reverb->peakState() == 0) { silent = true; break; }
    }
    assert(silent);
    // Impulse response: tail of roughly a second at -60 dB, starting after the first comb.
    auto fresh = std::make_unique<Reverb>();
    float l, r;
    fresh->process(1, l, r);
    assert(l == 0 && r == 0);
    float early = 0, late = 0;
    for (int n = 1; n < 3 * Rate; ++n) {
        fresh->process(0, l, r);
        if (n < Rate / 4) early = std::max(early, std::abs(l));
        if (n > 2 * Rate) late = std::max(late, std::abs(l));
    }
    assert(early > 0.001f && late < early * 0.001f);
}
/** Mixer-like loop: reverb never exceeds the dry level for a typical send. */
static void reverbReturnLevel() {
    auto strip = std::make_unique<ChannelStrip>();
    auto reverb = std::make_unique<Reverb>();
    strip->setReverbSend(1.f);
    strip->snap(false);
    std::mt19937 random(3);
    std::normal_distribution<float> voice(0.f, 0.1f);
    double dry = 0, wet = 0;
    for (int n = 0; n < 4 * Rate; ++n) {
        float l = voice(random), r = l;
        strip->process(l, r);
        float wl, wr;
        reverb->process(strip->sendGain() * (l + r), wl, wr);
        if (n > Rate) { dry += l * l; wet += wl * wl; }
    }
    const double ratio = db(std::sqrt(wet / dry));
    std::fprintf(stderr, "reverb return at full send %.1f dB\n", ratio);
    assert(ratio < 0 && ratio > -30);
}

static void echoSendSmoothing() {
    auto strip = std::make_unique<ChannelStrip>();
    strip->snap(false);
    assert(strip->echoGain() == 0);
    strip->setEchoSend(0.6f);
    float previous = 0;
    for (int n = 0; n < 960; ++n) {
        float l = 0, r = 0;
        strip->process(l, r);
        assert(strip->echoGain() - previous <= 1.f / ChannelStrip::SendFadeFrames + 1e-6f);
        previous = strip->echoGain();
    }
    assert(std::abs(strip->echoGain() - 0.6f) < 1e-6f);
    // Independent of the reverb send.
    assert(strip->sendGain() == 0);
    strip->setEchoSend(3); assert(strip->echoValue() == 1);
    strip->setEchoSend(-1); assert(strip->echoValue() == 0);
    strip->setEchoSend(NAN); assert(strip->echoValue() == 0);
    strip->setEchoSend(0.25f); strip->snap(true); assert(strip->echoGain() == 0.25f);
}
/** Repeats every 200 ms (right side 12 ms later), each about 8 dB quieter, ending in exact zeros. */
static void echoRepeatsAndDecays() {
    auto echo = std::make_unique<Echo>();
    float l, r;
    // A 1 kHz burst of 10 ms (inside the loop's band).
    std::vector<float> left, right;
    for (int n = 0; n < 4 * Rate; ++n) {
        echo->process(n < 480 ? sine(1000, n, 1.f) : 0.f, l, r);
        assert(std::isfinite(l) && std::isfinite(r));
        left.push_back(l); right.push_back(r);
    }
    auto peak = [](const std::vector<float>& v, int from, int to) { float p = 0; for (int n = from; n < to; ++n) p = std::max(p, std::abs(v[size_t(n)])); return p; };
    // Nothing before the first repeat; the right side starts 12 ms after the left.
    assert(peak(left, 0, Echo::DelayFrames) == 0.f);
    assert(peak(right, 0, Echo::DelayFrames + Echo::SpreadFrames) == 0.f);
    const float first = peak(left, Echo::DelayFrames, Echo::DelayFrames + 960);
    const float second = peak(left, 2 * Echo::DelayFrames, 2 * Echo::DelayFrames + 960);
    const float third = peak(left, 3 * Echo::DelayFrames, 3 * Echo::DelayFrames + 960);
    std::fprintf(stderr, "echo repeats %.1f %.1f %.1f dB\n", db(first), db(second), db(third));
    // First repeat: 0.35 of the burst (minus a little filtering); each next one about -8 dB.
    assert(db(first) < db(Echo::InputGain) + 0.5 && db(first) > db(Echo::InputGain) - 3);
    assert(db(second / first) < -7 && db(second / first) > -10);
    assert(db(third / second) < -7 && db(third / second) > -10);
    assert(peak(right, Echo::DelayFrames + Echo::SpreadFrames, Echo::DelayFrames + Echo::SpreadFrames + 960) > 0.5f * first);
    // Silence: the tail ends in exact zeros, never through subnormals.
    bool silent = false;
    for (int n = 0; n < 30 * Rate; ++n) {
        echo->process(0, l, r);
        assert(std::fpclassify(l) != FP_SUBNORMAL && std::fpclassify(r) != FP_SUBNORMAL);
        if (l == 0 && r == 0 && echo->peakState() == 0) { silent = true; break; }
    }
    assert(silent);
}
/** The loop is band-limited: low rumble and hiss do not come back. */
static void echoIsBandLimitedAndStable() {
    auto echo = std::make_unique<Echo>();
    double in50 = 0, out50 = 0, in1k = 0, out1k = 0;
    float l, r;
    for (int n = 0; n < 2 * Rate; ++n) { const float x = sine(50, n); echo->process(x, l, r); if (n > Rate) { in50 += x * x; out50 += l * l; } }
    auto fresh = std::make_unique<Echo>();
    for (int n = 0; n < 2 * Rate; ++n) { const float x = sine(1000, n); fresh->process(x, l, r); if (n > Rate) { in1k += x * x; out1k += l * l; } }
    std::fprintf(stderr, "echo 50 Hz %.1f dB, 1 kHz %.1f dB\n", db(std::sqrt(out50 / in50)), db(std::sqrt(out1k / in1k)));
    assert(db(std::sqrt(out50 / in50)) < db(std::sqrt(out1k / in1k)) - 6);
    // Worst case input (8 channels of full-scale noise at full send): bounded, no runaway.
    auto worst = std::make_unique<Echo>();
    std::mt19937 random(11);
    std::uniform_real_distribution<float> noise(-1.f, 1.f);
    float top = 0;
    for (int n = 0; n < 10 * Rate; ++n) { worst->process(16.f * noise(random), l, r); top = std::max(top, std::max(std::abs(l), std::abs(r))); }
    std::fprintf(stderr, "echo peak %.2f\n", top);
    assert(std::isfinite(top) && top < 16.f * Echo::InputGain / (1 - Echo::Feedback) && top > 0.1f);
}

/** Music goes down 10 dB within 80 ms of a voice, holds through short pauses, comes back in ~1 s. */
static void duckerFollowsVoices() {
    Ducker ducker;
    assert(ducker.gain() == 1.f && !ducker.ducking());
    // Silence and a quiet room (-60 dBFS) never duck.
    for (int n = 0; n < Rate; ++n) ducker.process(sine(300, n, 0.001f));
    assert(ducker.gain() == 1.f);
    // Singing (-20 dBFS): down to -10 dB within 100 ms.
    int reached = -1;
    for (int n = 0; n < Rate; ++n) {
        ducker.process(sine(300, n, 0.1f));
        if (reached < 0 && std::abs(db(ducker.gain()) - Ducker::DuckDb) < 0.1) reached = n;
    }
    std::fprintf(stderr, "ducked after %d ms\n", reached * 1000 / Rate);
    assert(reached > 0 && reached < Rate / 10);
    assert(ducker.ducking());
    // A 300 ms pause between phrases: still ducked.
    for (int n = 0; n < Rate * 3 / 10; ++n) ducker.process(0);
    assert(std::abs(db(ducker.gain()) - Ducker::DuckDb) < 0.1);
    // The voice stops: back to 1 after the hold and about a second; never above 1.
    int back = -1;
    for (int n = 0; n < 3 * Rate; ++n) {
        ducker.process(0);
        assert(ducker.gain() <= 1.f);
        if (back < 0 && ducker.gain() == 1.f) back = n;
    }
    std::fprintf(stderr, "back after %d ms\n", back * 1000 / Rate);
    assert(back > Rate / 2 && back < 2 * Rate);
    assert(!ducker.ducking());
    // Changes are gradual (no clicks): at most the fall step per frame.
    Ducker smooth;
    float previous = 1.f, maxStep = 0.f;
    for (int n = 0; n < Rate; ++n) { smooth.process(n < Rate / 2 ? 0.5f : 0.f); maxStep = std::max(maxStep, std::abs(smooth.gain() - previous)); previous = smooth.gain(); }
    assert(maxStep < 0.0002f);
}

/** 0.8.8: the MC's talk-over goes 18 dB down within 50 ms, holds through the pauses of speech
 *  (600 ms after the detector's release), comes back over 1.2 s; and which channels follow it. */
static void talkoverLowersEveryMusicChannel() {
    Ducker talk = Ducker::talkover();
    for (int n = 0; n < Rate; ++n) talk.process(sine(300, n, 0.001f)); // a quiet room
    assert(talk.gain() == 1.f && !talk.ducking());
    int reached = -1;
    for (int n = 0; n < Rate / 2; ++n) {
        talk.process(sine(200, n, 0.1f)); // speaking near the phone
        if (reached < 0 && std::abs(db(talk.gain()) - Ducker::TalkoverDb) < 0.1) reached = n;
    }
    std::fprintf(stderr, "talk-over down after %d ms\n", reached * 1000 / Rate);
    assert(reached > 0 && reached < Rate * 7 / 100);
    // A 700 ms pause between sentences: still down (the music ducking would be rising by now).
    for (int n = 0; n < Rate * 7 / 10; ++n) talk.process(0);
    assert(std::abs(db(talk.gain()) - Ducker::TalkoverDb) < 0.1);
    int back = -1;
    for (int n = 0; n < 4 * Rate; ++n) {
        talk.process(0);
        assert(talk.gain() <= 1.f);
        if (back < 0 && talk.gain() == 1.f) back = n;
    }
    std::fprintf(stderr, "talk-over back after %d ms\n", back * 1000 / Rate);
    assert(back > Rate * 3 / 2 && back < Rate * 5 / 2);
    // Roles: music with "Lower under voices" takes the deeper of both, other music only the
    // talk-over, microphones neither.
    const float lowered = 0.316f, talkover = 0.126f;
    assert(musicDuckGain(int(DuckRole::Lowered), lowered, 1.f) == lowered);
    assert(musicDuckGain(int(DuckRole::Lowered), lowered, talkover) == talkover);
    assert(musicDuckGain(int(DuckRole::Music), lowered, talkover) == talkover);
    assert(musicDuckGain(int(DuckRole::Music), lowered, 1.f) == 1.f);
    for (DuckRole role : {DuckRole::None, DuckRole::Voice, DuckRole::Talkover}) assert(musicDuckGain(int(role), lowered, talkover) == 1.f);
    assert(isVoiceRole(int(DuckRole::Voice)) && isVoiceRole(int(DuckRole::Talkover)));
    assert(!isVoiceRole(int(DuckRole::Music)) && !isVoiceRole(int(DuckRole::Lowered)) && !isVoiceRole(int(DuckRole::None)));
}

int main() {
    eqResponse();
    eqChangesAreSmooth();
    vocalRemoval();
    vocalToggleIsSmooth();
    reverbSendSmoothing();
    reverbIsStableBoundedAndDecaysToZero();
    reverbReturnLevel();
    echoSendSmoothing();
    echoRepeatsAndDecays();
    echoIsBandLimitedAndStable();
    duckerFollowsVoices();
    talkoverLowersEveryMusicChannel();
    std::puts("mixer DSP tests passed");
}
