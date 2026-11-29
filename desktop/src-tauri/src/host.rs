use crate::{mixer::Mixer, protocol::Sessions};
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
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
fn audio(
    mixer: Arc<Mixer>,
    status: Arc<Mutex<Status>>,
    stop: Arc<AtomicBool>,
) -> Result<(cpal::Stream, String), String> {
    let device = cpal::default_host()
        .default_output_device()
        .ok_or("No default audio output. Connect a speaker first.")?;
    let config = device
        .supported_output_configs()
        .map_err(|e| e.to_string())?
        .filter(|c| {
            c.sample_format() == cpal::SampleFormat::F32
                && (1..=2).contains(&c.channels())
                && c.min_sample_rate().0 <= 48000
                && c.max_sample_rate().0 >= 48000
        })
        .max_by_key(|c| c.channels())
        .ok_or(
            "Output must support mono/stereo 48 kHz float audio. Select another Windows output.",
        )?
        .with_sample_rate(cpal::SampleRate(48000));
    let name = device.name().unwrap_or_else(|_| "Default output".into());
    let channels = config.channels() as usize;
    let stream = device
        .build_output_stream(
            &config.into(),
            move |data: &mut [f32], _| {
                mixer.render(data, channels);
            },
            move |error| {
                if let Ok(mut s) = status.lock() {
                    s.error = Some(format!("Audio output: {error}"));
                }
                stop.store(true, Ordering::Release);
            },
            None,
        )
        .map_err(|e| e.to_string())?;
    stream.play().map_err(|e| e.to_string())?;
    Ok((stream, name))
}
fn advertise(addresses: &[String]) -> Result<mdns_sd::ServiceDaemon, String> {
    let daemon = mdns_sd::ServiceDaemon::new().map_err(|e| e.to_string())?;
    let result = (|| {
        let host = format!("karaokelink-pc-{}", std::process::id());
        let info = mdns_sd::ServiceInfo::new(
            "_karaokelink._udp.local.",
            &host,
            &format!("{host}.local."),
            addresses.join(",").as_str(),
            40100,
            None::<std::collections::HashMap<String, String>>,
        )
        .map_err(|e| e.to_string())?;
        daemon.register(info).map_err(|e| e.to_string())
    })();
    if let Err(e) = result {
        let _ = daemon.shutdown();
        return Err(e);
    }
    Ok(daemon)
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
pub fn start(status: Arc<Mutex<Status>>, gain: f32) -> Result<Runtime, String> {
    *status.lock().unwrap() = Status::default();
    let stop = Arc::new(AtomicBool::new(false));
    let mixer = Arc::new(Mixer::new()?);
    mixer.gain(gain);
    let worker_stop = stop.clone();
    let worker_mixer = mixer.clone();
    let (ready_tx, ready_rx) = mpsc::sync_channel(1);
    let worker = thread::spawn(move || {
        let result = (|| -> Result<(), String> {
            let control = socket(40100)?;
            let discovery = socket(40101)?;
            let pcm = socket(40102)?;
            let addresses = interfaces()?;
            let (_stream, output) =
                audio(worker_mixer.clone(), status.clone(), worker_stop.clone())?;
            let (mdns, warning) = match advertise(&addresses) {
                Ok(daemon) => (Some(daemon), None),
                Err(e) => (
                    None,
                    Some(format!(
                        "mDNS unavailable ({e}); use broadcast discovery or connect by IP."
                    )),
                ),
            };
            {
                let mut current = status.lock().unwrap();
                // Preserve an output error reported while the audio stream was starting.
                let error = current.error.take();
                *current = Status {
                    running: true,
                    output,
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
                    sessions.expire(Instant::now());
                    for _ in 0..32 {
                        let Some((length, source)) = receive(&discovery, &mut bytes)? else {
                            break;
                        };
                        if &bytes[..length] == b"KL1 DISCOVER" {
                            let _ = discovery.send_to(b"KL1 HOST KaraokeLink PC", source);
                        }
                    }
                    for _ in 0..64 {
                        let Some((length, source)) = receive(&control, &mut bytes)? else {
                            break;
                        };
                        if length <= 512 {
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
    };
    match ready_rx.recv_timeout(Duration::from_secs(15)) {
        Ok(Ok(())) => Ok(runtime),
        Ok(Err(e)) => Err(e),
        Err(e) => Err(format!("Host startup: {e}")),
    }
}
