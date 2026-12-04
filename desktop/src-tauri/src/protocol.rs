use crate::devices::{self, Hello};
use crate::secure::{self, SessionKey};
use serde::Serialize;
use std::net::{IpAddr, SocketAddr};
use std::sync::{Arc, Mutex};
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
/// Longest cooldown `disconnect_channel` accepts and `KL1 KICK` carries (one hour).
pub const MAX_BLOCK_SECONDS: u32 = 3600;
/// How long a removed session's PING/SET/HELLO are still answered with `KL1 KICK`, at least
/// (longer while its cooldown runs), so a lost KICK is repeated with the next PING.
pub const KICK_WINDOW: Duration = Duration::from_secs(10);
/// Whole seconds from `now` until `until`, rounded up (0 once it passed).
pub fn seconds_left(until: Instant, now: Instant) -> u32 {
    let left = until.saturating_duration_since(now);
    left.as_millis().div_ceil(1000).min(u128::from(u32::MAX)) as u32
}
/// Host -> sender (docs/PROTOCOL.md "KICK and cooldowns"): the session was removed by the main
/// device; the sender may connect again after `seconds` (0: at once). Older senders ignore it.
pub fn kick_message(id: u32, seconds: u32) -> String {
    format!("KL1 KICK {id} {seconds}")
}
/// One device the main device refuses for a while ("Disconnect > Block N s").
#[derive(Clone, Debug)]
pub struct Cooldown {
    /// Handle for `allow_back`.
    pub id: u32,
    /// Device key from HELLO (`None` for senders that never sent one).
    pub device: Option<String>,
    /// Sender addresses refused at CONNECT (Android senders; browser pages have none).
    pub ips: Vec<IpAddr>,
    /// Channel name when it was disconnected ("" without one).
    pub name: String,
    pub kind: &'static str,
    pub transport: &'static str,
    /// 1-based slot it had (for a label like "Mic 3" without a name).
    pub slot: usize,
    pub until: Instant,
}
/// `host_status().cooldowns` entry (contract: docs/MIXER.md).
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CooldownInfo {
    pub id: u32,
    pub name: String,
    pub device_id: String,
    pub address: String,
    pub kind: &'static str,
    pub transport: &'static str,
    pub slot: usize,
    /// Whole seconds left (at least 1 while listed).
    pub seconds: u32,
}
/// What a cooldown is about (see [`Cooldowns::block`]).
pub struct Blocked {
    pub device: Option<String>,
    pub ip: Option<IpAddr>,
    pub name: String,
    pub kind: &'static str,
    pub transport: &'static str,
    pub slot: usize,
}
/// Devices refused for a while, in memory only (an app restart clears them; they outlive a host
/// restart because the app keeps one list for every host run).
#[derive(Debug, Default)]
pub struct Cooldowns {
    next: u32,
    entries: Vec<Cooldown>,
}
impl Cooldowns {
    /// At most this many cooldowns (the oldest goes first).
    pub const MAX: usize = 64;
    /// Starts a cooldown of `seconds` and returns its id (`None` for 0 seconds or a sender
    /// without device key and address). An older cooldown of the same device or address is
    /// replaced.
    pub fn block(&mut self, what: Blocked, seconds: u32, now: Instant) -> Option<u32> {
        if seconds == 0 || (what.device.is_none() && what.ip.is_none()) {
            return None;
        }
        self.entries.retain(|entry| {
            let same_device = what.device.is_some() && entry.device == what.device;
            let same_ip = what.ip.is_some_and(|ip| entry.ips.contains(&ip));
            !same_device && !same_ip
        });
        if self.entries.len() >= Self::MAX {
            self.entries.remove(0);
        }
        self.next = self.next.wrapping_add(1).max(1);
        self.entries.push(Cooldown {
            id: self.next,
            device: what.device,
            ips: what.ip.into_iter().collect(),
            name: what.name,
            kind: what.kind,
            transport: what.transport,
            slot: what.slot,
            until: now + Duration::from_secs(u64::from(seconds.min(MAX_BLOCK_SECONDS))),
        });
        Some(self.next)
    }
    /// "Allow back now": ends a cooldown early. False when it is not (or no longer) there.
    pub fn cancel(&mut self, id: u32) -> bool {
        let before = self.entries.len();
        self.entries.retain(|entry| entry.id != id);
        self.entries.len() != before
    }
    /// Seconds a CONNECT from `ip` is still refused.
    pub fn for_ip(&mut self, ip: IpAddr, now: Instant) -> Option<u32> {
        self.entries.retain(|entry| entry.until > now);
        self.entries
            .iter()
            .find(|entry| entry.ips.contains(&ip))
            .map(|entry| seconds_left(entry.until, now))
    }
    /// Seconds a device (key from HELLO) is still refused; a new `ip` is added to its cooldown
    /// (the phone came back on another address).
    pub fn for_device(&mut self, device: &str, ip: Option<IpAddr>, now: Instant) -> Option<u32> {
        self.entries.retain(|entry| entry.until > now);
        let entry = self
            .entries
            .iter_mut()
            .find(|entry| entry.device.as_deref() == Some(device))?;
        if let Some(ip) = ip.filter(|ip| !entry.ips.contains(ip)) {
            if entry.ips.len() < 8 {
                entry.ips.push(ip);
            }
        }
        Some(seconds_left(entry.until, now))
    }
    /// Running cooldowns, soonest to end first.
    pub fn list(&self, now: Instant) -> Vec<CooldownInfo> {
        let mut list: Vec<_> = self
            .entries
            .iter()
            .filter(|entry| entry.until > now)
            .map(|entry| CooldownInfo {
                id: entry.id,
                name: entry.name.clone(),
                device_id: entry.device.clone().unwrap_or_default(),
                address: entry
                    .ips
                    .first()
                    .map(ToString::to_string)
                    .unwrap_or_default(),
                kind: entry.kind,
                transport: entry.transport,
                slot: entry.slot,
                seconds: seconds_left(entry.until, now),
            })
            .collect();
        list.sort_by_key(|info| info.seconds);
        list
    }
}
/// A session the main device removed: its PING/SET/HELLO are answered with `KL1 KICK`.
struct Kicked {
    id: u32,
    address: SocketAddr,
    /// When the sender may connect again.
    rejoin: Instant,
    /// When its messages stop being answered.
    until: Instant,
}
pub struct Peer {
    pub id: u32,
    pub address: SocketAddr,
    pub kind: Kind,
    /// Negotiated stereo music: sends 984-byte packets only.
    pub stereo: bool,
    /// `KL1 HEALTH` (0.8.5): 5 ms blocks missing from pauses in what the sender sent so far, and its
    /// Wi-Fi signal in dBm (the signal light's cause).
    pub paused: u32,
    pub rssi: Option<i32>,
    /// `KL1 KEY` (0.9.1): the session's key agreement; the first offer counts.
    pub key: Option<SessionKey>,
    /// Its packets arrive encrypted (KLE1); from the first one on, its plain packets are dropped.
    pub encrypted: bool,
    nonce: String,
    seen: Instant,
}
/// `paused=<blocks>` and `rssi=<dBm>` of a `KL1 HEALTH` (at most 8 keys; bad values are ignored).
fn parse_health(fields: &[&str]) -> (Option<u32>, Option<i32>) {
    let mut paused = None;
    let mut rssi = None;
    for field in fields.iter().take(8) {
        match field.split_once('=') {
            Some(("paused", value)) => paused = value.parse::<u32>().ok(),
            Some(("rssi", value)) => {
                rssi = value.parse::<i32>().ok().filter(|r| (-126..0).contains(r))
            }
            _ => {}
        }
    }
    (paused, rssi)
}
#[derive(Default)]
pub struct Sessions {
    pub peers: [Option<Peer>; MAX_MICS],
    /// `KL1 HELLO` received since the last [`Sessions::take_hellos`]: slot, session, hello.
    hellos: Vec<(usize, u32, Hello)>,
    /// `KL1 SET` from microphone senders since the last [`Sessions::take_set_requests`]:
    /// slot, session, request id, changes (docs/PROTOCOL.md "STATE / SET").
    set_requests: Vec<(usize, u32, u32, crate::sync::Changes)>,
    /// `KL1 CODECS <session> OPUS [RESEND] [RED]` (0.8.3, RESEND 0.8.5, RED 0.8.7) since the
    /// last [`Sessions::take_codec_announcements`].
    codecs: Vec<CodecAnnouncement>,
    /// Devices refused for a while (shared with the dashboard commands and later host runs).
    pub cooldowns: Arc<Mutex<Cooldowns>>,
    kicked: Vec<Kicked>,
}
impl Sessions {
    /// An empty table that refuses the devices in `cooldowns` (the app's list).
    pub fn with_cooldowns(cooldowns: Arc<Mutex<Cooldowns>>) -> Self {
        Self {
            cooldowns,
            ..Self::default()
        }
    }
    /// Removes the session in `slot` for the main device ("Disconnect"): like a BYE, plus its
    /// PING/SET/HELLO are answered with `KL1 KICK <id> <seconds left>` for the cooldown (at
    /// least [`KICK_WINDOW`]). Returns the removed session and its control address; the caller
    /// sends the first KICKs and, for `seconds > 0`, starts the cooldown.
    pub fn kick(&mut self, slot: usize, seconds: u32, now: Instant) -> Option<(u32, SocketAddr)> {
        let peer = self.peers.get_mut(slot)?.take()?;
        let rejoin = now + Duration::from_secs(u64::from(seconds.min(MAX_BLOCK_SECONDS)));
        self.kicked.retain(|k| k.id != peer.id);
        if self.kicked.len() >= 4 * MAX_MICS {
            self.kicked.remove(0);
        }
        self.kicked.push(Kicked {
            id: peer.id,
            address: peer.address,
            rejoin,
            until: rejoin.max(now + KICK_WINDOW),
        });
        Some((peer.id, peer.address))
    }
    /// The KICK answer for a message of a removed session from `source`, if it was kicked.
    fn kicked_reply(&self, id: u32, source: SocketAddr, now: Instant) -> Option<String> {
        self.kicked
            .iter()
            .find(|k| k.id == id && k.address == source && k.until > now)
            .map(|k| kick_message(id, seconds_left(k.rejoin, now)))
    }
    pub fn expire(&mut self, now: Instant) {
        self.kicked.retain(|k| k.until > now);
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
            // A device in a cooldown: refused with the seconds left. Older senders only read the
            // word FULL and the nonce (docs/PROTOCOL.md "KICK and cooldowns").
            let blocked = self.cooldowns.lock().unwrap().for_ip(source.ip(), now);
            if let Some(seconds) = blocked {
                return Some(format!("KL1 FULL {} BLOCKED {seconds}", parts[2]));
            }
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
                    paused: 0,
                    rssi: None,
                    key: None,
                    encrypted: false,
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
            let Some(slot) = self.peers.iter().position(|p| {
                p.as_ref()
                    .is_some_and(|p| p.id == id && p.address == source)
            }) else {
                return self.kicked_reply(id, source, now);
            };
            // A blocked device that came back (on any address): removed again at once.
            let blocked =
                self.cooldowns
                    .lock()
                    .unwrap()
                    .for_device(&hello.device, Some(source.ip()), now);
            if let Some(seconds) = blocked {
                self.kick(slot, seconds, now);
                return Some(kick_message(id, seconds));
            }
            if self.hellos.len() < 4 * MAX_MICS {
                self.hellos.push((slot, id, hello));
            }
            return None;
        }
        let id: u32 = parts[2].parse().ok()?;
        let Some(slot) = self.peers.iter().position(|p| {
            p.as_ref()
                .is_some_and(|p| p.id == id && p.address == source)
        }) else {
            return match parts[1] {
                "PING" | "SET" => self.kicked_reply(id, source, now),
                _ => None,
            };
        };
        if parts[1] == "PING" && parts.len() == 4 && parts[3].len() < 24 {
            self.peers[slot].as_mut()?.seen = now;
            Some(format!("KL1 PONG {id} {}", parts[3]))
        } else if parts[1] == "CODECS" {
            // The sender can send Opus (0.8.3; docs/PROTOCOL.md "CODECS / CODEC"). Other codec
            // names are skipped: later versions may announce more.
            if parts.len() >= 4
                && parts.len() <= 8
                && parts[3..].contains(&"OPUS")
                && self.codecs.len() < 4 * MAX_MICS
            {
                self.codecs.push(CodecAnnouncement {
                    slot,
                    id,
                    resend: parts[3..].contains(&"RESEND"),
                    red: parts[3..].contains(&"RED"),
                });
            }
            None
        } else if parts[1] == "KEY" {
            // 0.9.1 (docs/PROTOCOL.md "KEY: encrypted audio"): the sender's public key. The first one
            // sets the session's audio key; a repeat (our answer was lost) gets the same answer;
            // another key is ignored. Older PCs drop the word below (neither PING nor BYE).
            let sender = secure::parse_key(&parts, id)?;
            let peer = self.peers[slot].as_mut()?;
            match &peer.key {
                Some(key) if key.sender == sender => Some(secure::key_message(id, &key.host)),
                Some(_) => None,
                None => {
                    let key = SessionKey::agree(id, sender)?;
                    let answer = secure::key_message(id, &key.host);
                    peer.key = Some(key);
                    Some(answer)
                }
            }
        } else if parts[1] == "HEALTH" {
            // 0.8.5: `KL1 HEALTH <session> paused=<blocks> [rssi=<dBm>]` every 2 s; unknown keys
            // are skipped (later versions may add more).
            let (paused, rssi) = parse_health(&parts[3..]);
            let peer = self.peers[slot].as_mut()?;
            if let Some(paused) = paused {
                peer.paused = paused;
            }
            peer.rssi = rssi;
            None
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
    /// Opus announcements received since the previous call (the host worker answers them).
    pub fn take_codec_announcements(&mut self) -> Vec<CodecAnnouncement> {
        std::mem::take(&mut self.codecs)
    }
    /// MUTED reports received since the previous call, oldest first.
    pub fn take_set_requests(&mut self) -> Vec<(usize, u32, u32, crate::sync::Changes)> {
        std::mem::take(&mut self.set_requests)
    }
    /// The slot and KLA1 length of an audio packet from `source` (0.9.1): a sealed (KLE1) packet is
    /// opened in place with its session's key, else dropped; once a session's packets arrive
    /// sealed, its plain ones are dropped. Then the checks of [`Sessions::audio_slot`].
    pub fn open_audio(&mut self, packet: &mut [u8], source: SocketAddr) -> Option<(usize, usize)> {
        let sealed = secure::is_sealed(packet);
        let mut length = packet.len();
        if sealed {
            let id = u32::from_be_bytes(packet[4..8].try_into().ok()?);
            let peer = self
                .peers
                .iter()
                .flatten()
                .find(|p| p.id == id && p.address.ip() == source.ip())?;
            length = peer.key.as_ref()?.open(packet)?;
        }
        let slot = self.audio_slot(&packet[..length], source)?;
        let peer = self.peers[slot].as_mut()?;
        if sealed {
            peer.encrypted = true;
        } else if peer.encrypted {
            return None;
        }
        Some((slot, length))
    }
    /// Slot of a live session for an audio packet from `source`: 504 bytes for mono sessions,
    /// 984 bytes only for sessions that negotiated stereo.
    pub fn audio_slot(&self, packet: &[u8], source: SocketAddr) -> Option<usize> {
        let format = audio_format(packet)?;
        let id = u32::from_be_bytes(packet[4..8].try_into().ok()?);
        let channels = packet[22];
        self.peers.iter().position(|p| {
            p.as_ref().is_some_and(|p| {
                p.id == id
                    && p.address.ip() == source.ip()
                    && channels == if p.stereo { 2 } else { 1 }
                    && (format == AudioFormat::Opus
                        || packet.len() == if p.stereo { STEREO_PACKET } else { MONO_PACKET })
            })
        })
    }
}
/// `KL1 CODECS <session> OPUS [RESEND] [RED]` from a sender (docs/PROTOCOL.md "CODECS / CODEC").
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CodecAnnouncement {
    pub slot: usize,
    pub id: u32,
    /// RESEND (0.8.5): the sender sends missing PCM packets again on request.
    pub resend: bool,
    /// RED (0.8.7): it can attach the previous packet to each Opus packet (format 3), and its
    /// resend covers Opus packets too.
    pub red: bool,
}
/// Payload format of an audio packet (byte 23 of the KLA1 header).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AudioFormat {
    /// PCM16, 5 ms: exactly 504 (mono) or 984 (stereo) bytes.
    Pcm,
    /// Opus (0.8.3), 5 or 10 ms: the header and 1..[`MAX_OPUS_PAYLOAD`] bytes; or (0.8.7, format
    /// 3) the header, a 2-byte length and up to twice that with the previous packet attached.
    Opus,
}
/// Largest Opus payload a main device accepts (kl::MaxOpusPayload).
pub const MAX_OPUS_PAYLOAD: usize = 1000;
/// Largest format 3 payload (kl::MaxRedPayload): the length, the packet's own Opus data and the
/// previous packet's.
pub const MAX_RED_PAYLOAD: usize = 2 + 2 * MAX_OPUS_PAYLOAD;
/// The format of a well-formed audio packet, else `None` (the mixer checks the rest).
pub fn audio_format(packet: &[u8]) -> Option<AudioFormat> {
    if packet.len() < 24 || &packet[..4] != b"KLA1" {
        return None;
    }
    match packet[23] {
        1 if packet.len() == MONO_PACKET || packet.len() == STEREO_PACKET => Some(AudioFormat::Pcm),
        2 if packet.len() > 24 && packet.len() <= 24 + MAX_OPUS_PAYLOAD => Some(AudioFormat::Opus),
        3 if packet.len() > 26 && packet.len() <= 24 + MAX_RED_PAYLOAD => Some(AudioFormat::Opus),
        _ => None,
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
            let mut bytes = vec![0u8; length.max(24)];
            bytes[..4].copy_from_slice(b"KLA1");
            bytes[4..8].copy_from_slice(&id.to_be_bytes());
            bytes[22] = if length == STEREO_PACKET { 2 } else { 1 };
            bytes[23] = 1;
            bytes.truncate(length);
            bytes
        };
        // Opus (0.8.3): any length up to the limit, with the session's channel count.
        let opus = |id: u32, channels: u8, payload: usize| {
            let mut bytes = vec![0u8; 24 + payload];
            bytes[..4].copy_from_slice(b"KLA1");
            bytes[4..8].copy_from_slice(&id.to_be_bytes());
            bytes[22] = channels;
            bytes[23] = 2;
            bytes
        };
        assert_eq!(s.audio_slot(&opus(mono_id, 1, 80), address(2)), Some(0));
        assert_eq!(s.audio_slot(&opus(mono_id, 2, 80), address(2)), None);
        assert_eq!(s.audio_slot(&opus(mono_id, 1, 0), address(2)), None);
        assert_eq!(
            s.audio_slot(&opus(mono_id, 1, MAX_OPUS_PAYLOAD + 1), address(2)),
            None
        );
        assert_eq!(audio_format(&opus(mono_id, 1, 80)), Some(AudioFormat::Opus));
        let mut unknown = opus(mono_id, 1, 80);
        unknown[23] = 7;
        assert_eq!(audio_format(&unknown), None);
        // 0.8.7: format 3 carries the previous packet as well (the mixer checks the inner lengths).
        let red = |payload: usize| {
            let mut bytes = opus(mono_id, 1, payload);
            bytes[23] = 3;
            bytes
        };
        assert_eq!(audio_format(&red(150)), Some(AudioFormat::Opus));
        assert_eq!(s.audio_slot(&red(MAX_RED_PAYLOAD), address(2)), Some(0));
        assert_eq!(audio_format(&red(MAX_RED_PAYLOAD + 1)), None);
        assert_eq!(audio_format(&red(2)), None);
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
        // And on a 0.9.1 key offer: no reply, so the sender stays plain.
        assert_eq!(
            old_receive(
                &mut peers,
                "KL1 KEY 7 B6N8vBQgk8i3VdwbEOhstCY3StFqqFPtC9_AsrhtHHw",
                address(1)
            ),
            None
        );
        assert_eq!(peers.len(), 1);
    }
    #[test]
    fn key_agreement_answers_once_and_sealed_audio_replaces_plain() {
        use crate::secure::TestSender;
        let now = Instant::now();
        let mut s = Sessions::default();
        let accept = s.receive("KL1 CONNECT a", address(1), now).unwrap();
        let id = session_id(&accept);
        let mono = |sequence: u32| {
            let mut packet = vec![0u8; MONO_PACKET];
            packet[..4].copy_from_slice(b"KLA1");
            packet[4..8].copy_from_slice(&id.to_be_bytes());
            packet[8..12].copy_from_slice(&sequence.to_be_bytes());
            packet[22] = 1;
            packet[23] = 1;
            packet[100] = 77;
            packet
        };
        // Before any key: plain audio as always; a sealed packet cannot be opened and is dropped.
        let mut plain = mono(1);
        assert_eq!(s.open_audio(&mut plain, address(1)), Some((0, MONO_PACKET)));
        let sender = TestSender::new(9);
        let early = TestSender::seal(&[7; 32], &mono(2));
        assert_eq!(s.open_audio(&mut early.clone(), address(1)), None);
        // The offer is answered with this PC's public key; a repeat gets the same answer.
        let answer = s.receive(&sender.offer(id), address(1), now).unwrap();
        assert!(
            answer.starts_with(&format!("KL1 KEY {id} "))
                && answer.len() == format!("KL1 KEY {id} ").len() + 43
        );
        assert_eq!(
            s.receive(&sender.offer(id), address(1), now),
            Some(answer.clone())
        );
        // Another key for the session, another address, another session or malformed: no answer.
        assert_eq!(
            s.receive(&TestSender::new(50).offer(id), address(1), now),
            None
        );
        assert_eq!(s.receive(&sender.offer(id), address(2), now), None);
        assert_eq!(s.receive(&sender.offer(id + 1), address(1), now), None);
        assert_eq!(
            s.receive(&format!("KL1 KEY {id} short"), address(1), now),
            None
        );
        // Plain audio still plays until the first sealed packet arrives.
        assert_eq!(
            s.open_audio(&mut mono(3), address(1)),
            Some((0, MONO_PACKET))
        );
        assert!(!s.peers[0].as_ref().unwrap().encrypted);
        let key = sender.key(&answer, id);
        let mut sealed = TestSender::seal(&key, &mono(4));
        assert_eq!(sealed.len(), MONO_PACKET + 16);
        assert_eq!(
            s.open_audio(&mut sealed, "127.0.0.1:5555".parse().unwrap()),
            Some((0, MONO_PACKET))
        );
        assert_eq!(&sealed[..4], b"KLA1");
        assert_eq!(sealed[100], 77);
        assert!(s.peers[0].as_ref().unwrap().encrypted);
        // From then on plain packets of the session are not its own; tampered or foreign sealed ones neither.
        assert_eq!(s.open_audio(&mut mono(5), address(1)), None);
        let mut tampered = TestSender::seal(&key, &mono(6));
        tampered[30] ^= 1;
        assert_eq!(s.open_audio(&mut tampered, address(1)), None);
        let mut elsewhere = TestSender::seal(&key, &mono(7));
        assert_eq!(
            s.open_audio(&mut elsewhere, "127.0.0.9:1".parse().unwrap()),
            None
        );
        assert_eq!(
            s.open_audio(&mut TestSender::seal(&key, &mono(8)), address(1)),
            Some((0, MONO_PACKET))
        );
        // A new session starts without a key and plain.
        s.receive(&format!("KL1 BYE {id}"), address(1), now);
        let again = session_id(&s.receive("KL1 CONNECT b", address(1), now).unwrap());
        let peer = s.peers[0].as_ref().unwrap();
        assert!(peer.id == again && peer.key.is_none() && !peer.encrypted);
    }
    #[test]
    fn audio_requires_same_ip_and_live_session() {
        let mut s = Sessions::default();
        s.receive("KL1 CONNECT a", address(1), Instant::now());
        let id = s.peers[0].as_ref().unwrap().id;
        let mut packet = [0u8; 504];
        packet[..4].copy_from_slice(b"KLA1");
        packet[4..8].copy_from_slice(&id.to_be_bytes());
        packet[22] = 1;
        packet[23] = 1;
        assert_eq!(s.audio_slot(&packet, address(999)), Some(0));
        assert_eq!(
            s.audio_slot(&packet, "127.0.0.2:999".parse().unwrap()),
            None
        );
        assert_eq!(s.audio_slot(&packet[..503], address(1)), None);
        packet[4..8].copy_from_slice(&(id + 1).to_be_bytes());
        assert_eq!(s.audio_slot(&packet, address(1)), None);
    }
    fn at(host: u8) -> SocketAddr {
        SocketAddr::from(([10, 0, 0, host], 4000))
    }
    fn session_id(accept: &str) -> u32 {
        accept.split(' ').nth(3).unwrap().parse().unwrap()
    }
    fn blocked(ip: SocketAddr, device: Option<&str>) -> Blocked {
        Blocked {
            device: device.map(str::to_owned),
            ip: Some(ip.ip()),
            name: "Phone A".into(),
            kind: "mic",
            transport: "android",
            slot: 1,
        }
    }
    /// What every Android sender since 0.2 does with a reply to its CONNECT: only the word FULL
    /// and its nonce are checked (`"FULL" -> if (handshake?.owns(p[2]) == true)`).
    fn old_sender_sees_full(reply: &str, nonce: &str) -> bool {
        let p: Vec<_> = reply.split(' ').collect();
        p.len() >= 3 && p[0] == "KL1" && p[1] == "FULL" && p[2] == nonce
    }
    #[test]
    fn codecs_announce_resend_and_health_reports_pauses_and_wifi() {
        let mut s = Sessions::default();
        let now = Instant::now();
        let id = session_id(&s.receive("KL1 CONNECT a", address(1), now).unwrap());
        let other = session_id(&s.receive("KL1 CONNECT b", address(2), now).unwrap());
        // 0.8.3 senders announce OPUS only; 0.8.5 senders add RESEND, 0.8.7 senders RED (any order,
        // unknown words skipped).
        s.receive(&format!("KL1 CODECS {id} OPUS"), address(1), now);
        s.receive(
            &format!("KL1 CODECS {other} AAC RESEND OPUS"),
            address(2),
            now,
        );
        s.receive(&format!("KL1 CODECS {other} RESEND"), address(2), now); // no OPUS: ignored
        s.receive(
            &format!("KL1 CODECS {other} OPUS RESEND RED"),
            address(2),
            now,
        );
        let announcement = |slot, id, resend, red| CodecAnnouncement {
            slot,
            id,
            resend,
            red,
        };
        assert_eq!(
            s.take_codec_announcements(),
            vec![
                announcement(0, id, false, false),
                announcement(1, other, true, false),
                announcement(1, other, true, true)
            ]
        );
        // HEALTH: pauses and the phone's Wi-Fi signal; no answer, old values kept on bad input.
        assert_eq!(
            s.receive(
                &format!("KL1 HEALTH {id} paused=12 rssi=-71"),
                address(1),
                now
            ),
            None
        );
        let peer = s.peers[0].as_ref().unwrap();
        assert_eq!((peer.paused, peer.rssi), (12, Some(-71)));
        s.receive(
            &format!("KL1 HEALTH {id} paused=x rssi=5 later=1"),
            address(1),
            now,
        );
        let peer = s.peers[0].as_ref().unwrap();
        assert_eq!((peer.paused, peer.rssi), (12, None));
        // Only from the session's own address.
        s.receive(&format!("KL1 HEALTH {id} paused=99"), address(9), now);
        assert_eq!(s.peers[0].as_ref().unwrap().paused, 12);
        assert_eq!(parse_health(&["rssi=-127", "paused=4"]), (Some(4), None));
        assert_eq!(parse_health(&["rssi=-126"]), (None, Some(-126)));
    }
    #[test]
    fn kick_frees_the_slot_and_answers_the_old_session_with_kick() {
        let mut s = Sessions::default();
        let now = Instant::now();
        let id = session_id(&s.receive("KL1 CONNECT a", address(1), now).unwrap());
        let other = session_id(&s.receive("KL1 CONNECT b", address(2), now).unwrap());
        assert_eq!(kick_message(id, 30), format!("KL1 KICK {id} 30"));
        assert_eq!(s.kick(0, 30, now), Some((id, address(1))));
        assert!(s.peers[0].is_none());
        assert_eq!(s.kick(0, 30, now), None, "already empty");
        // A lost KICK: the next PING (or SET, HELLO) of that session gets it again, counting down.
        let later = now + Duration::from_millis(2500);
        assert_eq!(
            s.receive(&format!("KL1 PING {id} 9"), address(1), later),
            Some(format!("KL1 KICK {id} 28"))
        );
        assert_eq!(
            s.receive(&format!("KL1 SET {id} 1 muted=1"), address(1), later),
            Some(format!("KL1 KICK {id} 28"))
        );
        let hello = format!("KL1 HELLO {id} 0123456789abcdef IA");
        assert_eq!(
            s.receive(&hello, address(1), later),
            Some(format!("KL1 KICK {id} 28"))
        );
        // Nobody else can use it: another address, BYE, unknown sessions.
        assert_eq!(
            s.receive(&format!("KL1 PING {id} 9"), address(9), later),
            None
        );
        assert_eq!(s.receive(&format!("KL1 BYE {id}"), address(1), later), None);
        assert!(s.take_set_requests().is_empty() && s.take_hellos().is_empty());
        // The other channel is untouched; audio of the removed session is dropped.
        assert_eq!(
            s.receive(&format!("KL1 PING {other} 1"), address(2), later),
            Some(format!("KL1 PONG {other} 1"))
        );
        let mut packet = [0u8; MONO_PACKET];
        packet[4..8].copy_from_slice(&id.to_be_bytes());
        assert_eq!(s.audio_slot(&packet, address(1)), None);
        // "Now" (0 s): still answered for the 10 s window, with 0.
        let id2 = session_id(&s.receive("KL1 CONNECT c", address(3), now).unwrap());
        s.kick(0, 0, now);
        assert_eq!(
            s.receive(
                &format!("KL1 PING {id2} 1"),
                address(3),
                now + Duration::from_secs(9)
            ),
            Some(format!("KL1 KICK {id2} 0"))
        );
        assert_eq!(
            s.receive(
                &format!("KL1 PING {id2} 1"),
                address(3),
                now + Duration::from_secs(11)
            ),
            None
        );
        // The 30 s one is answered until it ends.
        assert_eq!(
            s.receive(
                &format!("KL1 PING {id} 1"),
                address(1),
                now + Duration::from_millis(29_500)
            ),
            Some(format!("KL1 KICK {id} 1"))
        );
        assert_eq!(
            s.receive(
                &format!("KL1 PING {id} 1"),
                address(1),
                now + Duration::from_secs(31)
            ),
            None
        );
    }
    #[test]
    fn a_blocked_device_is_refused_with_an_extended_full_that_old_senders_read_as_full() {
        let mut s = Sessions::default();
        let now = Instant::now();
        let phone = address(1);
        s.receive("KL1 CONNECT a", phone, now);
        s.kick(0, 10, now);
        let id = s
            .cooldowns
            .lock()
            .unwrap()
            .block(blocked(phone, None), 10, now)
            .unwrap();
        // Any kind, any port of that address; the reply carries the seconds left (rounded up).
        let soon = now + Duration::from_millis(3200);
        for (message, nonce) in [
            ("KL1 CONNECT n1", "n1"),
            ("KL1 CONNECT n2 MUSIC", "n2"),
            ("KL1 CONNECT n3 MUSIC STEREO", "n3"),
        ] {
            let reply = s.receive(message, address(2), soon).unwrap();
            assert_eq!(reply, format!("KL1 FULL {nonce} BLOCKED 7"));
            assert!(old_sender_sees_full(&reply, nonce), "{reply}");
        }
        assert!(s.peers.iter().all(Option::is_none), "no slot is taken");
        // Another phone still connects.
        assert!(s
            .receive("KL1 CONNECT other", "127.0.0.2:5".parse().unwrap(), soon)
            .unwrap()
            .starts_with("KL1 ACCEPT other "));
        // Accepted again once the cooldown ends.
        let after = now + Duration::from_secs(10);
        assert!(s
            .receive("KL1 CONNECT n4", phone, after)
            .unwrap()
            .starts_with("KL1 ACCEPT n4 "));
        assert!(s.cooldowns.lock().unwrap().list(after).is_empty());
        // "Allow back now" ends one early.
        let id2 = s
            .cooldowns
            .lock()
            .unwrap()
            .block(blocked(address(3), None), 60, now)
            .unwrap();
        assert_ne!(id, id2);
        assert!(s
            .receive("KL1 CONNECT n5", address(3), soon)
            .unwrap()
            .contains(" BLOCKED "));
        assert!(s.cooldowns.lock().unwrap().cancel(id2));
        assert!(!s.cooldowns.lock().unwrap().cancel(id2));
        assert!(s
            .receive("KL1 CONNECT n5", address(3), soon)
            .unwrap()
            .starts_with("KL1 ACCEPT n5 "));
    }
    #[test]
    fn a_blocked_device_is_removed_at_its_hello_on_a_new_address() {
        use base64::Engine as _;
        let mut s = Sessions::default();
        let now = Instant::now();
        let device = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
        let key = crate::devices::device_key(device);
        s.cooldowns
            .lock()
            .unwrap()
            .block(blocked(address(1), Some(&key)), 30, now);
        // Same phone, new address (another Wi-Fi): CONNECT is accepted (nothing known yet) ...
        let moved: SocketAddr = "127.0.0.9:4000".parse().unwrap();
        let id = session_id(&s.receive("KL1 CONNECT m", moved, now).unwrap());
        let name = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode("A");
        let later = now + Duration::from_secs(3);
        // ... and its HELLO removes it at once with the time left.
        assert_eq!(
            s.receive(&format!("KL1 HELLO {id} {device} {name}"), moved, later),
            Some(format!("KL1 KICK {id} 27"))
        );
        assert!(s.peers.iter().all(Option::is_none));
        assert!(s.take_hellos().is_empty());
        // The new address is refused from now on; the list shows one cooldown with both.
        assert_eq!(
            s.receive("KL1 CONNECT again", moved, later),
            Some("KL1 FULL again BLOCKED 27".into())
        );
        let list = s.cooldowns.lock().unwrap().list(later);
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].device_id, key);
        assert_eq!(list[0].seconds, 27);
        // Another device's HELLO is unaffected.
        let other = session_id(&s.receive("KL1 CONNECT o", at(7), later).unwrap());
        assert_eq!(
            s.receive(
                &format!("KL1 HELLO {other} 0123456789abcdef0123456789abcdef {name}"),
                at(7),
                later
            ),
            None
        );
        assert_eq!(s.take_hellos().len(), 1);
    }
    #[test]
    fn cooldowns_replace_expire_and_list_soonest_first() {
        let mut c = Cooldowns::default();
        let now = Instant::now();
        assert_eq!(c.block(blocked(at(1), None), 0, now), None, "Now: none");
        let none = Blocked {
            ip: None,
            ..blocked(at(1), None)
        };
        assert_eq!(c.block(none, 5, now), None, "nothing to recognise it by");
        let a = c
            .block(blocked(at(1), Some("aaaaaaaaaaaa")), 60, now)
            .unwrap();
        let b = c.block(blocked(at(2), None), 5, now).unwrap();
        let list = c.list(now);
        assert_eq!(list.iter().map(|i| i.id).collect::<Vec<_>>(), vec![b, a]);
        assert_eq!(list[1].address, "10.0.0.1");
        assert_eq!((list[0].seconds, list[1].seconds), (5, 60));
        // The same device again replaces its old cooldown.
        let a2 = c
            .block(blocked(at(4), Some("aaaaaaaaaaaa")), 10, now)
            .unwrap();
        assert_eq!(c.list(now).len(), 2);
        assert!(!c.cancel(a));
        assert_eq!(c.for_ip(at(1).ip(), now), None);
        assert_eq!(c.for_ip(at(4).ip(), now), Some(10));
        assert_eq!(c.for_device("aaaaaaaaaaaa", None, now), Some(10));
        assert_eq!(c.for_device("bbbbbbbbbbbb", None, now), None);
        // Expired entries disappear.
        assert_eq!(c.for_ip(at(2).ip(), now + Duration::from_secs(5)), None);
        assert_eq!(c.list(now + Duration::from_secs(6)).len(), 1);
        assert!(c.cancel(a2));
        // Bounded.
        for port in 10..110 {
            c.block(blocked(at(port), None), 60, now);
        }
        assert_eq!(c.list(now).len(), Cooldowns::MAX);
        assert_eq!(seconds_left(now + Duration::from_millis(1), now), 1);
        assert_eq!(seconds_left(now, now + Duration::from_secs(1)), 0);
    }
}
