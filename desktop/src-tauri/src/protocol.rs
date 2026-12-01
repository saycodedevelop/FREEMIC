use crate::devices::{self, Hello};
use std::net::SocketAddr;
use std::time::{Duration, Instant};
/// Total microphones (Android + browser) sharing one host. Kept small on purpose:
/// every microphone adds a 48 kHz stream to the Wi-Fi, which raises congestion and delay.
pub const MAX_MICS: usize = 8;
/// Mono KLA1 packet (24-byte header + 240 PCM16 samples): microphones and mono music.
pub const MONO_PACKET: usize = 504;
/// Stereo KLA1 packet (24 + 240 interleaved L/R PCM16 frames): only for music sessions that
/// asked for `STEREO` in their CONNECT and got it back in ACCEPT.
pub const STEREO_PACKET: usize = 984;
/// What a channel carries. `KL1 CONNECT <nonce>` is a microphone (unchanged since 0.4);
/// `KL1 CONNECT <nonce> MUSIC` is an Android music/instrument sender (0.5+), and
/// `KL1 CONNECT <nonce> MUSIC STEREO` the same in stereo (0.6+, docs/PROTOCOL.md).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    Mic,
    Music,
}
impl Kind {
    pub fn as_str(self) -> &'static str {
        match self {
            Kind::Mic => "mic",
            Kind::Music => "music",
        }
    }
}
pub struct Peer {
    pub id: u32,
    pub address: SocketAddr,
    pub kind: Kind,
    /// Negotiated stereo music: sends 984-byte packets only.
    pub stereo: bool,
    nonce: String,
    seen: Instant,
}
#[derive(Default)]
pub struct Sessions {
    pub peers: [Option<Peer>; MAX_MICS],
    /// `KL1 HELLO` received since the last [`Sessions::take_hellos`]: slot, session, hello.
    hellos: Vec<(usize, u32, Hello)>,
    /// `KL1 SET` from microphone senders since the last [`Sessions::take_set_requests`]:
    /// slot, session, request id, changes (docs/PROTOCOL.md "STATE / SET").
    set_requests: Vec<(usize, u32, u32, crate::sync::Changes)>,
}
impl Sessions {
    pub fn expire(&mut self, now: Instant) {
        for peer in &mut self.peers {
            if peer
                .as_ref()
                .is_some_and(|p| now.duration_since(p.seen) > Duration::from_secs(4))
            {
                *peer = None;
            }
        }
    }
    pub fn receive(&mut self, message: &str, source: SocketAddr, now: Instant) -> Option<String> {
        self.expire(now);
        let parts: Vec<_> = message.split(' ').collect();
        if parts.len() < 3 || parts[0] != "KL1" {
            return None;
        }
        // STEREO is only ever answered to a sender that asked for it: 0.5.0 senders parse
        // exactly `KL1 ACCEPT <nonce> <id>` and never send the 5-part CONNECT.
        let (kind, stereo) = match (parts[1], parts.len(), parts.get(3), parts.get(4)) {
            ("CONNECT", 3, _, _) => (Some(Kind::Mic), false),
            ("CONNECT", 4, Some(&"MUSIC"), _) => (Some(Kind::Music), false),
            ("CONNECT", 5, Some(&"MUSIC"), Some(&"STEREO")) => (Some(Kind::Music), true),
            _ => (None, false),
        };
        if let Some(kind) = kind.filter(|_| (1..=32).contains(&parts[2].len())) {
            // A retry (same source, nonce, kind and layout) gets the same session back.
            let existing = self.peers.iter().position(|p| {
                p.as_ref().is_some_and(|p| {
                    p.address == source
                        && p.nonce == parts[2]
                        && p.kind == kind
                        && p.stereo == stereo
                })
            });
            let slot = existing.or_else(|| self.peers.iter().position(Option::is_none));
            let Some(slot) = slot else {
                return Some(format!("KL1 FULL {}", parts[2]));
            };
            if self.peers[slot].is_none() {
                let id = loop {
                    let mut bytes = [0u8; 4];
                    getrandom::getrandom(&mut bytes).ok()?;
                    let id = u32::from_ne_bytes(bytes) & 0x7fff_ffff;
                    if id != 0 && !self.peers.iter().flatten().any(|p| p.id == id) {
                        break id;
                    }
                };
                self.peers[slot] = Some(Peer {
                    id,
                    address: source,
                    kind,
                    stereo,
                    nonce: parts[2].into(),
                    seen: now,
                });
            }
            let peer = self.peers[slot].as_mut()?;
            peer.seen = now;
            let layout = if peer.stereo { " STEREO" } else { "" };
            return Some(format!("KL1 ACCEPT {} {}{layout}", peer.nonce, peer.id));
        }
        if parts[1] == "HELLO" {
            // `KL1 HELLO <id> <deviceId> <base64url(name)>` (0.6+, after ACCEPT). No reply;
            // 0.5 hosts ignore it like any unknown word (see the PING/BYE branch below).
            let (id, hello) = devices::parse_hello(&parts)?;
            let slot = self.peers.iter().position(|p| {
                p.as_ref()
                    .is_some_and(|p| p.id == id && p.address == source)
            })?;
            if self.hellos.len() < 4 * MAX_MICS {
                self.hellos.push((slot, id, hello));
            }
            return None;
        }
        let id: u32 = parts[2].parse().ok()?;
        let slot = self.peers.iter().position(|p| {
            p.as_ref()
                .is_some_and(|p| p.id == id && p.address == source)
        })?;
        if parts[1] == "PING" && parts.len() == 4 && parts[3].len() < 24 {
            self.peers[slot].as_mut()?.seen = now;
            Some(format!("KL1 PONG {id} {}", parts[3]))
        } else if parts[1] == "SET" {
            // Shared channel settings (0.7.5+ microphones; 0.7.4 hosts drop it below: neither
            // PING nor BYE).
            let music = self.peers[slot].as_ref()?.kind == Kind::Music;
            if let Some((_, request, changes)) = crate::sync::parse_set(&parts) {
                if !music && self.set_requests.len() < 4 * MAX_MICS {
                    self.set_requests.push((slot, id, request, changes));
                }
            }
            None
        } else {
            if parts[1] == "BYE" && parts.len() == 3 {
                self.peers[slot] = None;
            }
            None
        }
    }
    /// Hellos received since the previous call (the host worker applies them).
    pub fn take_hellos(&mut self) -> Vec<(usize, u32, Hello)> {
        std::mem::take(&mut self.hellos)
    }
    /// MUTED reports received since the previous call, oldest first.
    pub fn take_set_requests(&mut self) -> Vec<(usize, u32, u32, crate::sync::Changes)> {
        std::mem::take(&mut self.set_requests)
    }
    /// Slot of a live session for an audio packet from `source`: 504 bytes for mono sessions,
    /// 984 bytes only for sessions that negotiated stereo.
    pub fn audio_slot(&self, packet: &[u8], source: SocketAddr) -> Option<usize> {
        if packet.len() != MONO_PACKET && packet.len() != STEREO_PACKET {
            return None;
        }
        let id = u32::from_be_bytes(packet[4..8].try_into().ok()?);
        let expected = |stereo: bool| if stereo { STEREO_PACKET } else { MONO_PACKET };
        self.peers.iter().position(|p| {
            p.as_ref().is_some_and(|p| {
                p.id == id && p.address.ip() == source.ip() && packet.len() == expected(p.stereo)
            })
        })
    }
}
/// Host -> sender during a latency measurement (docs/PROTOCOL.md): `ON` asks the sender to
/// send its raw microphone (no gain, gate, EQ, echo or reverb) until `OFF` or 20 s after the
/// last `ON`. Senders that predate it ignore the unknown word.
pub fn measure_message(id: u32, on: bool) -> String {
    format!("KL1 MEASURE {id} {}", if on { "ON" } else { "OFF" })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn measure_message_format_and_hosts_ignore_it() {
        assert_eq!(measure_message(42, true), "KL1 MEASURE 42 ON");
        assert_eq!(measure_message(7, false), "KL1 MEASURE 7 OFF");
        let mut s = Sessions::default();
        let phone = address(45000);
        let accept = s.receive("KL1 CONNECT n1", phone, Instant::now()).unwrap();
        let id: u32 = accept.split(' ').nth(3).unwrap().parse().unwrap();
        // A MEASURE echoed back to a host is not a session command: no reply, no change.
        assert_eq!(
            s.receive(&measure_message(id, true), phone, Instant::now()),
            None
        );
        assert!(s.peers.iter().flatten().any(|p| p.id == id));
    }
    fn address(port: u16) -> SocketAddr {
        SocketAddr::from(([127, 0, 0, 1], port))
    }
    #[test]
    fn set_is_taken_only_from_the_microphones_own_address() {
        use crate::sync::Changes;
        let mut s = Sessions::default();
        let now = Instant::now();
        s.receive("KL1 CONNECT m", address(1), now);
        s.receive("KL1 CONNECT s MUSIC", address(2), now);
        let mic = s.peers[0].as_ref().unwrap().id;
        let music = s.peers[1].as_ref().unwrap().id;
        for (message, source) in [
            (format!("KL1 SET {mic} 1 muted=1"), address(1)),
            (format!("KL1 SET {mic} 1 muted=1"), address(9)), // spoofed
            (format!("KL1 SET {music} 1 gain=1.00"), address(2)), // music does not share
            (format!("KL1 SET {mic} 2 muted=on"), address(1)),
            (format!("KL1 SET {mic} 3 gain=0.50"), address(1)),
        ] {
            assert_eq!(s.receive(&message, source, now), None, "{message}");
        }
        let muted = Changes {
            muted: Some(true),
            ..Changes::default()
        };
        let gain = Changes {
            gain: Some(0.5),
            ..Changes::default()
        };
        assert_eq!(
            s.take_set_requests(),
            vec![(0, mic, 1, muted), (0, mic, 3, gain)]
        );
        assert!(s.take_set_requests().is_empty());
        assert_eq!(s.peers.iter().flatten().count(), 2);
        // A STATE echoed to a host is not a session command either.
        let state = crate::sync::state_message(mic, 1, 0, crate::sync::SharedState::default());
        assert_eq!(s.receive(&state, address(1), now), None);
        // Bounded while nobody drains it.
        for _ in 0..100 {
            s.receive(&format!("KL1 SET {mic} 0"), address(1), now);
        }
        assert_eq!(s.take_set_requests().len(), 4 * MAX_MICS);
    }
    #[test]
    fn retry_capacity_bye_and_timeout_match_android() {
        let mut s = Sessions::default();
        let now = Instant::now();
        let first = s.receive("KL1 CONNECT a", address(1), now).unwrap();
        assert_eq!(Some(first), s.receive("KL1 CONNECT a", address(1), now));
        for port in 2..=MAX_MICS as u16 {
            let reply = s.receive(&format!("KL1 CONNECT n{port}"), address(port), now);
            assert!(reply.unwrap().starts_with("KL1 ACCEPT "));
        }
        assert_eq!(
            s.receive("KL1 CONNECT ninth", address(99), now),
            Some("KL1 FULL ninth".into())
        );
        let id = s.peers[0].as_ref().unwrap().id;
        let ping = format!("KL1 PING {id} 100");
        assert_eq!(s.receive(&ping, address(9), now), None);
        assert_eq!(
            s.receive(&ping, address(1), now),
            Some(format!("KL1 PONG {id} 100"))
        );
        s.receive(&format!("KL1 BYE {id}"), address(9), now);
        assert!(s.peers[0].is_some());
        s.receive(&format!("KL1 BYE {id}"), address(1), now);
        assert!(s.peers[0].is_none());
        s.expire(now + Duration::from_millis(4001));
        assert!(s.peers.iter().all(Option::is_none));
    }
    #[test]
    fn music_kind_is_accepted_stored_and_retried() {
        let mut s = Sessions::default();
        let now = Instant::now();
        let mic = s.receive("KL1 CONNECT m", address(1), now).unwrap();
        let music = s.receive("KL1 CONNECT s MUSIC", address(2), now).unwrap();
        assert!(mic.starts_with("KL1 ACCEPT m "));
        assert!(music.starts_with("KL1 ACCEPT s "));
        assert_eq!(s.peers[0].as_ref().unwrap().kind, Kind::Mic);
        assert_eq!(s.peers[1].as_ref().unwrap().kind, Kind::Music);
        assert_eq!(Kind::Mic.as_str(), "mic");
        assert_eq!(Kind::Music.as_str(), "music");
        // Retries with the same nonce and kind return the same session.
        assert_eq!(
            s.receive("KL1 CONNECT s MUSIC", address(2), now),
            Some(music)
        );
        assert_eq!(s.receive("KL1 CONNECT m", address(1), now), Some(mic));
        assert_eq!(s.peers.iter().flatten().count(), 2);
        // Unknown 4th words and malformed lengths are ignored.
        assert_eq!(s.receive("KL1 CONNECT x STEREO", address(3), now), None);
        assert_eq!(
            s.receive("KL1 CONNECT x MUSIC extra", address(3), now),
            None
        );
        assert_eq!(s.receive("KL1 CONNECT  MUSIC", address(3), now), None);
        assert_eq!(s.peers.iter().flatten().count(), 2);
        // PING/BYE are unchanged for music channels.
        let id = s.peers[1].as_ref().unwrap().id;
        assert_eq!(
            s.receive(&format!("KL1 PING {id} 7"), address(2), now),
            Some(format!("KL1 PONG {id} 7"))
        );
        s.receive(&format!("KL1 BYE {id}"), address(2), now);
        assert!(s.peers[1].is_none());
    }
    #[test]
    fn ninth_channel_is_full_regardless_of_kind() {
        let mut s = Sessions::default();
        let now = Instant::now();
        for port in 1..=MAX_MICS as u16 {
            let message = if port % 2 == 0 {
                format!("KL1 CONNECT n{port} MUSIC")
            } else {
                format!("KL1 CONNECT n{port}")
            };
            assert!(s
                .receive(&message, address(port), now)
                .unwrap()
                .starts_with("KL1 ACCEPT "));
        }
        assert_eq!(
            s.receive("KL1 CONNECT ninth MUSIC", address(99), now),
            Some("KL1 FULL ninth".into())
        );
        assert_eq!(
            s.receive("KL1 CONNECT ninth", address(99), now),
            Some("KL1 FULL ninth".into())
        );
    }
    #[test]
    fn stereo_is_accepted_and_replied_only_when_asked() {
        let mut s = Sessions::default();
        let now = Instant::now();
        // 5-part MUSIC STEREO: a stereo session, and STEREO in the reply.
        let stereo = s
            .receive("KL1 CONNECT st MUSIC STEREO", address(1), now)
            .unwrap();
        let id = s.peers[0].as_ref().unwrap().id;
        assert_eq!(stereo, format!("KL1 ACCEPT st {id} STEREO"));
        assert!(s.peers[0].as_ref().unwrap().stereo);
        assert_eq!(s.peers[0].as_ref().unwrap().kind, Kind::Music);
        // Retries keep the session and the STEREO answer.
        assert_eq!(
            s.receive("KL1 CONNECT st MUSIC STEREO", address(1), now),
            Some(stereo)
        );
        // 4-part MUSIC (0.5.0 senders, or the fallback) is mono and never hears STEREO,
        // even when it reuses a nonce of a stereo request from the same address.
        for (nonce, port) in [("mono", 2), ("st", 1)] {
            let reply = s
                .receive(&format!("KL1 CONNECT {nonce} MUSIC"), address(port), now)
                .unwrap();
            assert_eq!(reply.split(' ').count(), 4, "{reply}");
            assert!(reply.starts_with(&format!("KL1 ACCEPT {nonce} ")));
        }
        // 3-part microphone: mono, 4-part reply.
        let mic = s.receive("KL1 CONNECT mic", address(3), now).unwrap();
        assert_eq!(mic.split(' ').count(), 4);
        assert_eq!(s.peers.iter().flatten().filter(|p| p.stereo).count(), 1);
        assert_eq!(s.peers.iter().flatten().count(), 4);
        // Microphones cannot ask for stereo; unknown 5th words and extra words are ignored.
        for message in [
            "KL1 CONNECT x STEREO",
            "KL1 CONNECT x MIC STEREO",
            "KL1 CONNECT x STEREO MUSIC",
            "KL1 CONNECT x MUSIC SURROUND",
            "KL1 CONNECT x MUSIC STEREO extra",
            "KL1 CONNECT x MUSIC stereo",
        ] {
            assert_eq!(s.receive(message, address(9), now), None, "{message}");
        }
        assert_eq!(s.peers.iter().flatten().count(), 4);
        // PING/BYE are unchanged for stereo sessions.
        assert_eq!(
            s.receive(&format!("KL1 PING {id} 3"), address(1), now),
            Some(format!("KL1 PONG {id} 3"))
        );
        s.receive(&format!("KL1 BYE {id}"), address(1), now);
        assert!(s.peers[0].is_none());
    }
    #[test]
    fn packet_size_must_match_the_negotiated_layout() {
        let mut s = Sessions::default();
        let now = Instant::now();
        s.receive("KL1 CONNECT m MUSIC", address(1), now);
        s.receive(
            "KL1 CONNECT s MUSIC STEREO",
            "127.0.0.2:5".parse().unwrap(),
            now,
        );
        let mono_id = s.peers[0].as_ref().unwrap().id;
        let stereo_id = s.peers[1].as_ref().unwrap().id;
        let packet = |id: u32, length: usize| {
            let mut bytes = vec![0u8; length];
            bytes[4..8].copy_from_slice(&id.to_be_bytes());
            bytes
        };
        let stereo_source: SocketAddr = "127.0.0.2:7".parse().unwrap();
        assert_eq!(
            s.audio_slot(&packet(mono_id, MONO_PACKET), address(2)),
            Some(0)
        );
        assert_eq!(
            s.audio_slot(&packet(mono_id, STEREO_PACKET), address(2)),
            None
        );
        assert_eq!(
            s.audio_slot(&packet(stereo_id, STEREO_PACKET), stereo_source),
            Some(1)
        );
        assert_eq!(
            s.audio_slot(&packet(stereo_id, MONO_PACKET), stereo_source),
            None
        );
        for length in [0, 23, 503, 505, 983, 985, 1464] {
            assert_eq!(
                s.audio_slot(&packet(stereo_id, length.max(8)), stereo_source),
                None
            );
        }
    }
    #[test]
    fn hello_identifies_only_the_sending_session_and_never_replies() {
        use base64::Engine as _;
        let mut s = Sessions::default();
        let now = Instant::now();
        s.receive("KL1 CONNECT a", address(1), now);
        s.receive("KL1 CONNECT b MUSIC STEREO", address(2), now);
        let a = s.peers[0].as_ref().unwrap().id;
        let b = s.peers[1].as_ref().unwrap().id;
        let name = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode("Somchai");
        let device = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
        assert_eq!(
            s.receive(&format!("KL1 HELLO {b} {device} {name}"), address(2), now),
            None
        );
        // Wrong address (spoofing another session), unknown id, malformed: ignored.
        s.receive(&format!("KL1 HELLO {a} {device} {name}"), address(2), now);
        s.receive(&format!("KL1 HELLO 12345 {device} {name}"), address(2), now);
        s.receive(&format!("KL1 HELLO {a} {device} {name} x"), address(1), now);
        s.receive(&format!("KL1 HELLO {a} {device} ***"), address(1), now);
        let hellos = s.take_hellos();
        assert_eq!(hellos.len(), 1);
        assert_eq!(hellos[0].0, 1);
        assert_eq!(hellos[0].1, b);
        assert_eq!(hellos[0].2.name.as_deref(), Some("Somchai"));
        assert_eq!(hellos[0].2.device, crate::devices::device_key(device));
        assert!(s.take_hellos().is_empty());
        // The table and PING/BYE are unaffected.
        assert_eq!(s.peers.iter().flatten().count(), 2);
        assert_eq!(
            s.receive(&format!("KL1 PING {b} 1"), address(2), now),
            Some(format!("KL1 PONG {b} 1"))
        );
        // Bounded while nobody drains it.
        for _ in 0..100 {
            s.receive(&format!("KL1 HELLO {a} {device} {name}"), address(1), now);
        }
        assert_eq!(s.take_hellos().len(), 4 * MAX_MICS);
    }
    /// The 0.5 parser (this file before HELLO existed) on a HELLO: parses the session id,
    /// finds the slot, matches neither PING nor BYE and answers nothing.
    #[test]
    fn a_0_5_host_ignores_hello() {
        fn old_receive(
            peers: &mut Vec<(u32, SocketAddr)>,
            message: &str,
            source: SocketAddr,
        ) -> Option<String> {
            let parts: Vec<_> = message.split(' ').collect();
            if parts.len() < 3 || parts[0] != "KL1" || parts[1] == "CONNECT" {
                return None;
            }
            let id: u32 = parts[2].parse().ok()?;
            let slot = peers.iter().position(|p| p.0 == id && p.1 == source)?;
            if parts[1] == "PING" && parts.len() == 4 && parts[3].len() < 24 {
                Some(format!("KL1 PONG {id} {}", parts[3]))
            } else {
                if parts[1] == "BYE" && parts.len() == 3 {
                    peers.remove(slot);
                }
                None
            }
        }
        let mut peers = vec![(7, address(1))];
        assert_eq!(
            old_receive(
                &mut peers,
                "KL1 HELLO 7 0123456789abcdef U29tY2hhaQ",
                address(1)
            ),
            None
        );
        assert_eq!(peers.len(), 1);
        // The same parser (unchanged up to 0.7.4) on a shared-settings request: no reply.
        assert_eq!(
            old_receive(&mut peers, "KL1 SET 7 1 muted=1 gain=1.50", address(1)),
            None
        );
        assert_eq!(peers.len(), 1);
    }
    #[test]
    fn audio_requires_same_ip_and_live_session() {
        let mut s = Sessions::default();
        s.receive("KL1 CONNECT a", address(1), Instant::now());
        let id = s.peers[0].as_ref().unwrap().id;
        let mut packet = [0u8; 504];
        packet[4..8].copy_from_slice(&id.to_be_bytes());
        assert_eq!(s.audio_slot(&packet, address(999)), Some(0));
        assert_eq!(
            s.audio_slot(&packet, "127.0.0.2:999".parse().unwrap()),
            None
        );
        assert_eq!(s.audio_slot(&packet[..503], address(1)), None);
        packet[4..8].copy_from_slice(&(id + 1).to_be_bytes());
        assert_eq!(s.audio_slot(&packet, address(1)), None);
    }
}
