#include "PlayoutBuffer.h"
#include <new>
namespace {
struct Peer {
    kl::Queue<256> queue;
    kl::PlayoutBuffer playout;
    std::atomic<uint32_t> desired{0};
    std::atomic<int> bufferMs{0}; // written by the audio callback, read for status
    kl::ChannelControl control; // per-channel fader/mute, reset when the slot's session changes
    uint32_t current = 0; // audio callback only
};
// Must equal protocol::MAX_MICS (checked by Mixer::new). ~320 KB per peer (queue + playout),
// so 8 peers stay ~2.5 MB; the callback only reads peers with a live session.
constexpr unsigned MaxPeers = 8;
struct Mixer {
    std::array<Peer, MaxPeers> peers;
    std::atomic<float> gain{1.f};
    // Requested by the dashboard; applied by the callback, which owns every PlayoutBuffer.
    std::atomic<bool> lowLatency{true};
    // Master mute from the dashboard: the callback still drains every queue and playout
    // buffer at the normal rate, so unmuting resumes live audio without a backlog.
    std::atomic<bool> muted{false};
    std::atomic<uint32_t> callbackFrames{0};
};
}
extern "C" {
unsigned kl_desktop_capacity() { return MaxPeers; }
void* kl_desktop_new() { return new (std::nothrow) Mixer(); }
void kl_desktop_free(void* p) { delete static_cast<Mixer*>(p); }
// Only the host worker calls this (single writer of `desired`).
void kl_desktop_peer(void* p, unsigned slot, uint32_t id) {
    if (slot >= MaxPeers) return;
    auto& peer = static_cast<Mixer*>(p)->peers[slot];
    if (peer.desired.load(std::memory_order_relaxed) == id) return;
    // A new session (or an empty slot) starts at the default fader and unmuted. Reset first:
    // the release store below makes the defaults visible to the callback with the new id.
    peer.control.resetControls();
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
bool kl_desktop_push(void* p, unsigned slot, const uint8_t* bytes, size_t length) {
    if (slot >= MaxPeers || length != kl::PacketBytes) return false;
    auto& peer = static_cast<Mixer*>(p)->peers[slot];
    kl::Block block;
    return kl::decode(bytes, static_cast<int>(length), block) &&
        block.session == peer.desired.load(std::memory_order_acquire) && peer.queue.push(block);
}
void kl_desktop_render(void* p, float* output, size_t frames, size_t channels) {
    auto& mixer = *static_cast<Mixer*>(p);
    const bool lowLatency = mixer.lowLatency.load(std::memory_order_relaxed);
    mixer.callbackFrames.store(static_cast<uint32_t>(frames), std::memory_order_relaxed);
    for (auto& peer : mixer.peers) {
        const auto id = peer.desired.load(std::memory_order_acquire);
        peer.playout.configureLowLatency(lowLatency);
        if (peer.current != id) { peer.playout.reset(id); peer.current = id; peer.control.snap(); }
        peer.playout.reserveForCallback(static_cast<int>(frames));
        kl::Block block;
        // Bound callback work. Never reset SPSC queue indices while live.
        for (unsigned budget = 0; budget < 256 && peer.queue.pop(block); ++budget)
            if (id && block.session == id) peer.playout.push(block);
        peer.bufferMs.store(id ? peer.playout.targetMs() : 0, std::memory_order_relaxed);
    }
    const float gain = mixer.muted.load(std::memory_order_relaxed) ? 0.f : mixer.gain.load(std::memory_order_relaxed);
    for (size_t frame = 0; frame < frames; ++frame) {
        float sample = 0.f;
        for (auto& peer : mixer.peers) if (peer.current) sample += peer.playout.read() * peer.control.next();
        sample = std::clamp(sample * gain, -1.f, 1.f);
        for (size_t channel = 0; channel < channels; ++channel) output[frame * channels + channel] = sample;
    }
}
}
