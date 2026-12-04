#pragma once
// Encrypted audio (0.9.1; docs/PROTOCOL.md "KEY: encrypted audio"). After ACCEPT the sender and the
// main device exchange X25519 public keys (KL1 KEY); both derive the session's audio key, and the
// sender seals every packet with XChaCha20-Poly1305 (Monocypher, third_party/monocypher):
//
//   KLE1 header (the KLA1 header with the magic "KLE1") | encrypted KLA1 payload | 16-byte tag
//
// The 24-byte header stays readable (routing, sequence, size checks) and is authenticated: it is
// both the nonce and the associated data. It is unique per packet under one key, because a key
// belongs to one session (fresh key pairs on both sides) and the sender numbers its packets with a
// sequence that never repeats within the session (a resend repeats the very same sealed bytes).
// Shared by the Android engine (Engine.cpp, sender and main device) and the PC (desktop/native/secure.cpp).
#include "AudioCore.h"
#include "monocypher.h"
#include <array>
#include <atomic>
#include <cstdint>
#include <cstring>

namespace kl {
constexpr int KeyBytes = 32;
constexpr int TagBytes = 16;
/** Label at the start of the key derivation (20 bytes, no terminator). */
constexpr char AudioKeyLabel[] = "KaraokeLink audio v1";
static_assert(sizeof(AudioKeyLabel) == 21, "20-byte label");

/** The X25519 public key of [secret] (32 random bytes). */
inline void publicKey(const uint8_t secret[KeyBytes], uint8_t out[KeyBytes]) {
    crypto_x25519_public_key(out, secret);
}

/**
 * The session's audio key: BLAKE2b-256 of the label, the X25519 shared secret of [secret] and
 * [theirs], the sender's and the main device's public keys and the session id (big-endian).
 * False (and [key] untouched) when [theirs] is a degenerate point (all-zero shared secret).
 */
inline bool audioKey(const uint8_t secret[KeyBytes], const uint8_t theirs[KeyBytes], const uint8_t senderPublic[KeyBytes],
                     const uint8_t hostPublic[KeyBytes], uint32_t session, uint8_t key[KeyBytes]) {
    uint8_t transcript[20 + 3 * KeyBytes + 4];
    uint8_t* shared = transcript + 20;
    crypto_x25519(shared, secret, theirs);
    uint8_t any = 0;
    for (int i = 0; i < KeyBytes; ++i) any |= shared[i];
    if (!any || !session) { crypto_wipe(transcript, sizeof(transcript)); return false; }
    std::memcpy(transcript, AudioKeyLabel, 20);
    std::memcpy(transcript + 20 + KeyBytes, senderPublic, KeyBytes);
    std::memcpy(transcript + 20 + 2 * KeyBytes, hostPublic, KeyBytes);
    put32(transcript + 20 + 3 * KeyBytes, session);
    crypto_blake2b(key, KeyBytes, transcript, sizeof(transcript));
    crypto_wipe(transcript, sizeof(transcript));
    return true;
}

/** A sealed (KLE1) packet: the magic, a full header, at least one payload byte and the tag. */
inline bool isSealed(const uint8_t* packet, int length) {
    return length > Header + TagBytes && packet[0] == 'K' && packet[1] == 'L' && packet[2] == 'E' && packet[3] == '1';
}

/**
 * Seals the KLA1 packet in [packet] (its [length] bytes) in place: KLE1 header, encrypted payload,
 * tag. [packet] must hold [length] + TagBytes bytes. Returns the sealed length, or 0 for something
 * that is not a KLA1 packet with a payload.
 */
inline int sealPacket(const uint8_t key[KeyBytes], uint8_t* packet, int length) {
    if (length <= Header || packet[0] != 'K' || packet[1] != 'L' || packet[2] != 'A' || packet[3] != '1') return 0;
    packet[2] = 'E';
    uint8_t nonce[Header];
    std::memcpy(nonce, packet, Header);
    crypto_aead_lock(packet + Header, packet + length, key, nonce, nonce, Header, packet + Header, size_t(length - Header));
    return length + TagBytes;
}

/**
 * Opens a sealed packet in place into the KLA1 packet it carries. Returns that packet's length, or
 * 0 when [packet] is not sealed or not authentic (wrong key, changed on the way): drop it then.
 */
inline int openPacket(const uint8_t key[KeyBytes], uint8_t* packet, int length) {
    if (!isSealed(packet, length)) return 0;
    const int text = length - Header - TagBytes;
    uint8_t nonce[Header];
    std::memcpy(nonce, packet, Header);
    if (crypto_aead_unlock(packet + Header, packet + Header + text, key, nonce, nonce, Header, packet + Header, size_t(text)) != 0)
        return 0;
    packet[2] = 'A';
    return length - TagBytes;
}

/**
 * The audio key of one session, installed by one thread (the app) and used by another (the network
 * worker) without locks. Relaxed word copies: a read torn by a concurrent install only fails
 * authentication (one dropped packet), it can never use a key for another session.
 */
class SessionKey {
    std::array<std::atomic<uint32_t>, KeyBytes / 4> words{};
    std::atomic<uint32_t> owner{0}; // Session the key belongs to; 0 = none.
public:
    void set(uint32_t session, const uint8_t key[KeyBytes]) {
        owner.store(0, std::memory_order_release);
        for (int i = 0; i < KeyBytes / 4; ++i) words[size_t(i)].store(get32(key + 4 * i), std::memory_order_relaxed);
        owner.store(session, std::memory_order_release);
    }
    void clear() {
        owner.store(0, std::memory_order_release);
        for (auto& word : words) word.store(0, std::memory_order_relaxed);
    }
    /** Copies the key of [session] into [key]; false without one. */
    bool get(uint32_t session, uint8_t key[KeyBytes]) const {
        if (!session || owner.load(std::memory_order_acquire) != session) return false;
        for (int i = 0; i < KeyBytes / 4; ++i) put32(key + 4 * i, words[size_t(i)].load(std::memory_order_relaxed));
        return true;
    }
    bool has(uint32_t session) const { return session && owner.load(std::memory_order_acquire) == session; }
};

/** Sender: how long a new session holds its audio back while the main device answers KL1 KEY
 *  (usually one round trip); after that it sends plain until a key arrives (older main devices). */
constexpr int KeyWaitMs = 1000;
} // namespace kl
