use crate::{audio, discovery, mixer::Mixer, protocol::Sessions};
use serde::Serialize;
use std::{
    io,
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
    pub output: String,
    pub output_id: String,
    pub addresses: Vec<String>,
    pub microphones: Vec<String>,
    pub packets: u64,
    pub dropped: u64,
    pub error: Option<String>,
    pub warning: Option<String>,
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
fn interfaces() -> Result<Vec<String>, String> {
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
pub fn start(status: Arc<Mutex<Status>>, gain: f32, output_id: String) -> Result<Runtime, String> {
    *status.lock().unwrap() = Status::default();
    let stop = Arc::new(AtomicBool::new(false));
    let mixer = Arc::new(Mixer::new()?);
    mixer.gain(gain);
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
            let _ = ready_tx.send(Ok(()));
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
                        worker_mixer.peer(slot, peer.as_ref().map_or(0, |p| p.id));
                    }
                    for _ in 0..256 {
                        let Some((length, source)) = receive(&pcm, &mut bytes)? else {
                            break;
                        };
                        let packet = &bytes[..length];
                        if let Some(slot) = sessions.audio_slot(packet, source) {
                            if worker_mixer.push(slot, packet) {
                                packets += 1;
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
                        s.packets = packets;
                        s.dropped = dropped;
                        updated = Instant::now();
                    }
                    thread::sleep(Duration::from_millis(2));
                }
                Ok(())
            })();
            for slot in 0..2 {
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
