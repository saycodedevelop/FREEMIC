use std::net::SocketAddr;
use std::time::{Duration, Instant};
/// Total microphones (Android + browser) sharing one host. Kept small on purpose:
/// every microphone adds a 48 kHz stream to the Wi-Fi, which raises congestion and delay.
pub const MAX_MICS: usize = 8;
pub struct Peer {
    pub id: u32,
    pub address: SocketAddr,
    nonce: String,
    seen: Instant,
}
#[derive(Default)]
pub struct Sessions {
    pub peers: [Option<Peer>; MAX_MICS],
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
        if parts[1] == "CONNECT" && parts.len() == 3 && (1..=32).contains(&parts[2].len()) {
            let existing = self.peers.iter().position(|p| {
                p.as_ref()
                    .is_some_and(|p| p.address == source && p.nonce == parts[2])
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
                    nonce: parts[2].into(),
                    seen: now,
                });
            }
            let peer = self.peers[slot].as_mut()?;
            peer.seen = now;
            return Some(format!("KL1 ACCEPT {} {}", peer.nonce, peer.id));
        }
        let id: u32 = parts[2].parse().ok()?;
        let slot = self.peers.iter().position(|p| {
            p.as_ref()
                .is_some_and(|p| p.id == id && p.address == source)
        })?;
        if parts[1] == "PING" && parts.len() == 4 && parts[3].len() < 24 {
            self.peers[slot].as_mut()?.seen = now;
            Some(format!("KL1 PONG {id} {}", parts[3]))
        } else {
            if parts[1] == "BYE" && parts.len() == 3 {
                self.peers[slot] = None;
            }
            None
        }
    }
    pub fn audio_slot(&self, packet: &[u8], source: SocketAddr) -> Option<usize> {
        if packet.len() != 504 {
            return None;
        }
        let id = u32::from_be_bytes(packet[4..8].try_into().ok()?);
        self.peers.iter().position(|p| {
            p.as_ref()
                .is_some_and(|p| p.id == id && p.address.ip() == source.ip())
        })
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn address(port: u16) -> SocketAddr {
        SocketAddr::from(([127, 0, 0, 1], port))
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
