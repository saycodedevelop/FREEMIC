//! Encrypted audio from Android senders (0.9.1; docs/PROTOCOL.md "KEY: encrypted audio").
//!
//! After ACCEPT a 0.9.1+ sender offers a fresh X25519 public key, `KL1 KEY <session> <base64url>`.
//! The PC answers with its own fresh public key in the same message; both sides derive the
//! session's audio key and the sender seals every packet (KLE1: the KLA1 header readable and
//! authenticated, the payload encrypted with XChaCha20-Poly1305, a 16-byte tag). The cryptography
//! is the shared C++ of the Android app (app/src/main/cpp/PacketCrypto.h, Monocypher), called
//! through desktop/native/secure.cpp, so both main devices agree byte for byte.
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine as _;

pub const KEY_BYTES: usize = 32;
/// Poly1305 tag at the end of a sealed packet.
pub const TAG_BYTES: usize = 16;
/// Unpadded base64url of a 32-byte key.
const KEY_CHARS: usize = 43;

extern "C" {
    fn kl_secure_public_key(secret: *const u8, out: *mut u8);
    fn kl_secure_audio_key(
        secret: *const u8,
        theirs: *const u8,
        sender_public: *const u8,
        host_public: *const u8,
        session: u32,
        key: *mut u8,
    ) -> i32;
    fn kl_secure_open(key: *const u8, packet: *mut u8, length: i32) -> i32;
    #[cfg(test)]
    fn kl_secure_seal(key: *const u8, packet: *mut u8, length: i32, capacity: i32) -> i32;
}

/// Overwrites secret bytes in a way the optimizer keeps.
fn wipe(bytes: &mut [u8]) {
    for byte in bytes.iter_mut() {
        // SAFETY: a valid, aligned pointer to a byte of `bytes`.
        unsafe { std::ptr::write_volatile(byte, 0) };
    }
    std::sync::atomic::compiler_fence(std::sync::atomic::Ordering::SeqCst);
}

fn public_key(secret: &[u8; KEY_BYTES]) -> [u8; KEY_BYTES] {
    let mut out = [0u8; KEY_BYTES];
    // SAFETY: both pointers address 32 valid bytes.
    unsafe { kl_secure_public_key(secret.as_ptr(), out.as_mut_ptr()) };
    out
}

/// One session's key agreement on this main device: both public keys and the audio key.
pub struct SessionKey {
    /// The sender's public key (the first `KL1 KEY` of the session counts).
    pub sender: [u8; KEY_BYTES],
    /// This side's public key, the answer to every repeat of that offer.
    pub host: [u8; KEY_BYTES],
    key: [u8; KEY_BYTES],
}
impl Drop for SessionKey {
    fn drop(&mut self) {
        wipe(&mut self.key);
    }
}
impl SessionKey {
    /// Agrees on `session`'s audio key with the sender's public key, using a fresh random secret of
    /// this side; `None` for a degenerate key (or no randomness).
    pub fn agree(session: u32, sender: [u8; KEY_BYTES]) -> Option<Self> {
        let mut secret = [0u8; KEY_BYTES];
        getrandom::getrandom(&mut secret).ok()?;
        let key = Self::agree_with(session, sender, &secret);
        wipe(&mut secret);
        key
    }
    fn agree_with(session: u32, sender: [u8; KEY_BYTES], secret: &[u8; KEY_BYTES]) -> Option<Self> {
        let host = public_key(secret);
        let mut key = [0u8; KEY_BYTES];
        // SAFETY: every pointer addresses 32 valid bytes.
        let ok = unsafe {
            kl_secure_audio_key(
                secret.as_ptr(),
                sender.as_ptr(),
                sender.as_ptr(),
                host.as_ptr(),
                session,
                key.as_mut_ptr(),
            )
        } == 1;
        ok.then_some(Self { sender, host, key })
    }
    /// Opens a sealed packet in place; the length of the KLA1 packet it carries, or `None` when it
    /// is not authentic (wrong session or key, changed on the way).
    pub fn open(&self, packet: &mut [u8]) -> Option<usize> {
        let length = i32::try_from(packet.len()).ok()?;
        // SAFETY: the key is 32 bytes; the packet pointer addresses `length` writable bytes.
        let plain = unsafe { kl_secure_open(self.key.as_ptr(), packet.as_mut_ptr(), length) };
        usize::try_from(plain).ok().filter(|&n| n > 0)
    }
}

/// A sealed (KLE1) audio packet: the magic, a header, at least one payload byte and the tag.
pub fn is_sealed(packet: &[u8]) -> bool {
    packet.len() > 24 + TAG_BYTES && &packet[..4] == b"KLE1"
}

/// `KL1 KEY <session> <base64url(public key)>`, the offer and its answer.
pub fn key_message(session: u32, public: &[u8; KEY_BYTES]) -> String {
    format!("KL1 KEY {session} {}", URL_SAFE_NO_PAD.encode(public))
}

/// The public key of `KL1 KEY <session> <key>` (exactly 4 parts, 32 bytes) for `session`.
pub fn parse_key(parts: &[&str], session: u32) -> Option<[u8; KEY_BYTES]> {
    if parts.len() != 4
        || parts[0] != "KL1"
        || parts[1] != "KEY"
        || parts[2].parse::<u32>().ok()? != session
    {
        return None;
    }
    if parts[3].len() != KEY_CHARS {
        return None;
    }
    URL_SAFE_NO_PAD.decode(parts[3]).ok()?.try_into().ok()
}

/// Tests: the sender's side of the agreement, as a 0.9.1 Android sender does it (PacketCrypto.h).
#[cfg(test)]
pub struct TestSender {
    secret: [u8; KEY_BYTES],
    pub public: [u8; KEY_BYTES],
}
#[cfg(test)]
impl TestSender {
    pub fn new(first: u8) -> Self {
        let secret = std::array::from_fn(|i| first.wrapping_add(i as u8));
        Self {
            secret,
            public: public_key(&secret),
        }
    }
    pub fn offer(&self, session: u32) -> String {
        key_message(session, &self.public)
    }
    /// The audio key once `answer` (this PC's `KL1 KEY`) arrived.
    pub fn key(&self, answer: &str, session: u32) -> [u8; KEY_BYTES] {
        let parts: Vec<_> = answer.split(' ').collect();
        let host = parse_key(&parts, session).expect("a KEY answer");
        let mut key = [0u8; KEY_BYTES];
        // SAFETY: every pointer addresses 32 valid bytes.
        let ok = unsafe {
            kl_secure_audio_key(
                self.secret.as_ptr(),
                host.as_ptr(),
                self.public.as_ptr(),
                host.as_ptr(),
                session,
                key.as_mut_ptr(),
            )
        };
        assert_eq!(ok, 1);
        key
    }
    /// `packet` (KLA1) sealed with `key`.
    pub fn seal(key: &[u8; KEY_BYTES], packet: &[u8]) -> Vec<u8> {
        let mut out = packet.to_vec();
        out.resize(packet.len() + TAG_BYTES, 0);
        // SAFETY: the key is 32 bytes; `out` holds the packet and room for the tag.
        let n = unsafe {
            kl_secure_seal(
                key.as_ptr(),
                out.as_mut_ptr(),
                packet.len() as i32,
                out.len() as i32,
            )
        };
        assert_eq!(n as usize, packet.len() + TAG_BYTES);
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // tests/packet_crypto_test.cpp (from libsodium): sender secret 1..32, PC secret 101..132.
    const SENDER_PUBLIC: [u8; 32] = [
        0x07, 0xa3, 0x7c, 0xbc, 0x14, 0x20, 0x93, 0xc8, 0xb7, 0x55, 0xdc, 0x1b, 0x10, 0xe8, 0x6c,
        0xb4, 0x26, 0x37, 0x4a, 0xd1, 0x6a, 0xa8, 0x53, 0xed, 0x0b, 0xdf, 0xc0, 0xb2, 0xb8, 0x6d,
        0x1c, 0x7c,
    ];
    const HOST_PUBLIC: [u8; 32] = [
        0x57, 0x14, 0x76, 0x9d, 0x11, 0x6b, 0xf7, 0x64, 0x36, 0xae, 0x74, 0xbc, 0x79, 0x3d, 0x2c,
        0x30, 0xad, 0x19, 0x03, 0xc5, 0x9a, 0xc5, 0x27, 0x38, 0x05, 0xc7, 0xe2, 0x69, 0x8b, 0x41,
        0x0c, 0x36,
    ];
    /// A 10-byte Opus packet of session 0x12345678 sealed by libsodium with that session's key.
    const OPUS_SEALED: [u8; 50] = [
        0x4b, 0x4c, 0x45, 0x31, 0x12, 0x34, 0x56, 0x78, 0x00, 0x00, 0x00, 0x07, 0x00, 0x00, 0x06,
        0x90, 0x00, 0x00, 0xbb, 0x80, 0x00, 0xf0, 0x01, 0x02, 0xe1, 0x20, 0xf7, 0xc3, 0x81, 0x3f,
        0x51, 0xef, 0xdb, 0x8c, 0x53, 0x78, 0xab, 0xef, 0x44, 0x4d, 0x9d, 0x98, 0x32, 0xca, 0x5b,
        0x02, 0x01, 0x6c, 0x23, 0x72,
    ];
    const SESSION: u32 = 0x1234_5678;

    fn secret(first: u8) -> [u8; 32] {
        std::array::from_fn(|i| first + i as u8)
    }
    fn mono_packet(session: u32, sequence: u32) -> Vec<u8> {
        let mut p = Vec::with_capacity(504 + TAG_BYTES);
        p.extend_from_slice(b"KLA1");
        p.extend_from_slice(&session.to_be_bytes());
        p.extend_from_slice(&sequence.to_be_bytes());
        p.extend_from_slice(&(sequence * 240).to_be_bytes());
        p.extend_from_slice(&48_000u32.to_be_bytes());
        p.extend_from_slice(&240u16.to_be_bytes());
        p.extend_from_slice(&[1, 1]);
        p.extend((0..480).map(|i| (i * 13) as u8));
        p
    }

    #[test]
    fn the_pc_agrees_with_libsodium_and_opens_its_packet() {
        let key = SessionKey::agree_with(SESSION, SENDER_PUBLIC, &secret(101)).unwrap();
        assert_eq!(key.host, HOST_PUBLIC);
        assert_eq!(public_key(&secret(1)), SENDER_PUBLIC);
        let mut packet = OPUS_SEALED;
        assert!(is_sealed(&packet));
        assert_eq!(key.open(&mut packet), Some(34));
        assert_eq!(&packet[..4], b"KLA1");
        assert_eq!(&packet[24..34], &[0xfc, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    }

    #[test]
    fn a_sender_and_the_pc_agree_and_only_the_sessions_key_opens_its_packets() {
        let sender = TestSender::new(7);
        let pc = SessionKey::agree(SESSION, sender.public).unwrap();
        let key = sender.key(&key_message(SESSION, &pc.host), SESSION);
        let plain = mono_packet(SESSION, 3);
        let sealed = TestSender::seal(&key, &plain);
        assert!(is_sealed(&sealed) && !is_sealed(&plain));
        assert_eq!(&sealed[4..24], &plain[4..24], "the header stays readable");
        let mut opened = sealed.clone();
        assert_eq!(pc.open(&mut opened), Some(504));
        assert_eq!(&opened[..504], &plain[..]);
        // Changed on the way (header, payload or tag), or another session's key: refused.
        for at in [5, 9, 23, 30, sealed.len() - 1] {
            let mut bad = sealed.clone();
            bad[at] ^= 1;
            assert_eq!(pc.open(&mut bad), None, "byte {at}");
        }
        let other = SessionKey::agree(SESSION, sender.public).unwrap();
        assert_ne!(other.host, pc.host, "a fresh secret per agreement");
        assert_eq!(other.open(&mut sealed.clone()), None);
        let mut plain_copy = plain.clone();
        assert_eq!(
            pc.open(&mut plain_copy),
            None,
            "a plain packet is not sealed"
        );
        // Degenerate public keys are refused.
        assert!(SessionKey::agree(SESSION, [0; 32]).is_none());
        assert!(SessionKey::agree(0, sender.public).is_none());
    }

    #[test]
    fn key_messages_round_trip_and_malformed_ones_are_ignored() {
        let message = key_message(SESSION, &SENDER_PUBLIC);
        assert_eq!(
            message,
            "KL1 KEY 305419896 B6N8vBQgk8i3VdwbEOhstCY3StFqqFPtC9_AsrhtHHw"
        );
        let parts: Vec<_> = message.split(' ').collect();
        assert_eq!(parse_key(&parts, SESSION), Some(SENDER_PUBLIC));
        assert_eq!(parse_key(&parts, SESSION + 1), None);
        for bad in [
            "KL1 KEY 305419896",
            "KL1 KEY 305419896 B6N8vBQgk8i3VdwbEOhstCY3StFqqFPtC9_AsrhtHHw X",
            "KL1 KEY 305419896 B6N8vBQgk8i3VdwbEOhstCY3StFqqFPtC9_AsrhtHH",
            "KL1 KEY 305419896 B6N8vBQgk8i3VdwbEOhstCY3StFqqFPtC9_AsrhtHHw=",
            "KL1 KEY 305419896 B6N8vBQgk8i3VdwbEOhstCY3StFqqFPtC9/AsrhtHHw",
            "KL1 KEYS 305419896 B6N8vBQgk8i3VdwbEOhstCY3StFqqFPtC9_AsrhtHHw",
        ] {
            let parts: Vec<_> = bad.split(' ').collect();
            assert_eq!(parse_key(&parts, SESSION), None, "{bad}");
        }
    }
}
