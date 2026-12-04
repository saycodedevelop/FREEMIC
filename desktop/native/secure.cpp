// Encrypted audio on the PC (0.9.1): the C interface of the shared PacketCrypto.h for
// desktop/src-tauri/src/secure.rs (the same code as the Android engine, Monocypher underneath).
#include "PacketCrypto.h"

extern "C" {
/** The X25519 public key of a 32-byte [secret]. */
void kl_secure_public_key(const uint8_t* secret, uint8_t* out) { kl::publicKey(secret, out); }

/** The audio key of [session] (PacketCrypto.h audioKey); 0 for a degenerate key or session 0. */
int kl_secure_audio_key(const uint8_t* secret, const uint8_t* theirs, const uint8_t* sender_public, const uint8_t* host_public,
                        uint32_t session, uint8_t* key) {
    return kl::audioKey(secret, theirs, sender_public, host_public, session, key) ? 1 : 0;
}

/** Opens a sealed (KLE1) packet in place; the KLA1 length, or 0 when it is not authentic. */
int kl_secure_open(const uint8_t* key, uint8_t* packet, int length) { return kl::openPacket(key, packet, length); }

/** Seals a KLA1 packet in place ([capacity] >= length + 16); the sealed length, or 0. For tests. */
int kl_secure_seal(const uint8_t* key, uint8_t* packet, int length, int capacity) {
    if (length + kl::TagBytes > capacity) return 0;
    return kl::sealPacket(key, packet, length);
}
}
