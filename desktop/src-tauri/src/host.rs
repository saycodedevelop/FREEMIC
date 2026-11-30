use crate::{
    audio,
    browser_audio::Event,
    discovery,
    mixer::Mixer,
    protocol::{Kind, Sessions, MAX_MICS, MONO_PACKET, STEREO_PACKET},
    web_mic,
};
use serde::Serialize;
use std::{
    collections::HashSet,
    io,
    net::SocketAddr,
    net::UdpSocket,
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc, Arc, Mutex,
    },
    thread,
    time::{Duration, Instant},
};
#[derive(Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub running: bool,
    pub uptime_ms: u64,
    pub web_url: String,
    pub web_qr_svg: String,
    pub web_state: String,
    pub web_error: Option<String>,
    /// Encrypted iPhone/Safari pairing relay: "off", "connecting", "ready" or "offline".
    pub web_relay: String,
    pub peers: Vec<PeerInfo>,
    pub output: String,
    pub output_id: String,
    /// Length of the output device's last audio callback in ms (0 until it runs).
    pub output_buffer_ms: f32,
    pub addresses: Vec<String>,
    pub microphones: Vec<String>,
    pub packets: u64,
    pub dropped: u64,
    pub error: Option<String>,
    pub warning: Option<String>,
}
/// One mixer channel in `Status::peers` (contract: docs/MIXER.md).
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PeerInfo {
    /// 1-based mixer slot; the key for `set_channel_gain` / `set_channel_muted`.
    pub slot: usize,
    /// "mic" or "music" (browser channels are always "mic").
    pub kind: &'static str,
    /// "android" (UDP sender) or "browser" (web mic).
    pub transport: &'static str,
    /// Sender IPv4 for Android channels, empty for browser channels.
    pub address: String,
    /// Recent pre-fader peak, 0..1.
    pub level: f32,
    /// PC playout reserve for this channel in ms.
    pub buffer_ms: u32,
    /// Channel fader 0..2 (default 1).
    pub gain: f32,
    /// Channel mute (default false); the sender stays connected.
    pub muted: bool,
    /// Music channel that negotiated stereo (984-byte packets); false for mono channels.
    pub stereo: bool,
}
fn peer_infos(
    sessions: &Sessions,
    browser_sessions: &HashSet<u32>,
    levels: &[f32; MAX_MICS],
    mixer: &Mixer,
) -> Vec<PeerInfo> {
    sessions
        .peers
        .iter()
        .enumerate()
        .filter_map(|(slot, peer)| {
            let peer = peer.as_ref()?;
            let browser = browser_sessions.contains(&peer.id);
            Some(PeerInfo {
                slot: slot + 1,
                kind: if browser {
                    Kind::Mic.as_str()
                } else {
                    peer.kind.as_str()
                },
                transport: if browser { "browser" } else { "android" },
                address: if browser {
                    String::new()
                } else {
                    peer.address.ip().to_string()
                },
                level: levels[slot],
                buffer_ms: mixer.buffer_ms(slot),
                gain: mixer.channel_gain(slot),
                muted: mixer.channel_muted(slot),
                stereo: !browser && peer.stereo,
            })
        })
        .collect()
}
fn reserve_browser(sessions: &mut Sessions, nonce: &str, source: SocketAddr) -> Option<u32> {
    sessions
        .receive(&format!("KL1 CONNECT {nonce}"), source, Instant::now())
        .filter(|message| message.starts_with("KL1 ACCEPT "))
        .and_then(|message| {
            message
                .split(' ')
                .next_back()
                .and_then(|id| id.parse().ok())
        })
}
fn browser_slot(
    sessions: &Sessions,
    owner: u32,
    bytes: &[u8; 504],
    source: SocketAddr,
) -> Option<usize> {
    if u32::from_be_bytes(bytes[4..8].try_into().unwrap()) != owner {
        return None;
    }
    sessions.audio_slot(bytes, source)
}
/// Peak of a mono packet, or the max of L/R of a stereo one.
fn peak(packet: &[u8]) -> f32 {
    if packet.len() != MONO_PACKET && packet.len() != STEREO_PACKET {
        return 0.0;
    }
    packet[24..]
        .as_chunks::<2>()
        .0
        .iter()
        .map(|pcm| (i16::from_be_bytes(*pcm) as f32 / 32768.0).abs())
        .fold(0.0, f32::max)
}
pub struct Runtime {
    stop: Arc<AtomicBool>,
    worker: Option<thread::JoinHandle<()>>,
    pub mixer: Arc<Mixer>,
    output_requests: mpsc::Sender<OutputRequest>,
}
impl Drop for Runtime {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Release);
        if let Some(worker) = self.worker.take() {
            let _ = worker.join();
        }
    }
}
fn socket(port: u16) -> Result<UdpSocket, String> {
    let socket = UdpSocket::bind(("0.0.0.0", port)).map_err(|e| format!("UDP {port}: {e}"))?;
    socket.set_nonblocking(true).map_err(|e| e.to_string())?;
    Ok(socket)
}
pub(crate) fn interfaces() -> Result<Vec<String>, String> {
    let mut addresses: Vec<_> = if_addrs::get_if_addrs()
        .map_err(|e| e.to_string())?
        .into_iter()
        .filter(|i| !i.is_loopback() && i.ip().is_ipv4())
        .map(|i| i.ip().to_string())
        .collect();
    addresses.sort();
    addresses.dedup();
    Ok(addresses)
}
struct OutputRequest {
    id: String,
    deadline: Instant,
    reply: mpsc::SyncSender<Result<(), String>>,
}
impl Runtime {
    pub fn select_output(&self, id: String) -> Result<(), String> {
        let (reply, response) = mpsc::sync_channel(1);
        self.output_requests
            .send(OutputRequest {
                id,
                deadline: Instant::now() + Duration::from_secs(10),
                reply,
            })
            .map_err(|_| "HOST_STOPPED|".to_owned())?;
        response
            .recv_timeout(Duration::from_secs(10))
            .map_err(|_| "OUTPUT_TIMEOUT|".to_owned())?
    }
}
fn switch_output(
    current: &mut Option<audio::Output>,
    mixer: Arc<Mixer>,
    id: &str,
) -> Result<(), String> {
    // Build while the old output is still healthy, but do not start the new callback yet.
    let candidate = audio::open(id, mixer.clone())?;
    let previous = current
        .as_ref()
        .map(|output| output.id.clone())
        .unwrap_or_default();
    // Dropping CPAL's old stream joins its callback before the new SPSC consumer starts.
    drop(current.take());
    match candidate.play() {
        Ok(output) => {
            *current = Some(output);
            Ok(())
        }
        Err(error) => {
            *current = audio::open(&previous, mixer)
                .and_then(audio::Output::play)
                .ok();
            Err(error)
        }
    }
}
fn receive(
    socket: &UdpSocket,
    bytes: &mut [u8],
) -> Result<Option<(usize, std::net::SocketAddr)>, String> {
    match socket.recv_from(bytes) {
        Ok(packet) => Ok(Some(packet)),
        Err(e)
            if e.kind() == io::ErrorKind::WouldBlock
                || e.kind() == io::ErrorKind::ConnectionReset
                || e.raw_os_error() == Some(10040) =>
        {
            Ok(None)
        }
        Err(e) => Err(e.to_string()),
    }
}
pub fn start(
    status: Arc<Mutex<Status>>,
    gain: f32,
    low_latency: bool,
    muted: bool,
    output_id: String,
) -> Result<Runtime, String> {
    *status.lock().unwrap() = Status::default();
    let stop = Arc::new(AtomicBool::new(false));
    let mixer = Arc::new(Mixer::new()?);
    mixer.gain(gain);
    mixer.low_latency(low_latency);
    mixer.mute(muted);
    let worker_stop = stop.clone();
    let worker_mixer = mixer.clone();
    let (ready_tx, ready_rx) = mpsc::sync_channel(1);
    let (output_requests, requests) = mpsc::channel::<OutputRequest>();
    let worker = thread::spawn(move || {
        let result = (|| -> Result<(), String> {
            let control = socket(40100)?;
            let discovery = socket(40101)?;
            let pcm = socket(40102)?;
            let addresses = interfaces()?;
            let initial = audio::open(&output_id, worker_mixer.clone())?.play()?;
            let output = initial.name.clone();
            let mut audio_output = Some(initial);
            let (mdns, warning) = match discovery::advertise() {
                Ok(daemon) => (Some(daemon), None),
                Err(e) => (None, Some(format!("MDNS_FAILED|{e}"))),
            };
            {
                let mut current = status.lock().unwrap();
                // Preserve an output error reported while the audio stream was starting.
                let error = current.error.take();
                *current = Status {
                    running: true,
                    output,
                    output_id,
                    addresses,
                    warning,
                    error,
                    ..Status::default()
                };
            }
            let (browser_events, browser_input) = mpsc::sync_channel::<Event>(256);
            let _web_mic = web_mic::start(status.clone(), browser_events);
            let _ = ready_tx.send(Ok(()));
            let started = Instant::now();
            let browser_source: SocketAddr = "127.0.0.1:0".parse().unwrap();
            let mut browser_sessions = HashSet::new();
            let mut levels = [0.0f32; MAX_MICS];
            let mut sessions = Sessions::default();
            let mut bytes = [0u8; 2048];
            let mut packets = 0u64;
            let mut dropped = 0u64;
            let mut updated = Instant::now();
            let run = (|| -> Result<(), String> {
                while !worker_stop.load(Ordering::Acquire) {
                    if let Ok(request) = requests.try_recv() {
                        if request.deadline < Instant::now() {
                            let _ = request.reply.send(Err("OUTPUT_TIMEOUT|".into()));
                        } else {
                            let result =
                                switch_output(&mut audio_output, worker_mixer.clone(), &request.id);
                            if let Some(output) = audio_output.as_ref() {
                                let mut current = status.lock().unwrap();
                                current.output = output.name.clone();
                                current.output_id = output.id.clone();
                            }
                            let _ = request.reply.send(result);
                            if audio_output.is_none() {
                                return Err("OUTPUT_RECOVERY_FAILED|".into());
                            }
                        }
                    }
                    if let Some(error) = audio_output.as_ref().and_then(audio::Output::error) {
                        return Err(error);
                    }
                    sessions.expire(Instant::now());
                    browser_sessions
                        .retain(|id| sessions.peers.iter().flatten().any(|peer| peer.id == *id));
                    for _ in 0..256 {
                        let Ok(event) = browser_input.try_recv() else {
                            break;
                        };
                        match event {
                            Event::Connect { nonce, reply } => {
                                let id = reserve_browser(&mut sessions, &nonce, browser_source);
                                if let Some(id) = id {
                                    browser_sessions.insert(id);
                                    if let Some(slot) = sessions.peers.iter().position(|peer| {
                                        peer.as_ref().is_some_and(|peer| peer.id == id)
                                    }) {
                                        worker_mixer.peer(slot, id);
                                    }
                                    let _ = reply.send(Ok(id));
                                } else {
                                    let _ = reply.send(Err("full".into()));
                                }
                            }
                            Event::Ping(id) if browser_sessions.contains(&id) => {
                                sessions.receive(
                                    &format!("KL1 PING {id} 0"),
                                    browser_source,
                                    Instant::now(),
                                );
                            }
                            Event::Bye(id) if browser_sessions.remove(&id) => {
                                sessions.receive(
                                    &format!("KL1 BYE {id}"),
                                    browser_source,
                                    Instant::now(),
                                );
                            }
                            Event::Packet { session, bytes }
                                if browser_sessions.contains(&session) =>
                            {
                                if let Some(slot) =
                                    browser_slot(&sessions, session, &bytes, browser_source)
                                {
                                    if worker_mixer.push(slot, bytes.as_ref()) {
                                        packets += 1;
                                        levels[slot] = levels[slot].max(peak(bytes.as_ref()));
                                    } else {
                                        dropped += 1;
                                    }
                                }
                            }
                            _ => {}
                        }
                    }
                    for _ in 0..32 {
                        let Some((length, source)) = receive(&discovery, &mut bytes)? else {
                            break;
                        };
                        let _ = discovery::reply(&discovery, &bytes[..length], source);
                    }
                    for _ in 0..64 {
                        let Some((length, source)) = receive(&control, &mut bytes)? else {
                            break;
                        };
                        if length <= 512 {
                            if discovery::reply(&control, &bytes[..length], source).unwrap_or(false)
                            {
                                continue;
                            }
                            if let Ok(message) = std::str::from_utf8(&bytes[..length]) {
                                if let Some(reply) =
                                    sessions.receive(message, source, Instant::now())
                                {
                                    let _ = control.send_to(reply.as_bytes(), source);
                                }
                            }
                        }
                    }
                    for (slot, peer) in sessions.peers.iter().enumerate() {
                        let (id, stereo) = peer.as_ref().map_or((0, false), |p| (p.id, p.stereo));
                        worker_mixer.session(slot, id, stereo);
                    }
                    for _ in 0..256 {
                        let Some((length, source)) = receive(&pcm, &mut bytes)? else {
                            break;
                        };
                        let packet = &bytes[..length];
                        if let Some(slot) = sessions.audio_slot(packet, source) {
                            if worker_mixer.push(slot, packet) {
                                packets += 1;
                                levels[slot] = levels[slot].max(peak(packet));
                            } else {
                                dropped += 1;
                            }
                        } else {
                            dropped += 1;
                        }
                    }
                    if updated.elapsed() >= Duration::from_millis(200) {
                        let mut s = status.lock().unwrap();
                        s.microphones = sessions
                            .peers
                            .iter()
                            .flatten()
                            .map(|p| p.address.ip().to_string())
                            .collect();
                        s.peers = peer_infos(&sessions, &browser_sessions, &levels, &worker_mixer);
                        s.output_buffer_ms = worker_mixer.callback_frames() as f32 / 48.0;
                        s.uptime_ms = started.elapsed().as_millis() as u64;
                        s.packets = packets;
                        s.dropped = dropped;
                        for level in &mut levels {
                            *level *= 0.45;
                        }
                        updated = Instant::now();
                    }
                    thread::sleep(Duration::from_millis(2));
                }
                Ok(())
            })();
            for slot in 0..MAX_MICS {
                worker_mixer.peer(slot, 0);
            }
            if let Some(daemon) = mdns {
                let _ = daemon.shutdown();
            }
            run
        })();
        if let Err(error) = result {
            let _ = ready_tx.send(Err(error.clone()));
            status.lock().unwrap().error = Some(error);
        }
        let mut s = status.lock().unwrap();
        s.running = false;
        s.microphones.clear();
        s.peers.clear();
    });
    let runtime = Runtime {
        stop,
        worker: Some(worker),
        mixer,
        output_requests,
    };
    match ready_rx.recv_timeout(Duration::from_secs(15)) {
        Ok(Ok(())) => Ok(runtime),
        Ok(Err(e)) => Err(e),
        Err(e) => Err(format!("Host startup: {e}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn browser_and_android_share_eight_slots_and_browser_disconnect_reclaims_a_slot() {
        let mut sessions = Sessions::default();
        let web: SocketAddr = "127.0.0.1:0".parse().unwrap();
        for phone in 0..4 {
            let native: SocketAddr = format!("192.168.1.{}:45000", 20 + phone).parse().unwrap();
            let reply = sessions.receive(
                &format!("KL1 CONNECT android{phone}"),
                native,
                Instant::now(),
            );
            assert!(reply.unwrap().starts_with("KL1 ACCEPT "));
        }
        let first = reserve_browser(&mut sessions, "browser0", web).unwrap();
        for browser in 1..MAX_MICS - 4 {
            assert!(reserve_browser(&mut sessions, &format!("browser{browser}"), web).is_some());
        }
        assert!(reserve_browser(&mut sessions, "browser9", web).is_none());
        sessions.receive(&format!("KL1 BYE {first}"), web, Instant::now());
        assert!(reserve_browser(&mut sessions, "browser9", web).is_some());
    }
    #[test]
    fn ninth_microphone_gets_full_for_android_and_browser() {
        let mut sessions = Sessions::default();
        let web: SocketAddr = "127.0.0.1:0".parse().unwrap();
        for browser in 0..MAX_MICS {
            assert!(reserve_browser(&mut sessions, &format!("browser{browser}"), web).is_some());
        }
        assert!(sessions.peers.iter().all(Option::is_some));
        let native: SocketAddr = "192.168.1.30:45000".parse().unwrap();
        assert_eq!(
            sessions.receive("KL1 CONNECT ninth", native, Instant::now()),
            Some("KL1 FULL ninth".into())
        );
        assert!(reserve_browser(&mut sessions, "browser9", web).is_none());
    }
    #[test]
    fn peer_info_reports_kind_transport_gain_and_mute() {
        let mut sessions = Sessions::default();
        let mixer = Mixer::new().unwrap();
        let web: SocketAddr = "127.0.0.1:0".parse().unwrap();
        let phone: SocketAddr = "192.168.1.21:45000".parse().unwrap();
        let player: SocketAddr = "192.168.1.22:45000".parse().unwrap();
        sessions.receive("KL1 CONNECT mic", phone, Instant::now());
        sessions.receive("KL1 CONNECT song MUSIC", player, Instant::now());
        let browser = reserve_browser(&mut sessions, "web", web).unwrap();
        let browsers = HashSet::from([browser]);
        for (slot, peer) in sessions.peers.iter().enumerate() {
            mixer.peer(slot, peer.as_ref().map_or(0, |p| p.id));
        }
        mixer.set_channel_gain(1, 1.5);
        mixer.set_channel_muted(2, true);
        let mut levels = [0.0; MAX_MICS];
        levels[0] = 0.5;
        let peers = peer_infos(&sessions, &browsers, &levels, &mixer);
        assert_eq!(peers.len(), 3);
        assert_eq!(
            (peers[0].slot, peers[0].kind, peers[0].transport),
            (1, "mic", "android")
        );
        assert_eq!(peers[0].address, "192.168.1.21");
        assert_eq!(
            (peers[0].level, peers[0].gain, peers[0].muted),
            (0.5, 1.0, false)
        );
        assert_eq!(
            (peers[1].slot, peers[1].kind, peers[1].transport),
            (2, "music", "android")
        );
        assert_eq!(peers[1].gain, 1.5);
        assert_eq!(
            (peers[2].slot, peers[2].kind, peers[2].transport),
            (3, "mic", "browser")
        );
        assert_eq!(peers[2].address, "");
        assert!(peers[2].muted);
        let json = serde_json::to_value(&peers[1]).unwrap();
        assert_eq!(
            json,
            serde_json::json!({
                "slot": 2, "kind": "music", "transport": "android",
                "address": "192.168.1.22", "level": 0.0, "bufferMs": 0,
                "gain": 1.5, "muted": false, "stereo": false
            })
        );
        // The slot's next session starts at the defaults again.
        let id = sessions.peers[1].as_ref().unwrap().id;
        sessions.receive(&format!("KL1 BYE {id}"), player, Instant::now());
        sessions.receive("KL1 CONNECT next", player, Instant::now());
        mixer.peer(1, sessions.peers[1].as_ref().unwrap().id);
        let peers = peer_infos(&sessions, &browsers, &levels, &mixer);
        assert_eq!(
            (peers[1].kind, peers[1].gain, peers[1].muted),
            ("mic", 1.0, false)
        );
    }
    #[test]
    fn stereo_music_channel_reports_stereo_and_its_level_is_the_louder_side() {
        let mut sessions = Sessions::default();
        let mixer = Mixer::new().unwrap();
        let player: SocketAddr = "192.168.1.22:45000".parse().unwrap();
        let reply = sessions
            .receive("KL1 CONNECT song MUSIC STEREO", player, Instant::now())
            .unwrap();
        assert!(reply.ends_with(" STEREO"));
        let peers = peer_infos(&sessions, &HashSet::new(), &[0.0; MAX_MICS], &mixer);
        assert!(peers[0].stereo);
        assert_eq!(peers[0].kind, "music");
        let mut packet = [0u8; STEREO_PACKET];
        packet[24..26].copy_from_slice(&1000i16.to_be_bytes());
        // Right side of frame 200 (beyond the first 504 bytes).
        packet[24 + 200 * 4 + 2..24 + 200 * 4 + 4].copy_from_slice(&(-16384i16).to_be_bytes());
        assert_eq!(peak(&packet), 0.5);
        assert_eq!(peak(&packet[..MONO_PACKET]), 1000.0 / 32768.0);
        assert_eq!(peak(&packet[..500]), 0.0);
    }
    #[test]
    fn browser_cannot_send_pcm_for_another_browser_on_the_same_internal_address() {
        let mut sessions = Sessions::default();
        let web: SocketAddr = "127.0.0.1:0".parse().unwrap();
        let first = reserve_browser(&mut sessions, "browser1", web).unwrap();
        let second = reserve_browser(&mut sessions, "browser2", web).unwrap();
        let mut bytes = [0; 504];
        bytes[4..8].copy_from_slice(&second.to_be_bytes());
        assert_eq!(browser_slot(&sessions, first, &bytes, web), None);
        bytes[4..8].copy_from_slice(&first.to_be_bytes());
        assert_eq!(browser_slot(&sessions, first, &bytes, web), Some(0));
    }
}
