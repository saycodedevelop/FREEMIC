// Encrypted audio (0.9.1, PacketCrypto.h): the key agreement and packet sealing against vectors from
// an independent implementation (libsodium X25519 and XChaCha20-Poly1305, Python's BLAKE2b), round
// trips of every packet kind, tampering, the lock-free key holder, resend of sealed packets, and the
// cost per packet.
#include "PacketCrypto.h"
#include "Resend.h"
#include <cassert>
#include <chrono>
#include <iostream>
#include <vector>
using namespace kl;

// scratchpad crypto_vectors.py: sender secret = 1..32, main device secret = 101..132, session 0x12345678.
static const uint8_t SenderPublic[32] = {0x07,0xa3,0x7c,0xbc,0x14,0x20,0x93,0xc8,0xb7,0x55,0xdc,0x1b,0x10,0xe8,0x6c,0xb4,0x26,0x37,0x4a,0xd1,0x6a,0xa8,0x53,0xed,0x0b,0xdf,0xc0,0xb2,0xb8,0x6d,0x1c,0x7c};
static const uint8_t HostPublic[32] = {0x57,0x14,0x76,0x9d,0x11,0x6b,0xf7,0x64,0x36,0xae,0x74,0xbc,0x79,0x3d,0x2c,0x30,0xad,0x19,0x03,0xc5,0x9a,0xc5,0x27,0x38,0x05,0xc7,0xe2,0x69,0x8b,0x41,0x0c,0x36};
static const uint8_t AudioKey[32] = {0x91,0xa9,0x4b,0x73,0xc8,0x93,0xa3,0x5c,0x02,0x95,0x64,0xba,0x5e,0xfb,0x26,0x1f,0xf2,0xb3,0x99,0xc8,0x3c,0x81,0x55,0xce,0x26,0xeb,0x8f,0xaf,0x18,0xbe,0x9b,0x4e};
// A 10-byte Opus packet (sequence 7) sealed with AudioKey.
static const uint8_t OpusSealed[50] = {0x4b,0x4c,0x45,0x31,0x12,0x34,0x56,0x78,0x00,0x00,0x00,0x07,0x00,0x00,0x06,0x90,0x00,0x00,0xbb,0x80,0x00,0xf0,0x01,0x02,0xe1,0x20,0xf7,0xc3,0x81,0x3f,0x51,0xef,0xdb,0x8c,0x53,0x78,0xab,0xef,0x44,0x4d,0x9d,0x98,0x32,0xca,0x5b,0x02,0x01,0x6c,0x23,0x72};
// BLAKE2b-256 of a sealed mono PCM packet (sequence 8, sample bytes (i * 7 + 3) & 255).
static const uint8_t PcmSealedHash[32] = {0x60,0x96,0xa9,0xf2,0x11,0x38,0x03,0xff,0xbd,0xa8,0xda,0x0e,0xd1,0x26,0x0b,0xd2,0xa1,0x77,0x2c,0xaf,0x41,0xc6,0xf7,0xad,0x02,0x64,0xf9,0x0c,0xcf,0xe9,0x1d,0xa2};
static constexpr uint32_t Session = 0x12345678;

static void secrets(uint8_t sender[32], uint8_t host[32]) {
    for (int i = 0; i < 32; ++i) { sender[i] = uint8_t(1 + i); host[i] = uint8_t(101 + i); }
}
/** A KLA1 header like the sender writes it; [frames] 240 or 480, [format] 1/2/3. */
static std::vector<uint8_t> packet(uint32_t sequence, int format, int payload, int channels = 1) {
    std::vector<uint8_t> p(size_t(Header + payload + TagBytes));
    p[0] = 'K'; p[1] = 'L'; p[2] = 'A'; p[3] = '1';
    put32(&p[4], Session); put32(&p[8], sequence); put32(&p[12], sequence * Frames);
    put32(&p[16], Rate); put16(&p[20], Frames); p[22] = uint8_t(channels); p[23] = uint8_t(format);
    p.resize(size_t(Header + payload));
    return p;
}

static void keysMatchLibsodium() {
    uint8_t sender[32], host[32], senderPublic[32], hostPublic[32];
    secrets(sender, host);
    publicKey(sender, senderPublic); publicKey(host, hostPublic);
    assert(std::memcmp(senderPublic, SenderPublic, 32) == 0);
    assert(std::memcmp(hostPublic, HostPublic, 32) == 0);
    // Both ends derive the same key from their own secret and the other's public key.
    uint8_t onSender[32], onHost[32];
    assert(audioKey(sender, hostPublic, senderPublic, hostPublic, Session, onSender));
    assert(audioKey(host, senderPublic, senderPublic, hostPublic, Session, onHost));
    assert(std::memcmp(onSender, AudioKey, 32) == 0 && std::memcmp(onHost, AudioKey, 32) == 0);
    // Another session, or the public keys in the other order, give another key.
    uint8_t other[32];
    assert(audioKey(sender, hostPublic, senderPublic, hostPublic, Session + 1, other) && std::memcmp(other, AudioKey, 32) != 0);
    assert(audioKey(sender, hostPublic, hostPublic, senderPublic, Session, other) && std::memcmp(other, AudioKey, 32) != 0);
    // Degenerate public keys (all-zero shared secret) and session 0 are refused; the key is untouched.
    uint8_t zero[32] = {}, untouched[32];
    std::memset(untouched, 0x5a, 32);
    assert(!audioKey(sender, zero, senderPublic, zero, Session, untouched));
    uint8_t one[32] = {1};
    assert(!audioKey(sender, one, senderPublic, one, Session, untouched));
    assert(!audioKey(sender, hostPublic, senderPublic, hostPublic, 0, untouched));
    for (uint8_t b : untouched) assert(b == 0x5a);
}

static void sealingMatchesLibsodium() {
    auto opus = packet(7, 2, 10);
    const uint8_t data[10] = {0xfc, 1, 2, 3, 4, 5, 6, 7, 8, 9};
    std::memcpy(&opus[Header], data, 10);
    opus.resize(opus.size() + TagBytes);
    assert(sealPacket(AudioKey, opus.data(), Header + 10) == int(sizeof(OpusSealed)));
    assert(std::memcmp(opus.data(), OpusSealed, sizeof(OpusSealed)) == 0);
    auto pcm = packet(8, 1, 480);
    for (int i = 0; i < 480; ++i) pcm[size_t(Header + i)] = uint8_t((i * 7 + 3) & 255);
    pcm.resize(pcm.size() + TagBytes);
    assert(sealPacket(AudioKey, pcm.data(), PacketBytes) == PacketBytes + TagBytes);
    uint8_t hash[32];
    crypto_blake2b(hash, 32, pcm.data(), pcm.size());
    assert(std::memcmp(hash, PcmSealedHash, 32) == 0);
    // And libsodium's sealed packet opens here.
    uint8_t copy[sizeof(OpusSealed)];
    std::memcpy(copy, OpusSealed, sizeof(copy));
    assert(openPacket(AudioKey, copy, int(sizeof(copy))) == Header + 10);
    assert(copy[2] == 'A' && std::memcmp(copy + Header, data, 10) == 0);
}

static void everyPacketKindRoundTrips() {
    struct Kind { int format, payload, channels; };
    for (Kind kind : {Kind{1, 480, 1}, Kind{1, 960, 2}, Kind{2, 1, 1}, Kind{2, 1000, 2}, Kind{3, 3, 1}, Kind{3, 2002, 2}}) {
        auto p = packet(42, kind.format, kind.payload, kind.channels);
        for (size_t i = Header; i < p.size(); ++i) p[i] = uint8_t(i * 31);
        const auto plain = p;
        const int length = int(p.size());
        p.resize(p.size() + TagBytes);
        assert(sealPacket(AudioKey, p.data(), length) == length + TagBytes);
        assert(isSealed(p.data(), int(p.size())) && !isSealed(plain.data(), length));
        assert(std::memcmp(p.data() + 4, plain.data() + 4, Header - 4) == 0); // header readable
        assert(std::memcmp(p.data() + Header, plain.data() + Header, size_t(length - Header)) != 0 || length - Header < 4);
        assert(openPacket(AudioKey, p.data(), int(p.size())) == length);
        assert(std::memcmp(p.data(), plain.data(), size_t(length)) == 0);
    }
    // The largest sealed packet fits the receive buffers and the resend history.
    static_assert(Header + 2 + 2 * 1000 + TagBytes <= ResendHistory::MaxBytes, "sealed Opus with the previous packet");
}

static void tamperingAndWrongKeysAreRefused() {
    auto base = packet(9, 1, 480);
    base.resize(base.size() + TagBytes);
    assert(sealPacket(AudioKey, base.data(), PacketBytes) == PacketBytes + TagBytes);
    const int sealed = PacketBytes + TagBytes;
    for (int at : {4, 8, 12, 22, 23, Header, Header + 200, sealed - 1}) { // session, sequence, timestamp, layout, payload, tag
        auto p = base;
        p[size_t(at)] ^= 1;
        assert(openPacket(AudioKey, p.data(), sealed) == 0);
    }
    uint8_t wrong[32];
    std::memcpy(wrong, AudioKey, 32); wrong[31] ^= 0x80;
    auto p = base;
    assert(openPacket(wrong, p.data(), sealed) == 0);
    assert(openPacket(AudioKey, p.data(), sealed - 1) == 0); // cut short
    assert(openPacket(AudioKey, p.data(), Header + TagBytes) == 0); // no payload
    auto plain = packet(9, 1, 480);
    assert(openPacket(AudioKey, plain.data(), PacketBytes) == 0); // a plain KLA1 packet is not sealed
    assert(sealPacket(AudioKey, p.data(), sealed) == 0); // already sealed: not sealed twice
    p = base;
    assert(openPacket(AudioKey, p.data(), sealed) == PacketBytes); // the untouched copy still opens
}

static void sessionKeyHolder() {
    SessionKey holder;
    uint8_t out[32];
    assert(!holder.get(Session, out) && !holder.has(Session) && !holder.get(0, out));
    holder.set(Session, AudioKey);
    assert(holder.has(Session) && !holder.has(Session + 1) && !holder.get(Session + 1, out));
    assert(holder.get(Session, out) && std::memcmp(out, AudioKey, 32) == 0);
    holder.clear();
    assert(!holder.get(Session, out));
    holder.set(0, AudioKey); // session 0 is never valid
    assert(!holder.get(0, out));
}

static void resendRepeatsTheSealedBytes() {
    ResendHistory history;
    history.reset(Session);
    std::vector<std::vector<uint8_t>> sent;
    for (uint32_t sequence = 100; sequence < 110; ++sequence) {
        auto p = packet(sequence, 1, 480);
        p.resize(p.size() + TagBytes);
        const int length = sealPacket(AudioKey, p.data(), PacketBytes);
        history.sent(get32(p.data() + 8), p.data(), length);
        p.resize(size_t(length));
        sent.push_back(p);
    }
    uint8_t request[ResendBytes];
    assert(encodeResend(request, Session, 103, 0b10) == ResendBytes); // 103 and 105
    std::vector<std::vector<uint8_t>> resent;
    history.answer(request, ResendBytes, [&](const uint8_t* bytes, int length) { resent.emplace_back(bytes, bytes + length); });
    assert(resent.size() == 2 && resent[0] == sent[3] && resent[1] == sent[5]);
    for (auto& p : resent) assert(openPacket(AudioKey, p.data(), int(p.size())) == PacketBytes);
}

static void costPerPacket() {
    auto mono = packet(1, 1, 480);
    auto stereo = packet(1, 1, 960, 2);
    mono.resize(mono.size() + TagBytes); stereo.resize(stereo.size() + TagBytes);
    constexpr int Rounds = 4000;
    const auto start = std::chrono::steady_clock::now();
    for (int i = 0; i < Rounds; ++i) {
        put32(&mono[8], uint32_t(i)); put32(&stereo[8], uint32_t(i));
        mono[2] = 'A'; stereo[2] = 'A';
        const int a = sealPacket(AudioKey, mono.data(), PacketBytes), b = sealPacket(AudioKey, stereo.data(), StereoPacketBytes);
        assert(openPacket(AudioKey, mono.data(), a) == PacketBytes && openPacket(AudioKey, stereo.data(), b) == StereoPacketBytes);
    }
    const double us = std::chrono::duration<double, std::micro>(std::chrono::steady_clock::now() - start).count() / Rounds;
    std::cout << "seal + open of a mono and a stereo packet: " << us << " us (a packet lasts 5000 us)\n";
    // Generous for sanitizer builds and shared CI machines; a phone needs a few microseconds.
    assert(us < 500);
}

int main() {
    keysMatchLibsodium();
    sealingMatchesLibsodium();
    everyPacketKindRoundTrips();
    tamperingAndWrongKeysAreRefused();
    sessionKeyHolder();
    resendRepeatsTheSealedBytes();
    costPerPacket();
    std::cout << "Key agreement and sealing match libsodium, every packet kind round trips, tampering and wrong keys are "
                 "refused, the key holder, resend of sealed packets and the cost per packet passed\n";
}
