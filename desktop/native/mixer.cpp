#include "PlayoutBuffer.h"
#include <new>
namespace {
struct Peer {
    kl::Queue<256> queue;
    kl::PlayoutBuffer playout;
    std::atomic<uint32_t> desired{0};
    uint32_t current = 0; // audio callback only
};
// Must equal protocol::MAX_MICS (checked by Mixer::new). ~320 KB per peer (queue + playout),
// so 8 peers stay ~2.5 MB; the callback only reads peers with a live session.
constexpr unsigned MaxPeers = 8;
struct Mixer { std::array<Peer, MaxPeers> peers; std::atomic<float> gain{1.f}; };
}
extern "C" {
unsigned kl_desktop_capacity() { return MaxPeers; }
void* kl_desktop_new() { return new (std::nothrow) Mixer(); }
void kl_desktop_free(void* p) { delete static_cast<Mixer*>(p); }
void kl_desktop_peer(void* p, unsigned slot, uint32_t id) {
    if (slot < MaxPeers) static_cast<Mixer*>(p)->peers[slot].desired.store(id, std::memory_order_release);
}
void kl_desktop_gain(void* p, float gain) {
    static_cast<Mixer*>(p)->gain.store(std::clamp(gain, 0.f, 2.f), std::memory_order_relaxed);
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
    for (auto& peer : mixer.peers) {
        const auto id = peer.desired.load(std::memory_order_acquire);
        if (peer.current != id) { peer.playout.reset(id); peer.current = id; }
        peer.playout.reserveForCallback(static_cast<int>(frames));
        kl::Block block;
        // Bound callback work. Never reset SPSC queue indices while live.
        for (unsigned budget = 0; budget < 256 && peer.queue.pop(block); ++budget)
            if (id && block.session == id) peer.playout.push(block);
    }
    const float gain = mixer.gain.load(std::memory_order_relaxed);
    for (size_t frame = 0; frame < frames; ++frame) {
        float sample = 0.f;
        for (auto& peer : mixer.peers) if (peer.current) sample += peer.playout.read();
        sample = std::clamp(sample * gain, -1.f, 1.f);
        for (size_t channel = 0; channel < channels; ++channel) output[frame * channels + channel] = sample;
    }
}
}
