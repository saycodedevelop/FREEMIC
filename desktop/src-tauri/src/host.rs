use crate::{
    audio,
    browser_audio::{BrowserShared, Event},
    codec::{CodecTable, TransportSettings},
    devices::{ChannelTable, DeviceMemory},
    discovery,
    link::{LinkCause, LinkCounters, LinkMeter, LinkQuality, LinkStats},
    mixer::{AutoLevel, BufferMode, DuckRole, LatencyPhase, Mixer},
    protocol::{
        kick_message, measure_message, Blocked, CooldownInfo, Cooldowns, Kind, Sessions,
        KICK_WINDOW, MAX_MICS, MONO_PACKET, STEREO_PACKET,
    },
    recording::{Recorder, RecordingInfo},
    sync::{page_state, state_message, Changes, SharedState, SyncTable},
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
    /// Last latency measurement (`measure_latency`), `null` until one is started.
    pub latency: Option<LatencyInfo>,
    /// Recording of the final mix (`start_recording`); "idle" with no file until the first take.
    pub recording: RecordingInfo,
    /// Devices refused for a while after "Disconnect > Block N s", soonest to end first (filled
    /// by `host_status` from the app's list, also while the host is stopped).
    pub cooldowns: Vec<CooldownInfo>,
    /// Music channels with "Lower under voices" are turned down right now (a microphone is heard).
    pub ducking: bool,
    /// 0.8.8: every music channel is turned down right now under the MC's microphone (talk-over).
    pub talking_over: bool,
}
/// `Status::latency` (contract: docs/MIXER.md).
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LatencyInfo {
    /// 1-based slot being or last measured.
    pub slot: usize,
    /// "preparing" (5 s countdown), "measuring", "done" or "failed".
    pub state: &'static str,
    /// Round trip in ms (0.1 ms steps) when done, `null` otherwise.
    pub ms: Option<f32>,
    /// 0..1: share of the 8 sweeps that agree, lower when only just detected (0 unless done).
    pub confidence: f32,
    /// "quiet", "noisy", "silent", "channelGone" or "timeout" when failed, `null` otherwise.
    pub reason: Option<&'static str>,
    /// Whole seconds until the first sweep while preparing (5..1), 0 otherwise.
    pub countdown: u32,
    /// 0..1 while measuring (1 once done), 0 otherwise.
    pub progress: f32,
    /// Agreeing sweeps (done) or sweeps detected (failed), out of 8.
    pub detections: u32,
}
pub fn latency_info(mixer: &Mixer) -> Option<LatencyInfo> {
    let latency = mixer.latency();
    let (state, ms, reason) = match latency.phase {
        LatencyPhase::Idle => return None,
        LatencyPhase::Preparing => ("preparing", None, None),
        LatencyPhase::Measuring => ("measuring", None, None),
        LatencyPhase::Done => ("done", Some((latency.ms * 10.0).round() / 10.0), None),
        LatencyPhase::Failed(failure) => ("failed", None, Some(failure.as_str())),
    };
    Some(LatencyInfo {
        slot: latency.slot + 1,
        state,
        ms,
        confidence: if ms.is_some() {
            latency.confidence
        } else {
            0.0
        },
        reason,
        countdown: if state == "preparing" {
            latency.prepare_left_ms.div_ceil(1000).max(1)
        } else {
            0
        },
        progress: match state {
            "measuring" => (latency.progress * 100.0).round() / 100.0,
            "done" => 1.0,
            _ => 0.0,
        },
        detections: if state == "done" || state == "failed" {
            latency.detections
        } else {
            0
        },
    })
}
/// Who is told to bypass their own processing while a channel is measured (docs/PROTOCOL.md
/// `KL1 MEASURE`): an Android sender gets `ON` at once and every 2 s, then `OFF` three times
/// 250 ms apart once the measurement ends or the slot's session changes; a browser channel is
/// told through its pongs (`browser_session`).
#[derive(Default)]
pub struct MeasureNotifier {
    /// Measured session and, for Android senders, their control address.
    current: Option<(u32, Option<SocketAddr>)>,
    last_on: Option<Instant>,
    /// Pending OFF messages: session, address, how many are left, when the next is due.
    off: Vec<(u32, SocketAddr, u8, Instant)>,
}
impl MeasureNotifier {
    pub const REPEAT_ON: Duration = Duration::from_secs(2);
    pub const OFF_GAP: Duration = Duration::from_millis(250);
    /// `target`: the session being prepared or measured (None when nothing runs). Returns the
    /// control messages to send now.
    pub fn update(
        &mut self,
        target: Option<(u32, Option<SocketAddr>)>,
        now: Instant,
    ) -> Vec<(String, SocketAddr)> {
        if target != self.current {
            if let Some((id, Some(address))) = self.current {
                self.off.push((id, address, 3, now));
            }
            self.current = target;
            self.last_on = None;
        }
        let mut messages = Vec::new();
        if let Some((id, Some(address))) = self.current {
            if self
                .last_on
                .is_none_or(|last| now.duration_since(last) >= Self::REPEAT_ON)
            {
                messages.push((measure_message(id, true), address));
                self.last_on = Some(now);
            }
        }
        for (id, address, left, next) in &mut self.off {
            if now >= *next && *left > 0 {
                messages.push((measure_message(*id, false), *address));
                *left -= 1;
                *next = now + Self::OFF_GAP;
            }
        }
        self.off.retain(|entry| entry.2 > 0);
        messages
    }
    /// Browser session whose pongs say `"measure": true` (0: none).
    pub fn browser_session(&self) -> u32 {
        match self.current {
            Some((id, None)) => id,
            _ => 0,
        }
    }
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
    /// Channel mute (default false); the sender stays connected. With `synced` the sender
    /// shows it and can change it (docs/PROTOCOL.md "STATE / SET").
    pub muted: bool,
    /// `muted` because the sender asked for it with its own mute button: shown as "Mic off".
    pub muted_by_sender: bool,
    /// The sender shows and changes this channel's mute, fader, bass/treble, reverb and echo (0.7.5+
    /// Android microphones and web mics). False for older senders and music channels: the
    /// controls stay on this PC only.
    pub synced: bool,
    /// Music channel that negotiated stereo (984-byte packets); false for mono channels.
    pub stereo: bool,
    /// Custom name given on this PC, else the name the sender announced, else "".
    pub name: String,
    /// True when `name` is a custom name (`set_channel_name`).
    pub custom_name: bool,
    /// Short stable key of the sending device (12 hex characters, a hash of its random id;
    /// "" until it sent HELLO). The key for `forget_device`.
    pub device_id: String,
    /// Bass and treble shelves in dB, -12..12 (default 0).
    pub bass: f32,
    pub treble: f32,
    /// Send into the shared master reverb, 0..1 (default 0).
    pub reverb: f32,
    /// Send into the shared karaoke echo, 0..1 (default 0).
    pub echo: f32,
    /// Vocal removal active (stereo channels only; always false for mono ones).
    pub vocal_removal: bool,
    /// Key change in semitones, -6..6 (default 0; music channels only, always 0 for mics).
    pub pitch: i32,
    /// Playout buffer mode: "auto" (default; microphones follow the Low latency switch, music
    /// is stable), "low" or "stable". `buffer_ms` shows the effect.
    pub buffer_mode: BufferMode,
    /// Pop & wind filter on (microphone channels only; default on, always false for music).
    pub pop_filter: bool,
    /// Feedback suppression on (microphone channels only; default on, always false for music).
    pub feedback: bool,
    /// Feedback notches in use right now (0..8; engaged or still releasing, so it stays above 0
    /// for several seconds after a howl). Always 0 for music. The dashboard shows "Stopping
    /// feedback" while it is above 0.
    pub feedback_active: u32,
    /// Auto level: "off", "light" (default for microphones) or "medium"; always "off" for music.
    pub auto_level: AutoLevel,
    /// The sender's device is banned (`set_device_banned`): connected, but its audio is never
    /// played and its requests are ignored (docs/MIXER.md "Disconnect and ban").
    pub banned: bool,
    /// Format of the channel's audio right now: "pcm", "opus" (0.8.3) or "" before its first packet.
    pub codec: &'static str,
    /// Music channel turned down while microphones are heard (`set_channel_duck`, 0.8); always
    /// false for microphones.
    pub duck: bool,
    /// The MC's microphone (`set_channel_talkover`, 0.8.8): every music channel goes down while it
    /// talks; always false for music.
    pub talkover: bool,
    /// Signal light (0.8.4): "good", "fair" or "poor" from the channel's dropouts in the last 10 s.
    pub signal: LinkQuality,
    /// Main cause of a "fair" or "poor" light (0.8.5): "wifi-lost", "wifi-late", "phone",
    /// "weak-wifi" or "" (green, or nothing explains it).
    pub signal_cause: LinkCause,
    /// What happened in the last 10 s (0.8.5): dropouts, packets lost / recovered / late, blocks
    /// the phone paused, and its Wi-Fi signal (dBm) when it reports one.
    pub link: LinkStats,
    /// The channel's audio is encrypted on the network (0.9.1): always for browser channels
    /// (WebRTC), for Android ones once their packets arrive sealed (`KL1 KEY`). False for an Android
    /// channel from an app older than 0.9.1, and before its first packet.
    pub encrypted: bool,
}
fn peer_infos(
    sessions: &Sessions,
    browser_sessions: &HashSet<u32>,
    levels: &[f32; MAX_MICS],
    mixer: &Mixer,
    table: &ChannelTable,
    syncs: &SyncTable,
    banned: &[bool; MAX_MICS],
) -> Vec<PeerInfo> {
    sessions
        .peers
        .iter()
        .enumerate()
        .filter_map(|(slot, peer)| {
            let peer = peer.as_ref()?;
            let browser = browser_sessions.contains(&peer.id);
            let stereo = !browser && peer.stereo;
            let music = !browser && peer.kind == Kind::Music;
            let dsp = mixer.channel_dsp(slot);
            let meta = table.slots.get(slot).filter(|m| m.session == peer.id);
            let sync = syncs.get(slot, peer.id);
            let muted = mixer.channel_muted(slot);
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
                muted,
                muted_by_sender: muted && sync.is_some_and(|s| s.muted_by_sender),
                synced: sync.is_some_and(|s| s.synced),
                stereo,
                name: meta.map(|m| m.name()).unwrap_or_default(),
                custom_name: meta.is_some_and(|m| m.custom_name.is_some()),
                device_id: meta.and_then(|m| m.device.clone()).unwrap_or_default(),
                bass: dsp.bass,
                treble: dsp.treble,
                reverb: dsp.reverb,
                echo: dsp.echo,
                vocal_removal: stereo && dsp.vocal_removal,
                pitch: if music { dsp.pitch } else { 0 },
                buffer_mode: meta.map_or(BufferMode::Auto, |m| m.buffer_mode),
                pop_filter: !music && mixer.channel_pop_filter(slot),
                feedback: !music && mixer.channel_feedback(slot),
                feedback_active: if music {
                    0
                } else {
                    mixer.channel_feedback_active(slot)
                },
                auto_level: if music {
                    AutoLevel::Off
                } else {
                    mixer.channel_auto_level(slot)
                },
                banned: banned[slot],
                duck: music && mixer.channel_duck(slot) == DuckRole::Lowered,
                talkover: !music && mixer.channel_duck(slot) == DuckRole::Talkover,
                codec: match mixer.channel_format(slot) {
                    1 => "pcm",
                    2 | 3 => "opus",
                    _ => "",
                },
                signal: meta.map_or(LinkQuality::Good, |m| m.link.quality),
                signal_cause: meta.map_or(LinkCause::None, |m| m.link.cause),
                link: meta.map_or(LinkStats::default(), |m| m.link.stats),
                encrypted: browser || peer.encrypted,
            })
        })
        .collect()
}
/// Music-only settings (ducking): "NOT_MUSIC|" for a microphone or an empty slot (0-based `slot`).
pub fn require_music(mixer: &Mixer, table: &ChannelTable, slot: usize) -> Result<(), String> {
    if mixer.channel_live(slot) && table.is_music(slot) {
        Ok(())
    } else {
        Err("NOT_MUSIC|".into())
    }
}
/// Microphone-only settings (pop & wind filter, feedback suppression, auto level): "NOT_MIC|" for a
/// music channel or an empty slot (0-based `slot`).
pub fn require_mic(mixer: &Mixer, table: &ChannelTable, slot: usize) -> Result<(), String> {
    if mixer.channel_live(slot) && table.is_mic(slot) {
        Ok(())
    } else {
        Err("NOT_MIC|".into())
    }
}
/// The shared settings of a slot as the mixer applies them; a banned device is told it is muted
/// (its audio is never played).
fn shared_state(mixer: &Mixer, slot: usize, banned: bool) -> SharedState {
    let dsp = mixer.channel_dsp(slot);
    SharedState {
        muted: banned || mixer.channel_muted(slot),
        gain: mixer.channel_gain(slot),
        bass: dsp.bass,
        treble: dsp.treble,
        reverb: dsp.reverb,
        echo: dsp.echo,
    }
}
/// A sender's SET, applied like a dashboard change (and remembered for its device).
fn apply_request(
    slot: usize,
    changes: Changes,
    mixer: &Mixer,
    table: &ChannelTable,
    memory: &mut DeviceMemory,
) {
    if let Some(muted) = changes.muted {
        mixer.set_channel_muted(slot, muted);
    }
    if let Some(gain) = changes.gain {
        mixer.set_channel_gain(slot, gain);
    }
    if changes.bass.is_some() || changes.treble.is_some() {
        let dsp = mixer.channel_dsp(slot);
        mixer.set_channel_eq(
            slot,
            changes.bass.unwrap_or(dsp.bass),
            changes.treble.unwrap_or(dsp.treble),
        );
    }
    if let Some(reverb) = changes.reverb {
        mixer.set_channel_reverb(slot, reverb);
    }
    if let Some(echo) = changes.echo {
        mixer.set_channel_echo(slot, echo);
    }
    if changes.gain.is_some()
        || changes.bass.is_some()
        || changes.treble.is_some()
        || changes.reverb.is_some()
        || changes.echo.is_some()
    {
        table.remember(slot, mixer, memory);
    }
}
/// When a removed sender may connect again.
fn rejoin_at(now: Instant, seconds: u32) -> Instant {
    now + Duration::from_secs(u64::from(seconds))
}
/// Until when a removed page's pings are answered with the kick (the cooldown, at least
/// [`KICK_WINDOW`]).
fn kick_until(now: Instant, seconds: u32) -> Instant {
    rejoin_at(now, seconds).max(now + KICK_WINDOW)
}
/// The senders' SET requests, applied like dashboard changes (and remembered for the device).
/// A banned device's requests are confirmed (the ack moves, so the sender stops repeating them
/// and shows this PC's state) but never applied.
fn apply_requests(
    requests: impl IntoIterator<Item = (usize, u32, u32, Changes)>,
    syncs: &mut SyncTable,
    banned: &[bool; MAX_MICS],
    mixer: &Mixer,
    table: &Mutex<ChannelTable>,
    memory: &Mutex<DeviceMemory>,
) {
    for (slot, id, request, changes) in requests {
        let changes = syncs.receive(slot, id, request, changes);
        if banned.get(slot).copied().unwrap_or(false) {
            if let Some(entry) = syncs.slots.get_mut(slot) {
                entry.muted_by_sender = false;
            }
            continue;
        }
        if let Some(changes) = changes {
            apply_request(
                slot,
                changes,
                mixer,
                &table.lock().unwrap(),
                &mut memory.lock().unwrap(),
            );
        }
    }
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
/// Peak of a mono PCM packet, or the max of L/R of a stereo one; 0 for Opus (the mixer measures
/// what it decodes: [`Mixer::take_peak`]).
fn peak(packet: &[u8]) -> f32 {
    if (packet.len() != MONO_PACKET && packet.len() != STEREO_PACKET) || packet[23] != 1 {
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
    /// Names and device identities per slot (lock before `devices`).
    pub channels: Arc<Mutex<ChannelTable>>,
    pub devices: Arc<Mutex<DeviceMemory>>,
    /// Shared channel settings per slot (the worker talks to the senders).
    pub syncs: Arc<Mutex<SyncTable>>,
    /// Recording of the final mix; the worker ends a take when the host stops.
    pub recorder: Arc<Mutex<Recorder>>,
    output_requests: mpsc::Sender<OutputRequest>,
    /// "Disconnect" requests (0-based slot, cooldown seconds) for the worker, which owns the
    /// session table.
    kicks: Arc<Mutex<Vec<(usize, u32)>>>,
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
    // Senders on the PC's own Wi-Fi find it first (docs/HOTSPOT.md).
    crate::hotspot::put_hotspot_first(&mut addresses);
    Ok(addresses)
}
struct OutputRequest {
    id: String,
    deadline: Instant,
    reply: mpsc::SyncSender<Result<(), String>>,
}
impl Runtime {
    /// "Disconnect" (0-based slot): the worker removes the sender within a loop (a few ms), tells
    /// it with `KL1 KICK` (a web mic with its next ping) and, for `seconds > 0`, refuses the
    /// device that long. "CHANNEL_EMPTY|" for an empty slot.
    pub fn disconnect(&self, index: usize, seconds: u32) -> Result<(), String> {
        if !self.mixer.channel_live(index) {
            return Err("CHANNEL_EMPTY|".into());
        }
        self.kicks.lock().unwrap().push((index, seconds));
        Ok(())
    }
    /// The dashboard's channel mute (0-based slot): silent here at once; a sender that shares
    /// its settings sees it through the worker (KL1 STATE / the web mic's pong).
    pub fn set_channel_muted(&self, index: usize, muted: bool) {
        self.syncs.lock().unwrap().host_muted(index);
        self.mixer.set_channel_muted(index, muted);
    }
    /// After a dashboard change to a channel: remembers its settings for its device.
    pub fn remember(&self, index: usize) {
        let table = self.channels.lock().unwrap();
        table.remember(index, &self.mixer, &mut self.devices.lock().unwrap());
    }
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
#[allow(clippy::too_many_arguments)]
pub fn start(
    status: Arc<Mutex<Status>>,
    gain: f32,
    low_latency: bool,
    muted: bool,
    output_id: String,
    devices: Arc<Mutex<DeviceMemory>>,
    cooldowns: Arc<Mutex<Cooldowns>>,
    transport: Arc<Mutex<TransportSettings>>,
) -> Result<Runtime, String> {
    *status.lock().unwrap() = Status::default();
    let stop = Arc::new(AtomicBool::new(false));
    let mixer = Arc::new(Mixer::new()?);
    mixer.gain(gain);
    mixer.low_latency(low_latency);
    mixer.mute(muted);
    let worker_stop = stop.clone();
    let worker_mixer = mixer.clone();
    let channels = Arc::new(Mutex::new(ChannelTable::default()));
    let worker_channels = channels.clone();
    let syncs = Arc::new(Mutex::new(SyncTable::default()));
    let worker_syncs = syncs.clone();
    let recorder = Arc::new(Mutex::new(Recorder::default()));
    let worker_recorder = recorder.clone();
    let recording_info = recorder.lock().unwrap().info_handle();
    let worker_devices = devices.clone();
    let kicks = Arc::new(Mutex::new(Vec::<(usize, u32)>::new()));
    let worker_kicks = kicks.clone();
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
            let browser_shared = Arc::new(BrowserShared::default());
            let _web_mic = web_mic::start(status.clone(), browser_events, browser_shared.clone());
            let mut browser_requests = Vec::new();
            // Emission counter for the web mic pongs' "state".
            let mut emissions = 0u64;
            let mut notifier = MeasureNotifier::default();
            let _ = ready_tx.send(Ok(()));
            let started = Instant::now();
            let browser_source: SocketAddr = "127.0.0.1:0".parse().unwrap();
            let mut browser_sessions = HashSet::new();
            let mut levels = [0.0f32; MAX_MICS];
            let mut sessions = Sessions::with_cooldowns(cooldowns);
            // Audio transport per slot (0.8.3; docs/PROTOCOL.md "CODECS / CODEC").
            let mut codecs = CodecTable::default();
            // Signal light per slot (0.8.4).
            let mut meters: [LinkMeter; MAX_MICS] = Default::default();
            // Where each slot's audio comes from (session, address), for resend requests (0.8.5).
            let mut audio_from: [Option<(u32, SocketAddr)>; MAX_MICS] = [None; MAX_MICS];
            // Slots whose device is banned (looked up every loop: a ban applies at once).
            let mut banned = [false; MAX_MICS];
            let mut bytes = [0u8; 2048];
            let mut packets = 0u64;
            let mut dropped = 0u64;
            let mut updated = Instant::now();
            let mut flushed = Instant::now();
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
                            Event::Ping { session: id, set } if browser_sessions.contains(&id) => {
                                sessions.receive(
                                    &format!("KL1 PING {id} 0"),
                                    browser_source,
                                    Instant::now(),
                                );
                                let slot = sessions.peers.iter().position(|peer| {
                                    peer.as_ref().is_some_and(|peer| peer.id == id)
                                });
                                if let (Some(slot), Some((request, changes))) = (slot, set) {
                                    if browser_requests.len() < 4 * MAX_MICS {
                                        browser_requests.push((slot, id, request, changes));
                                    }
                                }
                            }
                            Event::Bye(id) if browser_sessions.remove(&id) => {
                                sessions.receive(
                                    &format!("KL1 BYE {id}"),
                                    browser_source,
                                    Instant::now(),
                                );
                            }
                            Event::Hello { session, hello }
                                if browser_sessions.contains(&session) =>
                            {
                                let slot = sessions.peers.iter().position(|peer| {
                                    peer.as_ref().is_some_and(|peer| peer.id == session)
                                });
                                let now = Instant::now();
                                let blocked = sessions.cooldowns.lock().unwrap().for_device(
                                    &hello.device,
                                    None,
                                    now,
                                );
                                if let (Some(slot), Some(seconds)) = (slot, blocked) {
                                    // A blocked browser is only recognised by its hello.
                                    sessions.kick(slot, seconds, now);
                                    browser_sessions.remove(&session);
                                    browser_shared.kicks.lock().unwrap().insert(
                                        session,
                                        (rejoin_at(now, seconds), kick_until(now, seconds)),
                                    );
                                } else if let Some(slot) = slot {
                                    let mut table = worker_channels.lock().unwrap();
                                    // Browser: always a mono mic. The HELLO may come before
                                    // the loop below saw the session: start it here first, so
                                    // the remembered settings are not reset afterwards.
                                    worker_mixer.session(slot, session, false);
                                    if table.sync(slot, session, false) {
                                        table.start_session(slot, &worker_mixer);
                                    }
                                    table.identify(
                                        slot,
                                        session,
                                        hello,
                                        &mut worker_devices.lock().unwrap(),
                                        &worker_mixer,
                                    );
                                }
                            }
                            Event::Packet { session, bytes }
                                if browser_sessions.contains(&session) =>
                            {
                                if let Some(slot) =
                                    browser_slot(&sessions, session, &bytes, browser_source)
                                        .filter(|slot| !banned[*slot])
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
                    let requested = std::mem::take(&mut *worker_kicks.lock().unwrap());
                    for (slot, seconds) in requested {
                        let now = Instant::now();
                        let Some(peer) = sessions.peers.get(slot).and_then(Option::as_ref) else {
                            continue;
                        };
                        let browser = browser_sessions.contains(&peer.id);
                        let kind = if !browser && peer.kind == Kind::Music {
                            Kind::Music
                        } else {
                            Kind::Mic
                        };
                        let (device, name) = {
                            let table = worker_channels.lock().unwrap();
                            let meta = table.slots.get(slot).filter(|m| m.session == peer.id);
                            (
                                meta.and_then(|m| m.device.clone()),
                                meta.map(|m| m.name()).unwrap_or_default(),
                            )
                        };
                        let Some((id, address)) = sessions.kick(slot, seconds, now) else {
                            continue;
                        };
                        sessions.cooldowns.lock().unwrap().block(
                            Blocked {
                                device,
                                ip: (!browser).then_some(address.ip()),
                                name,
                                kind: kind.as_str(),
                                transport: if browser { "browser" } else { "android" },
                                slot: slot + 1,
                            },
                            seconds,
                            now,
                        );
                        if browser {
                            browser_sessions.remove(&id);
                            browser_shared
                                .kicks
                                .lock()
                                .unwrap()
                                .insert(id, (rejoin_at(now, seconds), kick_until(now, seconds)));
                        } else {
                            // Twice (UDP may drop one); later PINGs of the session get it too.
                            let message = kick_message(id, seconds);
                            for _ in 0..2 {
                                let _ = control.send_to(message.as_bytes(), address);
                            }
                        }
                    }
                    browser_shared
                        .kicks
                        .lock()
                        .unwrap()
                        .retain(|_, (_, until)| *until > Instant::now());
                    {
                        // A new session resets the slot's controls (mixer) and its name and
                        // identity (table); its HELLO then restores what the device remembers.
                        let mut table = worker_channels.lock().unwrap();
                        for (slot, peer) in sessions.peers.iter().enumerate() {
                            let (id, stereo) =
                                peer.as_ref().map_or((0, false), |p| (p.id, p.stereo));
                            let music = peer.as_ref().is_some_and(|p| {
                                p.kind == Kind::Music && !browser_sessions.contains(&p.id)
                            });
                            worker_mixer.session(slot, id, stereo);
                            if table.sync(slot, id, music) {
                                table.start_session(slot, &worker_mixer);
                            }
                        }
                        let hellos = sessions.take_hellos();
                        let mut memory = worker_devices.lock().unwrap();
                        for (slot, id, hello) in hellos {
                            table.identify(slot, id, hello, &mut memory, &worker_mixer);
                        }
                        for (slot, meta) in table.slots.iter().enumerate() {
                            banned[slot] = meta.session != 0
                                && meta.device.as_deref().is_some_and(|d| memory.is_banned(d));
                        }
                    }
                    {
                        // Shared settings: apply the senders' requests like dashboard changes,
                        // then tell them what this PC applies (on change, at most 10 per
                        // second, plus a snapshot every 3 s).
                        let mut syncs = worker_syncs.lock().unwrap();
                        for (slot, peer) in sessions.peers.iter().enumerate() {
                            syncs.sync(slot, peer.as_ref().map_or(0, |p| p.id));
                        }
                        let requests = sessions.take_set_requests();
                        apply_requests(
                            requests.into_iter().chain(browser_requests.drain(..)),
                            &mut syncs,
                            &banned,
                            &worker_mixer,
                            &worker_channels,
                            &worker_devices,
                        );
                        let now = Instant::now();
                        let mut pages = browser_shared.states.lock().unwrap();
                        pages.retain(|id, _| browser_sessions.contains(id));
                        for (slot, peer) in sessions.peers.iter().enumerate() {
                            let Some(peer) = peer else { continue };
                            let state = shared_state(&worker_mixer, slot, banned[slot]);
                            let Some((version, ack, state)) =
                                syncs.slots[slot].outgoing(state, now)
                            else {
                                continue;
                            };
                            if browser_sessions.contains(&peer.id) {
                                emissions += 1;
                                pages.insert(peer.id, (emissions, page_state(version, ack, state)));
                            } else {
                                let message = state_message(peer.id, version, ack, state);
                                let _ = control.send_to(message.as_bytes(), peer.address);
                            }
                        }
                    }
                    {
                        // Audio transport: answer Opus announcements and tell each such sender its
                        // format (PCM / Opus 10 ms, with the previous packet from 0.8.7 senders)
                        // until its packets follow.
                        for announcement in sessions.take_codec_announcements() {
                            let slot = announcement.slot;
                            codecs.slots[slot].announce(announcement.id, announcement.red);
                            // 0.8.5: the sender resends missing PCM packets on request (0.8.7, RED:
                            // Opus packets too).
                            let current = sessions.peers[slot].as_ref().map(|p| p.id);
                            if announcement.resend && current == Some(announcement.id) {
                                worker_mixer.set_resend(slot, true, announcement.red);
                            }
                        }
                        let settings = *transport.lock().unwrap();
                        let now = Instant::now();
                        for (slot, peer) in sessions.peers.iter().enumerate() {
                            let sync = &mut codecs.slots[slot];
                            let Some(peer) = peer else {
                                sync.sync(0);
                                continue;
                            };
                            sync.sync(peer.id);
                            sync.observe(worker_mixer.channel_missing(slot), now);
                            let wanted =
                                sync.wanted(settings, peer.kind == Kind::Music, peer.stereo);
                            let format = worker_mixer.channel_format(slot);
                            if let Some(message) = sync.outgoing(wanted, format, now) {
                                let _ = control.send_to(message.as_bytes(), peer.address);
                            }
                        }
                    }
                    for _ in 0..256 {
                        let Some((length, source)) = receive(&pcm, &mut bytes)? else {
                            break;
                        };
                        // 0.9.1: sealed packets are opened in place (KLA1 again, 16 bytes shorter).
                        let opened = sessions.open_audio(&mut bytes[..length], source);
                        if let Some((slot, length)) = opened {
                            let packet = &bytes[..length];
                            if banned[slot] {
                                // A banned device is never played.
                                continue;
                            }
                            if worker_mixer.push(slot, packet) {
                                packets += 1;
                                let level = peak(packet).max(worker_mixer.take_peak(slot));
                                levels[slot] = levels[slot].max(level);
                                let id = sessions.peers[slot].as_ref().map_or(0, |p| p.id);
                                audio_from[slot] = Some((id, source));
                            } else {
                                dropped += 1;
                            }
                        } else {
                            dropped += 1;
                        }
                    }
                    // Opus gaps that waited long enough for a resent packet go on (0.8.7).
                    for slot in 0..MAX_MICS {
                        worker_mixer.flush(slot);
                    }
                    // Resend (0.8.5): ask the senders for missing packets, at once and every
                    // 20 ms, at the address their audio comes from.
                    for (slot, peer) in sessions.peers.iter().enumerate() {
                        let Some(peer) = peer else {
                            continue;
                        };
                        let Some((id, address)) = audio_from[slot] else {
                            continue;
                        };
                        if id != peer.id {
                            continue;
                        }
                        for _ in 0..4 {
                            let Some(request) = worker_mixer.resend_request(slot) else {
                                break;
                            };
                            let _ = pcm.send_to(&request, address);
                        }
                    }
                    // Latency analysis: at most one FFT pair per loop, never on the audio thread.
                    worker_mixer.analyze_latency(started.elapsed().as_millis() as i64);
                    // Sender cooperation (KL1 MEASURE / browser pongs) while preparing or measuring.
                    let latency = worker_mixer.latency();
                    let target = match latency.phase {
                        LatencyPhase::Preparing | LatencyPhase::Measuring => sessions
                            .peers
                            .get(latency.slot)
                            .and_then(Option::as_ref)
                            .map(|peer| {
                                let android = !browser_sessions.contains(&peer.id);
                                (peer.id, android.then_some(peer.address))
                            }),
                        _ => None,
                    };
                    for (message, address) in notifier.update(target, Instant::now()) {
                        let _ = control.send_to(message.as_bytes(), address);
                    }
                    browser_shared
                        .measuring
                        .store(notifier.browser_session(), Ordering::Release);
                    if flushed.elapsed() >= Duration::from_secs(1) {
                        let _ = worker_devices.lock().unwrap().flush();
                        flushed = Instant::now();
                    }
                    if updated.elapsed() >= Duration::from_millis(200) {
                        {
                            // Signal light: each channel's last 10 s, and the main cause (0.8.5).
                            let now = Instant::now();
                            let mut table = worker_channels.lock().unwrap();
                            for (slot, peer) in sessions.peers.iter().enumerate() {
                                let meter = &mut meters[slot];
                                let Some(peer) = peer else {
                                    meter.sync(0);
                                    continue;
                                };
                                meter.sync(peer.id);
                                let (lost, recovered, late) = worker_mixer.channel_link(slot);
                                let counts = LinkCounters {
                                    missing: worker_mixer.channel_missing(slot),
                                    lost,
                                    recovered,
                                    late,
                                    paused: peer.paused,
                                };
                                let report = meter.observe(counts, peer.rssi, now);
                                if let Some(meta) =
                                    table.slots.get_mut(slot).filter(|m| m.session == peer.id)
                                {
                                    meta.link = report;
                                }
                            }
                        }
                        let peers = peer_infos(
                            &sessions,
                            &browser_sessions,
                            &levels,
                            &worker_mixer,
                            &worker_channels.lock().unwrap(),
                            &worker_syncs.lock().unwrap(),
                            &banned,
                        );
                        let mut s = status.lock().unwrap();
                        s.microphones = sessions
                            .peers
                            .iter()
                            .flatten()
                            .map(|p| p.address.ip().to_string())
                            .collect();
                        s.peers = peers;
                        s.latency = latency_info(&worker_mixer);
                        s.recording = recording_info.lock().unwrap().clone();
                        s.output_buffer_ms = worker_mixer.callback_frames() as f32 / 48.0;
                        s.ducking = worker_mixer.ducking();
                        s.talking_over = worker_mixer.talking_over();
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
            // The host stops: the take ends normally (its file is finalized and kept).
            worker_recorder.lock().unwrap().stop();
            // A measurement in progress ends with the host: switch its sender back at once (the
            // sender's own 20 s timeout covers a lost datagram).
            for (message, address) in notifier.update(None, Instant::now()) {
                let _ = control.send_to(message.as_bytes(), address);
            }
            for slot in 0..MAX_MICS {
                worker_mixer.peer(slot, 0);
            }
            let _ = worker_devices.lock().unwrap().flush();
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
        s.latency = None;
        s.recording = worker_recorder.lock().unwrap().info();
    });
    let runtime = Runtime {
        stop,
        worker: Some(worker),
        mixer,
        channels,
        devices,
        syncs,
        recorder,
        output_requests,
        kicks,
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
        let peers = peer_infos(
            &sessions,
            &browsers,
            &levels,
            &mixer,
            &ChannelTable::default(),
            &SyncTable::default(),
            &[false; MAX_MICS],
        );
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
        // 0.9.1: Android audio counts as encrypted only after a key; the web microphone always is (WebRTC).
        assert!(!peers[0].encrypted && peers[2].encrypted);
        let json = serde_json::to_value(&peers[1]).unwrap();
        assert_eq!(
            json,
            serde_json::json!({
                "slot": 2, "kind": "music", "transport": "android",
                "address": "192.168.1.22", "level": 0.0, "bufferMs": 0,
                "gain": 1.5, "muted": false, "mutedBySender": false, "synced": false, "stereo": false,
                "name": "", "customName": false, "deviceId": "",
                "bass": 0.0, "treble": 0.0, "reverb": 0.0, "echo": 0.0, "vocalRemoval": false,
                "pitch": 0, "bufferMode": "auto", "popFilter": false,
                "feedback": false, "feedbackActive": 0, "autoLevel": "off", "banned": false, "duck": false, "talkover": false, "codec": "", "encrypted": false, "signal": "good", "signalCause": "", "link": { "dropouts": 0, "lost": 0, "recovered": 0, "late": 0, "paused": 0, "rssi": null }
            })
        );
        // The slot's next session starts at the defaults again.
        let id = sessions.peers[1].as_ref().unwrap().id;
        sessions.receive(&format!("KL1 BYE {id}"), player, Instant::now());
        sessions.receive("KL1 CONNECT next", player, Instant::now());
        mixer.peer(1, sessions.peers[1].as_ref().unwrap().id);
        let peers = peer_infos(
            &sessions,
            &browsers,
            &levels,
            &mixer,
            &ChannelTable::default(),
            &SyncTable::default(),
            &[false; MAX_MICS],
        );
        assert_eq!(
            (peers[1].kind, peers[1].gain, peers[1].muted),
            ("mic", 1.0, false)
        );
    }
    #[test]
    fn sender_requests_apply_like_dashboard_changes_and_peer_info_shows_who_muted() {
        let mut sessions = Sessions::default();
        let mixer = Mixer::new().unwrap();
        let mut syncs = SyncTable::default();
        let mut table = ChannelTable::default();
        let mut memory = DeviceMemory::default();
        let now = Instant::now();
        for port in 1..=3u16 {
            let source: SocketAddr = format!("192.168.1.{port}:45000").parse().unwrap();
            sessions.receive(&format!("KL1 CONNECT m{port}"), source, now);
        }
        let ids: Vec<u32> = sessions.peers.iter().flatten().map(|p| p.id).collect();
        for (slot, id) in ids.iter().enumerate() {
            mixer.peer(slot, *id);
            syncs.sync(slot, *id);
            table.sync(slot, *id, false);
        }
        let device = crate::devices::hello("0123456789abcdef", Some("Phone")).unwrap();
        table.identify(0, ids[0], device.clone(), &mut memory, &mixer);
        let info = |syncs: &SyncTable| {
            peer_infos(
                &sessions,
                &HashSet::new(),
                &[0.0; MAX_MICS],
                &mixer,
                &table,
                syncs,
                &[false; MAX_MICS],
            )
            .iter()
            .map(|p| (p.muted, p.muted_by_sender, p.synced))
            .collect::<Vec<_>>()
        };
        // Slot 1: the phone mutes itself and raises volume and bass.
        let request = Changes {
            muted: Some(true),
            gain: Some(1.5),
            bass: Some(6.0),
            ..Changes::default()
        };
        let changes = syncs.receive(0, ids[0], 1, request).unwrap();
        apply_request(0, changes, &mixer, &table, &mut memory);
        assert_eq!(
            shared_state(&mixer, 0, false),
            SharedState {
                muted: true,
                gain: 1.5,
                bass: 6.0,
                ..SharedState::default()
            }
        );
        assert_eq!(memory.get(&device.device).map(|s| s.gain), Some(1.5));
        let (version, ack, state) = syncs.slots[0]
            .outgoing(shared_state(&mixer, 0, false), now)
            .unwrap();
        assert_eq!(
            state_message(ids[0], version, ack, state),
            format!(
                "KL1 STATE {} 1 1 muted=1 gain=1.50 bass=6.0 treble=0.0 reverb=0.00 echo=0.00",
                ids[0]
            )
        );
        // Slot 2: shares, muted here. Slot 3: an older phone (never sent SET), muted here.
        syncs.receive(1, ids[1], 0, Changes::default());
        mixer.set_channel_muted(1, true);
        mixer.set_channel_muted(2, true);
        assert_eq!(
            info(&syncs),
            vec![
                (true, true, true),
                (true, false, true),
                (true, false, false)
            ]
        );
        assert_eq!(
            syncs.slots[2].outgoing(shared_state(&mixer, 2, false), now),
            None
        );
        // Unmuted on this PC: the next STATE says so, and it is no longer the phone's mute.
        syncs.host_muted(0);
        mixer.set_channel_muted(0, false);
        let later = now + crate::sync::MIN_GAP;
        let (_, _, state) = syncs.slots[0]
            .outgoing(shared_state(&mixer, 0, false), later)
            .unwrap();
        assert!(!state.muted);
        assert_eq!(info(&syncs)[0], (false, false, true));
    }
    #[test]
    fn a_banned_channel_is_shown_muted_and_its_requests_are_confirmed_but_ignored() {
        let mut sessions = Sessions::default();
        let mixer = Mixer::new().unwrap();
        let mut syncs = SyncTable::default();
        let table = Mutex::new(ChannelTable::default());
        let memory = Mutex::new(DeviceMemory::default());
        let now = Instant::now();
        for port in 1..=2u16 {
            let source: SocketAddr = format!("192.168.1.{port}:45000").parse().unwrap();
            sessions.receive(&format!("KL1 CONNECT b{port}"), source, now);
        }
        let ids: Vec<u32> = sessions.peers.iter().flatten().map(|p| p.id).collect();
        for (slot, id) in ids.iter().enumerate() {
            mixer.peer(slot, *id);
            syncs.sync(slot, *id);
            table.lock().unwrap().sync(slot, *id, false);
        }
        let mut banned = [false; MAX_MICS];
        banned[0] = true;
        // The banned phone unmutes itself and raises its volume; the other one does the same.
        let request = Changes {
            muted: Some(false),
            gain: Some(1.8),
            ..Changes::default()
        };
        apply_requests(
            [(0, ids[0], 3, request), (1, ids[1], 1, request)],
            &mut syncs,
            &banned,
            &mixer,
            &table,
            &memory,
        );
        assert_eq!(mixer.channel_gain(0), 1.0, "ignored");
        assert_eq!(mixer.channel_gain(1), 1.8, "applied");
        // Confirmed (ack 3) with this PC's values, muted: the phone shows "Muted by the main
        // device" and stops repeating the request.
        let (_, ack, state) = syncs.slots[0]
            .outgoing(shared_state(&mixer, 0, banned[0]), now)
            .unwrap();
        assert_eq!(ack, 3);
        assert!(state.muted && state.gain == 1.0);
        assert!(!syncs.slots[0].muted_by_sender);
        let infos = peer_infos(
            &sessions,
            &HashSet::new(),
            &[0.0; MAX_MICS],
            &mixer,
            &table.lock().unwrap(),
            &syncs,
            &banned,
        );
        assert_eq!(
            infos
                .iter()
                .map(|p| (p.banned, p.muted))
                .collect::<Vec<_>>(),
            vec![(true, false), (false, false)]
        );
        // Unbanned: the next STATE carries the channel's own (unmuted) state again.
        let later = now + crate::sync::MIN_GAP;
        let (_, _, state) = syncs.slots[0]
            .outgoing(shared_state(&mixer, 0, false), later)
            .unwrap();
        assert!(!state.muted);
        // The timing helpers of a removed web mic page.
        assert_eq!(rejoin_at(now, 30), now + Duration::from_secs(30));
        assert_eq!(kick_until(now, 0), now + KICK_WINDOW);
        assert_eq!(kick_until(now, 60), now + Duration::from_secs(60));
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
        let peers = peer_infos(
            &sessions,
            &HashSet::new(),
            &[0.0; MAX_MICS],
            &mixer,
            &ChannelTable::default(),
            &SyncTable::default(),
            &[false; MAX_MICS],
        );
        assert!(peers[0].stereo);
        assert_eq!(peers[0].kind, "music");
        let mut packet = [0u8; STEREO_PACKET];
        packet[23] = 1; // PCM
        packet[24..26].copy_from_slice(&1000i16.to_be_bytes());
        // Right side of frame 200 (beyond the first 504 bytes).
        packet[24 + 200 * 4 + 2..24 + 200 * 4 + 4].copy_from_slice(&(-16384i16).to_be_bytes());
        assert_eq!(peak(&packet), 0.5);
        assert_eq!(peak(&packet[..MONO_PACKET]), 1000.0 / 32768.0);
        assert_eq!(peak(&packet[..500]), 0.0);
    }
    #[test]
    fn peer_info_reports_names_devices_and_channel_dsp() {
        use crate::devices::{hello, DeviceMemory};
        use crate::mixer::ChannelDsp;
        let mut sessions = Sessions::default();
        let mixer = Mixer::new().unwrap();
        let mut table = ChannelTable::default();
        let mut memory = DeviceMemory::default();
        let phone: SocketAddr = "192.168.1.21:45000".parse().unwrap();
        let player: SocketAddr = "192.168.1.22:45000".parse().unwrap();
        sessions.receive("KL1 CONNECT mic", phone, Instant::now());
        sessions.receive("KL1 CONNECT song MUSIC STEREO", player, Instant::now());
        for (slot, peer) in sessions.peers.iter().enumerate() {
            let (id, stereo) = peer.as_ref().map_or((0, false), |p| (p.id, p.stereo));
            mixer.session(slot, id, stereo);
            table.sync(slot, id, slot == 1);
        }
        let mic = sessions.peers[0].as_ref().unwrap().id;
        let song = sessions.peers[1].as_ref().unwrap().id;
        let device = hello("0123456789abcdef", Some("Phone A")).unwrap();
        table.identify(0, mic, device.clone(), &mut memory, &mixer);
        table.identify(
            1,
            song,
            hello("fedcba9876543210", Some("Tablet")).unwrap(),
            &mut memory,
            &mixer,
        );
        table.set_custom_name(1, Some("Backing track"));
        let dsp = ChannelDsp {
            bass: 3.5,
            treble: -6.0,
            reverb: 0.25,
            echo: 0.5,
            vocal_removal: true,
            pitch: 0,
        };
        mixer.set_channel_dsp(0, dsp);
        mixer.set_channel_dsp(1, dsp);
        let peers = peer_infos(
            &sessions,
            &HashSet::new(),
            &[0.0; MAX_MICS],
            &mixer,
            &table,
            &SyncTable::default(),
            &[false; MAX_MICS],
        );
        assert_eq!(
            serde_json::to_value(&peers[0]).unwrap(),
            serde_json::json!({
                "slot": 1, "kind": "mic", "transport": "android",
                "address": "192.168.1.21", "level": 0.0, "bufferMs": 0,
                "gain": 1.0, "muted": false, "mutedBySender": false, "synced": false, "stereo": false,
                "name": "Phone A", "customName": false, "deviceId": device.device,
                "bass": 3.5, "treble": -6.0, "reverb": 0.25, "echo": 0.5,
                // Requested but a microphone is mono: not active.
                "vocalRemoval": false, "pitch": 0, "bufferMode": "auto",
                // Only the host worker turns them on for a new microphone (start_session).
                "popFilter": false, "feedback": false, "feedbackActive": 0, "autoLevel": "off", "banned": false, "duck": false, "talkover": false, "codec": "", "encrypted": false, "signal": "good", "signalCause": "", "link": { "dropouts": 0, "lost": 0, "recovered": 0, "late": 0, "paused": 0, "rssi": null }
            })
        );
        // Pop & wind filter: on for the microphone; never reported for the music channel.
        table.start_session(0, &mixer);
        mixer.set_channel_pop_filter(1, true);
        let peers = peer_infos(
            &sessions,
            &HashSet::new(),
            &[0.0; MAX_MICS],
            &mixer,
            &table,
            &SyncTable::default(),
            &[false; MAX_MICS],
        );
        assert!(peers[0].pop_filter && !peers[1].pop_filter);
        mixer.set_channel_pop_filter(1, false);
        // Feedback suppression and auto level: on / light for the microphone (with the pop
        // filter); never reported for the music channel even when the mixer had them set.
        assert!(peers[0].feedback && !peers[1].feedback);
        assert_eq!(peers[0].auto_level, AutoLevel::Light);
        assert_eq!((peers[0].feedback_active, peers[1].feedback_active), (0, 0));
        mixer.set_channel_feedback(1, true);
        mixer.set_channel_auto_level(1, AutoLevel::Medium);
        mixer.set_channel_auto_level(0, AutoLevel::Medium);
        let peers = peer_infos(
            &sessions,
            &HashSet::new(),
            &[0.0; MAX_MICS],
            &mixer,
            &table,
            &SyncTable::default(),
            &[false; MAX_MICS],
        );
        assert!(!peers[1].feedback);
        assert_eq!(peers[1].auto_level, AutoLevel::Off);
        let json = serde_json::to_value(&peers[0]).unwrap();
        assert_eq!(
            (
                &json["feedback"],
                &json["feedbackActive"],
                &json["autoLevel"]
            ),
            (&true.into(), &0.into(), &"medium".into())
        );
        mixer.set_channel_feedback(1, false);
        mixer.set_channel_auto_level(1, AutoLevel::Off);
        mixer.set_channel_auto_level(0, AutoLevel::Light);
        mixer.set_channel_pitch(1, -4);
        // Buffer mode: the music channel in auto is stable; a mic set to stable reports it.
        assert_eq!(mixer.channel_buffer_request(1), 0); // only the host worker applies auto
        table.apply_buffer_mode(1, &mixer);
        assert_eq!(mixer.channel_buffer_request(1), 2);
        table.set_buffer_mode(0, BufferMode::Stable, &mixer);
        assert_eq!(mixer.channel_buffer_request(0), 2);
        table.remember(0, &mixer, &mut memory);
        assert_eq!(
            memory
                .get(&device.device)
                .map(|s| (s.buffer_mode_mic, s.buffer_mode_music)),
            Some((BufferMode::Stable, BufferMode::Auto))
        );
        let peers = peer_infos(
            &sessions,
            &HashSet::new(),
            &[0.0; MAX_MICS],
            &mixer,
            &table,
            &SyncTable::default(),
            &[false; MAX_MICS],
        );
        assert_eq!(peers[1].pitch, -4);
        assert_eq!(peers[0].buffer_mode, BufferMode::Stable);
        assert_eq!(peers[1].buffer_mode, BufferMode::Auto);
        assert_eq!(peers[1].name, "Backing track");
        assert!(peers[1].custom_name);
        assert!(peers[1].vocal_removal && peers[1].stereo);
        assert_eq!(peers[1].device_id.len(), 12);
        // A stale table entry (the slot's session changed) is never shown.
        table.sync(0, 999, false);
        let peers = peer_infos(
            &sessions,
            &HashSet::new(),
            &[0.0; MAX_MICS],
            &mixer,
            &table,
            &SyncTable::default(),
            &[false; MAX_MICS],
        );
        assert_eq!(
            (peers[0].name.as_str(), peers[0].device_id.as_str()),
            ("", "")
        );
    }
    #[test]
    fn recording_status_json() {
        assert_eq!(
            serde_json::to_value(Status::default()).unwrap()["recording"],
            serde_json::json!({"state": "idle", "file": null, "seconds": 0, "error": null})
        );
        let info = RecordingInfo {
            state: "error",
            file: Some("KaraokeLink-20261201-090507.m4a".into()),
            seconds: 12,
            error: Some("DISK_FULL|".into()),
        };
        assert_eq!(
            serde_json::to_value(info).unwrap(),
            serde_json::json!({"state": "error", "file": "KaraokeLink-20261201-090507.m4a", "seconds": 12, "error": "DISK_FULL|"})
        );
    }
    #[test]
    fn latency_status_json() {
        let mixer = Mixer::new().unwrap();
        assert_eq!(latency_info(&mixer), None);
        assert_eq!(
            serde_json::to_value(Status::default()).unwrap()["latency"],
            serde_json::Value::Null
        );
        assert!(mixer.start_latency(2));
        assert_eq!(
            serde_json::to_value(latency_info(&mixer)).unwrap(),
            serde_json::json!({"slot": 3, "state": "preparing", "ms": null, "confidence": 0.0, "reason": null, "countdown": 5, "progress": 0.0, "detections": 0})
        );
        let mut output = [0f32; 480];
        mixer.render(&mut output, 2); // slot 3 is empty
        assert_eq!(
            serde_json::to_value(latency_info(&mixer)).unwrap(),
            serde_json::json!({"slot": 3, "state": "failed", "ms": null, "confidence": 0.0, "reason": "channelGone", "countdown": 0, "progress": 0.0, "detections": 0})
        );
        // A live channel: the countdown runs, cancel goes back to null.
        mixer.peer(0, 7);
        assert!(mixer.start_latency(0));
        for _ in 0..250 {
            mixer.render(&mut output, 2); // 1.25 s of the 5 s preparation
        }
        let info = latency_info(&mixer).unwrap();
        assert_eq!((info.state, info.countdown), ("preparing", 4));
        assert!(mixer.cancel_latency());
        assert_eq!(latency_info(&mixer), None);
    }
    #[test]
    fn measure_notifier_tells_android_senders_and_browsers() {
        let phone: SocketAddr = "192.168.1.20:45000".parse().unwrap();
        let start = Instant::now();
        let at = |ms: u64| start + Duration::from_millis(ms);
        let mut n = MeasureNotifier::default();
        assert!(n.update(None, at(0)).is_empty());
        let on = vec![("KL1 MEASURE 5 ON".to_string(), phone)];
        assert_eq!(n.update(Some((5, Some(phone))), at(0)), on);
        assert!(n.update(Some((5, Some(phone))), at(1000)).is_empty());
        assert_eq!(n.update(Some((5, Some(phone))), at(2000)), on);
        assert_eq!(n.browser_session(), 0);
        // Ends: OFF three times, 250 ms apart, then nothing.
        let off = vec![("KL1 MEASURE 5 OFF".to_string(), phone)];
        assert_eq!(n.update(None, at(3000)), off);
        assert!(n.update(None, at(3100)).is_empty());
        assert_eq!(n.update(None, at(3250)), off);
        assert_eq!(n.update(None, at(3500)), off);
        assert!(n.update(None, at(3750)).is_empty());
        assert!(n.update(None, at(9000)).is_empty());
        // A browser channel is told through its pongs, never by UDP.
        assert!(n.update(Some((9, None)), at(10000)).is_empty());
        assert_eq!(n.browser_session(), 9);
        assert!(n.update(None, at(10100)).is_empty());
        assert_eq!(n.browser_session(), 0);
        // The slot's session changes mid-run: the old sender is switched off, the new one on.
        let other: SocketAddr = "192.168.1.21:45000".parse().unwrap();
        n.update(Some((5, Some(phone))), at(11000));
        assert_eq!(
            n.update(Some((6, Some(other))), at(11100)),
            vec![
                ("KL1 MEASURE 6 ON".to_string(), other),
                ("KL1 MEASURE 5 OFF".to_string(), phone)
            ]
        );
    }
    #[test]
    fn browser_cannot_send_pcm_for_another_browser_on_the_same_internal_address() {
        let mut sessions = Sessions::default();
        let web: SocketAddr = "127.0.0.1:0".parse().unwrap();
        let first = reserve_browser(&mut sessions, "browser1", web).unwrap();
        let second = reserve_browser(&mut sessions, "browser2", web).unwrap();
        let mut bytes = [0; 504];
        bytes[..4].copy_from_slice(b"KLA1");
        bytes[22] = 1;
        bytes[23] = 1;
        bytes[4..8].copy_from_slice(&second.to_be_bytes());
        assert_eq!(browser_slot(&sessions, first, &bytes, web), None);
        bytes[4..8].copy_from_slice(&first.to_be_bytes());
        assert_eq!(browser_slot(&sessions, first, &bytes, web), Some(0));
    }
    #[test]
    fn microphone_only_settings_reject_music_channels_and_empty_slots() {
        let mixer = Mixer::new().unwrap();
        let mut table = ChannelTable::default();
        mixer.session(0, 10, false);
        table.sync(0, 10, false);
        mixer.session(1, 11, true);
        table.sync(1, 11, true);
        // A mono music channel (a 0.5.0 sender) is still music.
        mixer.session(2, 12, false);
        table.sync(2, 12, true);
        assert_eq!(require_mic(&mixer, &table, 0), Ok(()));
        for slot in [1, 2, 3, MAX_MICS] {
            assert_eq!(
                require_mic(&mixer, &table, slot),
                Err("NOT_MIC|".into()),
                "{slot}"
            );
        }
        // A table entry without a live mixer session (it just ended) is not a microphone.
        mixer.session(0, 0, false);
        assert_eq!(require_mic(&mixer, &table, 0), Err("NOT_MIC|".into()));
    }
}
