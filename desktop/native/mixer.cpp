#include "PlayoutBuffer.h"
#include "MixerDsp.h"
#include "PopFilter.h"
#include "FeedbackSuppressor.h"
#include "AutoLevel.h"
#include "PitchShift.h"
#include "RecordTap.h"
#include "OpusTransport.h"
#include "Resend.h"
#include <chrono>
#include <new>
namespace {
int64_t nowMs() {
    return std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now().time_since_epoch()).count();
}
struct Peer {
    kl::Queue<256> queue;
    kl::PlayoutBuffer playout;
    std::atomic<uint32_t> desired{0};
    std::atomic<int> channels{1}; // 2 for a stereo music session; written before `desired`
    std::atomic<int> bufferMs{0}; // written by the audio callback, read for status
    std::atomic<uint32_t> missing{0}; // concealed blocks of the session (audio callback), for the Auto transport
    std::atomic<int> buffer{0}; // kl::BufferRequest (FollowGlobal for a new session)
    kl::ChannelControl control; // per-channel fader/mute, reset when the slot's session changes
    kl::ChannelStrip strip; // vocal removal, bass/treble, reverb and echo sends; reset with the fader
    kl::PitchShifter pitch; // song key (music channels; the host rejects microphones)
    kl::PopFilter pop; // pop & wind filter (mono microphones; off for a new session until the host enables it)
    kl::FeedbackSuppressor feedback; // howl notches (mono microphones; off for a new session until the host enables it)
    kl::AutoLevel leveler; // auto level (mono microphones; off for a new session until the host sets the mode)
    std::atomic<int> duck{0}; // kl::DuckRole (music ducking): None for a new session until the host sets it
    kl::OpusReceiver opus; // Opus packets of the session (kl_desktop_push's thread only)
    std::atomic<int> format{0}; // last packet's format (kl::FormatPcm16 / FormatOpus; 0 = none yet), for status
    float decodedPeak = 0.f; // peak of the Opus audio decoded since the last kl_desktop_take_peak (push thread)
    // 0.8.5: sequence gaps of the session's packets and resend requests (kl_desktop_push's thread only).
    kl::ResendRequests resend;
    bool resendOn = false; // the sender announced RESEND (push thread)
    bool resendOpus = false; // 0.8.7: it also announced RED: Opus packets too (music waits for them)
    std::atomic<uint32_t> lost{0}, recovered{0}, late{0}; // for the signal light's cause
    uint32_t current = 0; // audio callback only
};
// Must equal protocol::MAX_MICS (checked by Mixer::new). ~420 KB per peer (queue + 640 ms playout ring + 32 KB of held Opus packets
// for the 400 ms stable reserve), so 8 peers stay ~3.4 MB with or without stereo music (blocks hold PCM16, see AudioCore.h);
// the callback only reads peers with a live session. The shared reverb adds ~108 KB, the echo 48 KB, the
// latency probe 1.8 MB on its first use (plus ~3.5 MB of FFT buffers on the host worker), the recording tap 1 MB on the first recording; each
// peer's pitch shifter keeps 48 KB of history.
constexpr unsigned MaxPeers = 8;
// A decoded Opus block into the slot's queue; its peak feeds the level meter (kl_desktop_take_peak).
bool queueDecoded(Peer& peer, const kl::Block& block) {
    for (int n = 0; n < block.count(); ++n) peer.decodedPeak = std::max(peer.decodedPeak, std::abs(block.sample(n)));
    return peer.queue.push(block);
}
struct Mixer {
    std::array<Peer, MaxPeers> peers;
    std::atomic<float> gain{1.f};
    // Requested by the dashboard; applied by the callback, which owns every PlayoutBuffer.
    std::atomic<bool> lowLatency{true};
    // Master mute from the dashboard: the callback still drains every queue and playout
    // buffer at the normal rate, so unmuting resumes live audio without a backlog.
    std::atomic<bool> muted{false};
    std::atomic<uint32_t> callbackFrames{0};
    kl::Reverb reverb; // one shared stereo reverb fed by every channel's send (audio callback only)
    kl::Echo echo; // one shared karaoke echo fed by every channel's echo send (audio callback only)
    kl::Ducker ducker; // lowers music channels while microphones are heard (audio callback only)
    kl::Ducker talker = kl::Ducker::talkover(); // 0.8.8: lowers every music channel while the MC talks (audio callback only)
    std::atomic<bool> ducking{false}, talkingOver{false}; // written by the callback, read for status
    kl::LatencyProbe probe; // measure_latency (docs/MIXER.md)
    kl::RecordTap recorder; // final mix for start_recording (1 MB on the first take)
    // Feedback analysis thread (FFT every 25 ms per channel with the switch on). Declared last:
    // destroyed (joined) first, before the peers it reads.
    kl::FeedbackWorker feedbackWorker;
};
}
extern "C" {
unsigned kl_desktop_capacity() { return MaxPeers; }
void* kl_desktop_new() {
    auto* mixer = new (std::nothrow) Mixer();
    if (mixer) mixer->feedbackWorker.start([mixer] { for (auto& peer : mixer->peers) peer.feedback.analyze(); });
    return mixer;
}
void kl_desktop_free(void* p) { delete static_cast<Mixer*>(p); }
// Only the host worker calls this (single writer of `desired`). `channels` is 2 for a session
// that negotiated stereo music (KL1 ... STEREO), otherwise 1.
void kl_desktop_peer(void* p, unsigned slot, uint32_t id, unsigned channels) {
    if (slot >= MaxPeers) return;
    auto& peer = static_cast<Mixer*>(p)->peers[slot];
    if (peer.desired.load(std::memory_order_relaxed) == id) return;
    peer.channels.store(channels == 2 ? 2 : 1, std::memory_order_relaxed);
    // A new session (or an empty slot) starts at the default fader and unmuted. Reset first:
    // the release store below makes the defaults visible to the callback with the new id.
    peer.control.resetControls();
    peer.strip.resetControls();
    peer.pitch.resetControls();
    peer.pop.resetControls();
    peer.feedback.resetControls();
    peer.leveler.resetControls();
    peer.duck.store(int(kl::DuckRole::None), std::memory_order_relaxed);
    peer.format.store(0, std::memory_order_relaxed);
    peer.buffer.store(int(kl::BufferRequest::FollowGlobal), std::memory_order_relaxed);
    peer.resendOn = peer.resendOpus = false; peer.resend.reset(id);
    peer.lost.store(0, std::memory_order_relaxed); peer.recovered.store(0, std::memory_order_relaxed);
    peer.desired.store(id, std::memory_order_release);
}
void kl_desktop_channel_gain(void* p, unsigned slot, float gain) {
    if (slot < MaxPeers) static_cast<Mixer*>(p)->peers[slot].control.setGain(gain);
}
void kl_desktop_channel_muted(void* p, unsigned slot, bool muted) {
    if (slot < MaxPeers) static_cast<Mixer*>(p)->peers[slot].control.setMuted(muted);
}
float kl_desktop_channel_gain_value(void* p, unsigned slot) {
    return slot < MaxPeers ? static_cast<Mixer*>(p)->peers[slot].control.gainValue() : 1.f;
}
bool kl_desktop_channel_muted_value(void* p, unsigned slot) {
    return slot < MaxPeers && static_cast<Mixer*>(p)->peers[slot].control.mutedValue();
}
// Per-channel DSP (any thread): bass/treble in dB (+-12), reverb and echo sends 0..1, vocal removal
// (applied to stereo sessions only).
void kl_desktop_channel_eq(void* p, unsigned slot, float bass, float treble) {
    if (slot < MaxPeers) static_cast<Mixer*>(p)->peers[slot].strip.setEq(bass, treble);
}
void kl_desktop_channel_reverb(void* p, unsigned slot, float send) {
    if (slot < MaxPeers) static_cast<Mixer*>(p)->peers[slot].strip.setReverbSend(send);
}
void kl_desktop_channel_echo(void* p, unsigned slot, float send) {
    if (slot < MaxPeers) static_cast<Mixer*>(p)->peers[slot].strip.setEchoSend(send);
}
// Music ducking role (kl::DuckRole: 0 none, 1 voice = microphone, 2 lowered = music with ducking on,
// 0.8.8: 3 talk-over = the MC's microphone, 4 music = music without ducking, lowered only by the MC).
void kl_desktop_channel_duck(void* p, unsigned slot, int role) {
    if (slot < MaxPeers) static_cast<Mixer*>(p)->peers[slot].duck.store(std::clamp(role, 0, 4), std::memory_order_relaxed);
}
int kl_desktop_channel_duck_value(void* p, unsigned slot) {
    return slot < MaxPeers ? static_cast<Mixer*>(p)->peers[slot].duck.load(std::memory_order_relaxed) : 0;
}
// True while the lowered music channels are turned down (a microphone is heard).
bool kl_desktop_ducking(void* p) { return static_cast<Mixer*>(p)->ducking.load(std::memory_order_relaxed); }
// 0.8.8: true while every music channel is turned down under the MC's microphone (talk-over).
bool kl_desktop_talking_over(void* p) { return static_cast<Mixer*>(p)->talkingOver.load(std::memory_order_relaxed); }
void kl_desktop_channel_vocal(void* p, unsigned slot, bool enabled) {
    if (slot < MaxPeers) static_cast<Mixer*>(p)->peers[slot].strip.setVocalRemoval(enabled);
}
// Song key in semitones (-6..+6, clamped). 0 = bit-exact bypass without delay.
void kl_desktop_channel_pitch(void* p, unsigned slot, int semitones) {
    if (slot < MaxPeers) static_cast<Mixer*>(p)->peers[slot].pitch.setSemitones(semitones);
}
int kl_desktop_channel_pitch_value(void* p, unsigned slot) {
    return slot < MaxPeers ? static_cast<Mixer*>(p)->peers[slot].pitch.semitonesValue() : 0;
}
// Buffer mode (docs/MIXER.md "Buffer mode"): kl::BufferRequest 0 follow the Low latency switch,
// 1 low latency, 2 stable. Other values are ignored. Applied by the next audio callback.
void kl_desktop_channel_buffer(void* p, unsigned slot, int request) {
    if (slot < MaxPeers && request >= 0 && request <= 2)
        static_cast<Mixer*>(p)->peers[slot].buffer.store(request, std::memory_order_relaxed);
}
int kl_desktop_channel_buffer_value(void* p, unsigned slot) {
    return slot < MaxPeers ? static_cast<Mixer*>(p)->peers[slot].buffer.load(std::memory_order_relaxed) : 0;
}
// Pop & wind filter (docs/MIXER.md "Pop & wind filter"): mono sessions only; crossfades 10 ms.
void kl_desktop_channel_pop_filter(void* p, unsigned slot, bool enabled) {
    if (slot < MaxPeers) static_cast<Mixer*>(p)->peers[slot].pop.setEnabled(enabled);
}
bool kl_desktop_channel_pop_filter_value(void* p, unsigned slot) {
    return slot < MaxPeers && static_cast<Mixer*>(p)->peers[slot].pop.enabledValue();
}
// Feedback suppression (docs/MIXER.md "Feedback suppression"): mono sessions only; notches
// fade out over 20 ms when turned off. Active = notches in use (engaged or releasing).
void kl_desktop_channel_feedback(void* p, unsigned slot, bool enabled) {
    if (slot < MaxPeers) static_cast<Mixer*>(p)->peers[slot].feedback.setEnabled(enabled);
}
bool kl_desktop_channel_feedback_value(void* p, unsigned slot) {
    return slot < MaxPeers && static_cast<Mixer*>(p)->peers[slot].feedback.enabledValue();
}
unsigned kl_desktop_channel_feedback_active(void* p, unsigned slot) {
    return slot < MaxPeers ? unsigned(static_cast<Mixer*>(p)->peers[slot].feedback.activeNotches()) : 0u;
}
// Auto level (docs/MIXER.md "Auto level"): 0 off, 1 light, 2 medium (others ignored); mono
// sessions only; switching on/off crossfades over 50 ms.
void kl_desktop_channel_autolevel(void* p, unsigned slot, int mode) {
    if (slot < MaxPeers) static_cast<Mixer*>(p)->peers[slot].leveler.setMode(mode);
}
int kl_desktop_channel_autolevel_value(void* p, unsigned slot) {
    return slot < MaxPeers ? static_cast<Mixer*>(p)->peers[slot].leveler.modeValue() : 0;
}
// Recording tap (docs/MIXER.md "Recording"): only the recorder thread calls start/read/stop.
void kl_desktop_record_start(void* p) { static_cast<Mixer*>(p)->recorder.start(); }
void kl_desktop_record_stop(void* p) { static_cast<Mixer*>(p)->recorder.stop(); }
// Copies up to max_frames interleaved stereo PCM16 frames; returns the count.
size_t kl_desktop_record_read(void* p, int16_t* out, size_t max_frames) {
    const int frames = static_cast<int>(std::min<size_t>(max_frames, 1u << 20));
    return static_cast<size_t>(static_cast<Mixer*>(p)->recorder.read(out, frames));
}
unsigned kl_desktop_record_dropped(void* p) { return static_cast<Mixer*>(p)->recorder.droppedFrames(); }
// 2 for a slot holding a stereo session, 1 for a mono one, 0 when empty (host worker view).
unsigned kl_desktop_channel_layout(void* p, unsigned slot) {
    if (slot >= MaxPeers) return 0;
    const auto& peer = static_cast<Mixer*>(p)->peers[slot];
    return peer.desired.load(std::memory_order_acquire) ? unsigned(peer.channels.load(std::memory_order_relaxed)) : 0u;
}
// out[5]: bass dB, treble dB, reverb send, vocal removal flag (0/1), echo send.

void kl_desktop_channel_dsp(void* p, unsigned slot, float* out) {
    if (slot >= MaxPeers) { out[0] = out[1] = out[2] = out[3] = out[4] = 0.f; return; }
    const auto& strip = static_cast<Mixer*>(p)->peers[slot].strip;
    out[0] = strip.bassValue(); out[1] = strip.trebleValue(); out[2] = strip.sendValue();
    out[3] = strip.vocalRemovalValue() ? 1.f : 0.f; out[4] = strip.echoValue();
}
// Latency probe: start (false while one runs), cancel (false when none runs), analysis on a
// non-audio thread (the host worker calls it every loop), result out[7] = phase, slot, ms,
// confidence, detections, preparation ms left, progress 0..1 (kl::LatencyProbe::Result).
bool kl_desktop_latency_start(void* p, unsigned slot) {
    return slot < MaxPeers && static_cast<Mixer*>(p)->probe.start(static_cast<int>(slot));
}
bool kl_desktop_latency_cancel(void* p) { return static_cast<Mixer*>(p)->probe.cancel(); }
void kl_desktop_latency_analyze(void* p, int64_t nowMs) { static_cast<Mixer*>(p)->probe.analyze(nowMs); }
void kl_desktop_latency_result(void* p, float* out) {
    const auto r = static_cast<Mixer*>(p)->probe.result();
    out[0] = float(r.phase); out[1] = float(r.slot); out[2] = r.ms; out[3] = r.confidence; out[4] = float(r.detections);
    out[5] = float(r.prepareLeftMs); out[6] = r.progress;
}
void kl_desktop_gain(void* p, float gain) {
    static_cast<Mixer*>(p)->gain.store(std::clamp(gain, 0.f, 2.f), std::memory_order_relaxed);
}
void kl_desktop_low_latency(void* p, bool enabled) {
    static_cast<Mixer*>(p)->lowLatency.store(enabled, std::memory_order_relaxed);
}
int kl_desktop_buffer_ms(void* p, unsigned slot) {
    return slot < MaxPeers ? static_cast<Mixer*>(p)->peers[slot].bufferMs.load(std::memory_order_relaxed) : 0;
}
void kl_desktop_mute(void* p, bool muted) {
    static_cast<Mixer*>(p)->muted.store(muted, std::memory_order_relaxed);
}
unsigned kl_desktop_callback_frames(void* p) {
    return static_cast<Mixer*>(p)->callbackFrames.load(std::memory_order_relaxed);
}
// Same thread as kl_desktop_peer. PCM packets (504 bytes mono, 984 stereo) or Opus packets
// (0.8.3; 0.8.7 format 3 with the previous packet) of the slot's session with its channel count;
// Opus is decoded here into 5 ms blocks (a gap filled from the next packet or concealed by the
// decoder; music waits a little for resent packets). False when the packet was not taken.
bool kl_desktop_push(void* p, unsigned slot, const uint8_t* bytes, size_t length) {
    if (slot >= MaxPeers || length > size_t(kl::MaxPacketBytes)) return false;
    auto& peer = static_cast<Mixer*>(p)->peers[slot];
    kl::PacketInfo info;
    if (!kl::parsePacket(bytes, static_cast<int>(length), info) ||
        info.session != peer.desired.load(std::memory_order_acquire) ||
        info.channels != peer.channels.load(std::memory_order_relaxed)) return false;
    peer.format.store(info.format, std::memory_order_relaxed);
    // 0.8.5: sequence gaps (lost / recovered); missing packets are asked for (kl_desktop_resend_request):
    // PCM, and 0.8.7 Opus from senders that resend it; blocks carried by format 3 count as recovered.
    const bool pcm = info.format == kl::FormatPcm16;
    const int64_t now = nowMs();
    peer.resend.arrived(info.session, info.sequence, pcm ? 1 : info.frames / kl::Frames, now, pcm || peer.resendOpus,
                        kl::carriedBlocks(info));
    peer.lost.store(peer.resend.lostPackets(), std::memory_order_relaxed);
    peer.recovered.store(peer.resend.recoveredPackets(), std::memory_order_relaxed);
    if (pcm) {
        kl::Block block;
        return kl::decode(bytes, static_cast<int>(length), block) && peer.queue.push(block);
    }
    peer.opus.setHold(kl::opusHoldMs(peer.resendOpus,
                                     peer.buffer.load(std::memory_order_relaxed) == int(kl::BufferRequest::Stable),
                                     peer.bufferMs.load(std::memory_order_relaxed)));
    const int held = peer.opus.held();
    bool queued = false;
    peer.opus.receive(info, now, [&](const kl::Block& block) { queued = queueDecoded(peer, block) || queued; });
    return queued || peer.opus.held() > held;
}
// Same thread as kl_desktop_push, every loop (0.8.7): Opus packets that waited long enough for a
// resent one are decoded (with concealment). True when blocks were queued.
bool kl_desktop_flush(void* p, unsigned slot) {
    if (slot >= MaxPeers) return false;
    auto& peer = static_cast<Mixer*>(p)->peers[slot];
    if (!peer.opus.held()) return false;
    bool queued = false;
    peer.opus.flush(nowMs(), [&](const kl::Block& block) { queued = queueDecoded(peer, block) || queued; });
    return queued;
}
// Same thread as kl_desktop_push: the peak of the Opus audio decoded since the previous call (the
// level meter; PCM packets are measured by the caller), then starts over.
float kl_desktop_take_peak(void* p, unsigned slot) {
    if (slot >= MaxPeers) return 0.f;
    auto& peer = static_cast<Mixer*>(p)->peers[slot];
    const float peak = peer.decodedPeak;
    peer.decodedPeak = 0.f;
    return peak;
}
// Concealed 5 ms blocks of the slot's session so far (starts over with a new session).
uint32_t kl_desktop_channel_missing(void* p, unsigned slot) {
    return slot < MaxPeers ? static_cast<Mixer*>(p)->peers[slot].missing.load(std::memory_order_relaxed) : 0;
}
// 0.8.5, kl_desktop_push's thread: the slot's sender announced RESEND (KL1 CODECS ... RESEND), so
// missing PCM packets are asked for again; [opus] (0.8.7, it also announced RED): Opus packets too.
// A new session starts without it.
void kl_desktop_set_resend(void* p, unsigned slot, bool on, bool opus) {
    if (slot >= MaxPeers) return;
    auto& peer = static_cast<Mixer*>(p)->peers[slot];
    peer.resendOn = on; peer.resendOpus = on && opus;
}
// kl_desktop_push's thread: the next resend request due for the slot (kl::ResendBytes into out), or
// 0. The caller sends it to the address the slot's audio comes from; call until 0 (retries are due
// every 20 ms, also without new packets).
size_t kl_desktop_resend_request(void* p, unsigned slot, uint8_t* out, size_t capacity) {
    if (slot >= MaxPeers || capacity < size_t(kl::ResendBytes)) return 0;
    auto& peer = static_cast<Mixer*>(p)->peers[slot];
    if (!peer.resendOn || !peer.desired.load(std::memory_order_relaxed)) return 0;
    return static_cast<size_t>(peer.resend.request(out, nowMs()));
}
// The slot's session so far (0.8.5): packets lost on the way, recovered (resent or reordered), and
// arrived too late to play, into out[0..2].
void kl_desktop_channel_link(void* p, unsigned slot, uint32_t* out) {
    if (slot >= MaxPeers) { out[0] = out[1] = out[2] = 0; return; }
    auto& peer = static_cast<Mixer*>(p)->peers[slot];
    out[0] = peer.lost.load(std::memory_order_relaxed);
    out[1] = peer.recovered.load(std::memory_order_relaxed);
    out[2] = peer.late.load(std::memory_order_relaxed);
}
// Last packet format of the slot's session: 1 PCM, 2 Opus, 3 Opus with the previous packet (0.8.7), 0 none yet.
int kl_desktop_channel_format(void* p, unsigned slot) {
    return slot < MaxPeers ? static_cast<Mixer*>(p)->peers[slot].format.load(std::memory_order_relaxed) : 0;
}
void kl_desktop_render(void* p, float* output, size_t frames, size_t channels) {
    auto& mixer = *static_cast<Mixer*>(p);
    const bool lowLatency = mixer.lowLatency.load(std::memory_order_relaxed);
    mixer.callbackFrames.store(static_cast<uint32_t>(frames), std::memory_order_relaxed);
    for (auto& peer : mixer.peers) {
        const auto id = peer.desired.load(std::memory_order_acquire);
        peer.playout.configure(kl::resolveProfile(peer.buffer.load(std::memory_order_relaxed), lowLatency));
        if (peer.current != id) {
            const int layout = peer.channels.load(std::memory_order_relaxed);
            peer.playout.reset(id, layout);
            peer.current = id; peer.control.snap(); peer.strip.snap(layout == 2); peer.pitch.snap(layout == 2);
            peer.pop.snap(layout == 2); peer.feedback.snap(layout == 2); peer.leveler.snap(layout == 2);
        }
        peer.playout.reserveForCallback(static_cast<int>(frames));
        kl::Block block;
        // Bound callback work. Never reset SPSC queue indices while live.
        for (unsigned budget = 0; budget < 256 && peer.queue.pop(block); ++budget)
            if (id && block.session == id) peer.playout.push(block);
        peer.bufferMs.store(id ? peer.playout.targetMs() : 0, std::memory_order_relaxed);
        peer.missing.store(id ? peer.playout.underruns() : 0, std::memory_order_relaxed);
        peer.late.store(id ? peer.playout.latePackets() : 0, std::memory_order_relaxed);
    }
    auto& probe = mixer.probe;
    const bool measuring = probe.block([&](int slot) { return mixer.peers[static_cast<size_t>(slot)].current; });
    const int measured = measuring ? probe.measuredSlot() : -1;
    const int ducked = probe.duckSlot();
    const float gain = mixer.muted.load(std::memory_order_relaxed) ? 0.f : mixer.gain.load(std::memory_order_relaxed);
    mixer.recorder.begin();
    std::array<int, MaxPeers> duckRoles{};
    for (unsigned n = 0; n < MaxPeers; ++n) duckRoles[n] = mixer.peers[n].duck.load(std::memory_order_relaxed);
    for (size_t frame = 0; frame < frames; ++frame) {
        // Stereo bus: a mono channel is centered (the same sample on both sides, as loud as
        // in 0.5.0); a stereo music channel keeps its left and right. Per channel: vocal
        // removal + EQ (pre-fader), fader, post-fader reverb and echo sends; microphones also pop & wind
        // filter + feedback notches before the EQ and auto level after it (docs/MIXER.md).
        float left = 0.f, right = 0.f, send = 0.f, echoSend = 0.f, voice = 0.f, mc = 0.f, probeInput = 0.f;
        const float lowered = mixer.ducker.gain(), talkover = mixer.talker.gain();
        const float duck = ducked >= 0 ? probe.duck() : 1.f;
        for (int n = 0; n < static_cast<int>(MaxPeers); ++n) {
            auto& peer = mixer.peers[static_cast<size_t>(n)];
            if (!peer.current) continue;
            float l = 0.f, r = 0.f;
            peer.playout.read(l, r);
            if (n == measured) probeInput = 0.5f * (l + r); // decoded, pre-fader
            peer.pitch.process(l, r); // bypassed (bit-exact, no delay) at 0 semitones
            // Microphones: pop & wind filter, then the feedback notches (each a bit-exact bypass while off).
            if (peer.pop.mono()) l = r = peer.feedback.process(peer.pop.process(l));
            peer.strip.process(l, r);
            if (peer.leveler.mono()) l = r = peer.leveler.process(l, peer.feedback.howling()); // auto level, pre-fader
            float g = peer.control.next();
            if (n == ducked) g *= duck;
            const int role = duckRoles[static_cast<size_t>(n)];
            g *= kl::musicDuckGain(role, lowered, talkover); // music under voices and under the MC (0.8.8)
            l *= g; r *= g;
            // Post-fader safety soft clip (pop & wind filter or auto level on).
            if (peer.pop.active()) { l = peer.pop.limit(l); r = peer.pop.limit(r); }
            else if (peer.leveler.active()) { l = peer.leveler.limit(l); r = peer.leveler.limit(r); }
            left += l; right += r;
            send += peer.strip.sendGain() * (l + r);
            echoSend += peer.strip.echoGain() * (l + r);
            if (kl::isVoiceRole(role)) voice += 0.5f * (l + r);
            if (role == int(kl::DuckRole::Talkover)) mc += 0.5f * (l + r);
        }
        mixer.ducker.process(voice);
        mixer.talker.process(mc);
        float wetL, wetR, echoL, echoR;
        mixer.reverb.process(send, wetL, wetR);
        mixer.echo.process(echoSend, echoL, echoR);
        left = (left + wetL + echoL) * gain;
        right = (right + wetR + echoR) * gain;
        if (measuring) {
            // The test signal skips the master gain/mute: measuring is an explicit request.
            const float chirp = probe.tick(probeInput);
            left += chirp; right += chirp;
        }
        left = std::clamp(left, -1.f, 1.f);
        right = std::clamp(right, -1.f, 1.f);
        mixer.recorder.push(left, right); // exactly what the device gets (its L/R pair)
        float* out = output + frame * channels;
        if (channels == 1) { out[0] = 0.5f * (left + right); continue; } // mono device: downmix
        out[0] = left; out[1] = right;
        // Surround/multichannel devices: L/R on the first pair, the centered mix on the rest
        // (0.5.0 duplicated the mono mix to every channel).
        const float center = 0.5f * (left + right);
        for (size_t channel = 2; channel < channels; ++channel) out[channel] = center;
    }
    mixer.recorder.end();
    mixer.ducking.store(mixer.ducker.ducking(), std::memory_order_relaxed);
    mixer.talkingOver.store(mixer.talker.ducking(), std::memory_order_relaxed);
}
}
