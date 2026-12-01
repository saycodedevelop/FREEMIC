use crate::devices::{self, Hello};
use std::sync::{
    atomic::{AtomicU32, Ordering},
    mpsc::SyncSender,
    Arc, Mutex,
};
use std::time::{Duration, Instant};
use tokio::sync::oneshot;
use webrtc::{
    api::{media_engine::MediaEngine, setting_engine::SettingEngine, APIBuilder},
    data_channel::{data_channel_message::DataChannelMessage, RTCDataChannel},
    ice::mdns::MulticastDnsMode,
    peer_connection::{
        configuration::RTCConfiguration, peer_connection_state::RTCPeerConnectionState,
        sdp::session_description::RTCSessionDescription, RTCPeerConnection,
    },
};
pub enum Event {
    Connect {
        nonce: String,
        reply: oneshot::Sender<Result<u32, String>>,
    },
    Ping(u32),
    Packet {
        session: u32,
        bytes: Box<[u8; 504]>,
    },
    Bye(u32),
    /// `{"type":"hello","deviceId":..,"name":..}` from the page (0.6+), validated.
    Hello {
        session: u32,
        hello: Hello,
    },
}
pub struct Peer {
    pub connection: Arc<RTCPeerConnection>,
    pub answer: String,
    pub activity: Arc<Mutex<Instant>>,
    pub session: Arc<AtomicU32>,
}
impl Peer {
    pub fn expired(&self) -> bool {
        matches!(
            self.connection.connection_state(),
            RTCPeerConnectionState::Failed | RTCPeerConnectionState::Closed
        ) || self.activity.lock().unwrap().elapsed() > Duration::from_secs(12)
    }
    pub async fn close(&self, events: &SyncSender<Event>) {
        let id = self.session.swap(0, Ordering::AcqRel);
        if id != 0 {
            let _ = events.try_send(Event::Bye(id));
        }
        let _ = tokio::time::timeout(Duration::from_secs(2), self.connection.close()).await;
    }
}
/// Reply to a timed ping: echoes the page's clock (round-trip time) and, while this session's
/// latency is being measured, `"measure": true` so the page sends its raw microphone (pages
/// that predate it ignore the field; docs/PROTOCOL.md).
pub fn pong(t: f64, measuring: bool) -> String {
    if measuring {
        serde_json::json!({ "type": "pong", "t": t, "measure": true }).to_string()
    } else {
        serde_json::json!({ "type": "pong", "t": t }).to_string()
    }
}
/// `measuring`: session id whose latency the host is measuring (0 = none).
pub async fn accept(
    offer: String,
    client_id: String,
    events: SyncSender<Event>,
    measuring: Arc<AtomicU32>,
) -> Result<Peer, String> {
    let mut settings = SettingEngine::default();
    settings.set_ice_multicast_dns_mode(MulticastDnsMode::QueryOnly);
    let api = APIBuilder::new()
        .with_media_engine(MediaEngine::default())
        .with_setting_engine(settings)
        .build();
    let connection = Arc::new(
        api.new_peer_connection(RTCConfiguration::default())
            .await
            .map_err(|e| e.to_string())?,
    );
    let session = Arc::new(AtomicU32::new(0));
    let activity = Arc::new(Mutex::new(Instant::now()));
    let state_session = session.clone();
    let state_events = events.clone();
    connection.on_peer_connection_state_change(Box::new(move |state| {
        if matches!(
            state,
            RTCPeerConnectionState::Failed | RTCPeerConnectionState::Closed
        ) {
            let id = state_session.swap(0, Ordering::AcqRel);
            if id != 0 {
                let _ = state_events.try_send(Event::Bye(id));
            }
        }
        Box::pin(async {})
    }));
    let dc_session = session.clone();
    let dc_activity = activity.clone();
    connection.on_data_channel(Box::new(move |channel: Arc<RTCDataChannel>| {
        let session = dc_session.clone();
        let activity = dc_activity.clone();
        let events = events.clone();
        let measuring = measuring.clone();
        let nonce: String = client_id
            .chars()
            .filter(|ch| ch.is_ascii_hexdigit())
            .take(32)
            .collect();
        Box::pin(async move {
            if channel.label() != "pcm" {
                let _ = channel.close().await;
                return;
            }
            let open_channel = Arc::downgrade(&channel);
            let open_session = session.clone();
            let open_events = events.clone();
            channel.on_open(Box::new(move || {
                let channel = open_channel.clone();
                let session = open_session.clone();
                let events = open_events.clone();
                let nonce = nonce.clone();
                Box::pin(async move {
                    let (reply, response) = oneshot::channel();
                    let result = if events.try_send(Event::Connect { nonce, reply }).is_ok() {
                        tokio::time::timeout(Duration::from_secs(2), response)
                            .await
                            .ok()
                            .and_then(Result::ok)
                    } else {
                        None
                    };
                    if let Some(channel) = channel.upgrade() {
                        match result {
                            Some(Ok(id)) => {
                                session.store(id, Ordering::Release);
                                let _ = channel.send_text(format!("{{\"session\":{id}}}")).await;
                            }
                            _ => {
                                let _ = channel.send_text("{\"error\":\"full\"}".to_owned()).await;
                            }
                        }
                    }
                })
            }));
            let close_session = session.clone();
            let close_events = events.clone();
            channel.on_close(Box::new(move || {
                let id = close_session.swap(0, Ordering::AcqRel);
                if id != 0 {
                    let _ = close_events.try_send(Event::Bye(id));
                }
                Box::pin(async {})
            }));
            // Weak: the handler is owned by the channel, so a strong reference would leak it.
            let pong_channel = Arc::downgrade(&channel);
            channel.on_message(Box::new(move |message: DataChannelMessage| {
                let id = session.load(Ordering::Acquire);
                let mut pong = None;
                if id != 0 && message.data.len() <= 504 {
                    *activity.lock().unwrap() = Instant::now();
                    if !message.is_string && message.data.len() == 504 {
                        let mut bytes = [0; 504];
                        bytes.copy_from_slice(&message.data);
                        let _ = events.try_send(Event::Packet {
                            session: id,
                            bytes: Box::new(bytes),
                        });
                    } else if message.is_string {
                        if let Ok(value) =
                            serde_json::from_slice::<serde_json::Value>(&message.data)
                        {
                            match value["type"].as_str() {
                                Some("ping") => {
                                    let _ = events.try_send(Event::Ping(id));
                                    // Echo the page's clock so it can show the round-trip
                                    // time; pages without "t" (older ones) get no reply.
                                    if let Some(t) = value["t"].as_f64().filter(|t| t.is_finite()) {
                                        pong = Some(self::pong(
                                            t,
                                            measuring.load(Ordering::Acquire) == id,
                                        ));
                                    }
                                }
                                Some("hello") => {
                                    if let Some(hello) = value["deviceId"]
                                        .as_str()
                                        .and_then(|id| devices::hello(id, value["name"].as_str()))
                                    {
                                        let _ =
                                            events.try_send(Event::Hello { session: id, hello });
                                    }
                                }
                                Some("bye") => {
                                    session.store(0, Ordering::Release);
                                    let _ = events.try_send(Event::Bye(id));
                                }
                                _ => {}
                            }
                        }
                    }
                }
                let channel = pong_channel.clone();
                Box::pin(async move {
                    if let (Some(text), Some(channel)) = (pong, channel.upgrade()) {
                        let _ = channel.send_text(text).await;
                    }
                })
            }));
        })
    }));
    let result = tokio::time::timeout(Duration::from_secs(10), async {
        connection
            .set_remote_description(RTCSessionDescription::offer(offer)?)
            .await?;
        let answer = connection.create_answer(None).await?;
        let mut gathered = connection.gathering_complete_promise().await;
        connection.set_local_description(answer).await?;
        let _ = gathered.recv().await;
        Ok::<_, webrtc::Error>(connection.local_description().await)
    })
    .await;
    match result {
        Ok(Ok(Some(answer))) => {
            *activity.lock().unwrap() = Instant::now();
            Ok(Peer {
                connection,
                answer: answer.sdp,
                activity,
                session,
            })
        }
        _ => {
            let _ = connection.close().await;
            Err("WebRTC negotiation failed".into())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pong_says_measure_only_while_measuring() {
        let plain: serde_json::Value = serde_json::from_str(&pong(12.5, false)).unwrap();
        assert_eq!(plain, serde_json::json!({ "type": "pong", "t": 12.5 }));
        let measuring: serde_json::Value = serde_json::from_str(&pong(12.5, true)).unwrap();
        assert_eq!(
            measuring,
            serde_json::json!({ "type": "pong", "t": 12.5, "measure": true })
        );
    }
    use crate::mixer::Mixer;
    use std::sync::atomic::AtomicBool;
    use webrtc::data_channel::data_channel_init::RTCDataChannelInit;

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn real_data_channel_pcm_reaches_the_native_mixer_without_an_audio_device() {
        let mixer = Arc::new(Mixer::new().unwrap());
        let producer = mixer.clone();
        let (events, input) = std::sync::mpsc::sync_channel(256);
        let (done, received) = oneshot::channel();
        let stopped = Arc::new(AtomicBool::new(false));
        let worker_stopped = stopped.clone();
        let (hello_sender, hello_received) = oneshot::channel();
        let worker = std::thread::spawn(move || {
            let mut hello_sender = Some(hello_sender);
            let mut done = Some(done);
            let mut packets = 0;
            while !worker_stopped.load(Ordering::Acquire) {
                match input.recv_timeout(Duration::from_millis(100)) {
                    Ok(Event::Connect { reply, .. }) => {
                        producer.peer(0, 42);
                        let _ = reply.send(Ok(42));
                    }
                    Ok(Event::Packet { session, bytes }) => {
                        assert_eq!(session, 42);
                        assert!(producer.push(0, bytes.as_ref()));
                        packets += 1;
                        if packets == 12 {
                            if let Some(done) = done.take() {
                                let _ = done.send(());
                            }
                        }
                    }
                    Ok(Event::Bye(_)) => producer.peer(0, 0),
                    Ok(Event::Hello { session, hello }) => {
                        assert_eq!(session, 42);
                        if let Some(sender) = hello_sender.take() {
                            let _ = sender.send(hello);
                        }
                    }
                    Ok(Event::Ping(_)) | Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {}
                    Err(_) => break,
                }
            }
        });
        let mut settings = SettingEngine::default();
        settings.set_ice_multicast_dns_mode(MulticastDnsMode::Disabled);
        let api = APIBuilder::new()
            .with_media_engine(MediaEngine::default())
            .with_setting_engine(settings)
            .build();
        let phone = api
            .new_peer_connection(RTCConfiguration::default())
            .await
            .unwrap();
        let channel = phone
            .create_data_channel(
                "pcm",
                Some(RTCDataChannelInit {
                    ordered: Some(false),
                    max_retransmits: Some(0),
                    ..Default::default()
                }),
            )
            .await
            .unwrap();
        let (ready, session_received) = oneshot::channel();
        let ready = Arc::new(Mutex::new(Some(ready)));
        let (pong_sender, mut pongs) = tokio::sync::mpsc::unbounded_channel();
        let measuring = Arc::new(AtomicU32::new(0));
        channel.on_message(Box::new(move |message| {
            if message.is_string {
                let value: serde_json::Value = serde_json::from_slice(&message.data).unwrap();
                if value["type"] == "pong" {
                    let _ = pong_sender.send((value["t"].as_f64(), value["measure"] == true));
                }
                if let Some(session) = value["session"].as_u64() {
                    if let Some(ready) = ready.lock().unwrap().take() {
                        let _ = ready.send(session);
                    }
                }
            }
            Box::pin(async {})
        }));
        let offer = phone.create_offer(None).await.unwrap();
        let mut gathered = phone.gathering_complete_promise().await;
        phone.set_local_description(offer).await.unwrap();
        let _ = gathered.recv().await;
        let offer = phone.local_description().await.unwrap();
        let server = accept(
            offer.sdp,
            "00000000-0000-4000-8000-000000000001".into(),
            events.clone(),
            measuring.clone(),
        )
        .await
        .unwrap();
        phone
            .set_remote_description(RTCSessionDescription::answer(server.answer.clone()).unwrap())
            .await
            .unwrap();
        assert_eq!(
            tokio::time::timeout(Duration::from_secs(10), session_received)
                .await
                .unwrap()
                .unwrap(),
            42
        );
        for sequence in 0..24u32 {
            let mut packet = vec![0u8; 504];
            packet[..4].copy_from_slice(b"KLA1");
            packet[4..8].copy_from_slice(&42u32.to_be_bytes());
            packet[8..12].copy_from_slice(&sequence.to_be_bytes());
            packet[12..16].copy_from_slice(&sequence.wrapping_mul(240).to_be_bytes());
            packet[16..20].copy_from_slice(&48000u32.to_be_bytes());
            packet[20..24].copy_from_slice(&[0, 240, 1, 1]);
            for pcm in packet[24..].as_chunks_mut::<2>().0 {
                *pcm = 8192i16.to_be_bytes();
            }
            channel.send(&packet.into()).await.unwrap();
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
        tokio::time::timeout(Duration::from_secs(5), received)
            .await
            .unwrap()
            .unwrap();
        let mut output = [0f32; 480];
        mixer.render(&mut output, 2);
        assert!(output.iter().any(|sample| *sample > 0.1));
        // A legacy ping gets no reply; a timed ping is echoed for the page's round-trip time.
        channel
            .send_text("{\"type\":\"ping\"}".to_owned())
            .await
            .unwrap();
        let mut echoed = None;
        for _ in 0..10 {
            channel
                .send_text("{\"type\":\"ping\",\"t\":1234.5}".to_owned())
                .await
                .unwrap();
            if let Ok(Some(t)) =
                tokio::time::timeout(Duration::from_millis(500), pongs.recv()).await
            {
                echoed = Some(t);
                break;
            }
        }
        assert_eq!(echoed, Some((Some(1234.5), false)));
        // While the host measures this session's latency, pongs carry "measure": true.
        measuring.store(42, Ordering::Release);
        channel
            .send_text("{\"type\":\"ping\",\"t\":7.0}".to_owned())
            .await
            .unwrap();
        let measured = tokio::time::timeout(Duration::from_secs(2), pongs.recv())
            .await
            .unwrap();
        assert_eq!(measured, Some((Some(7.0), true)));
        measuring.store(0, Ordering::Release);
        // The page's hello reaches the host worker validated; a bad device id never does.
        channel
            .send_text("{\"type\":\"hello\",\"deviceId\":\"bad id\",\"name\":\"x\"}".to_owned())
            .await
            .unwrap();
        channel
            .send_text(
                "{\"type\":\"hello\",\"deviceId\":\"0123456789abcdef0123456789abcdef\",\"name\":\" Web\\u0000 mic \"}"
                    .to_owned(),
            )
            .await
            .unwrap();
        let hello = tokio::time::timeout(Duration::from_secs(5), hello_received)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(hello.name.as_deref(), Some("Web mic"));
        assert_eq!(
            hello.device,
            devices::device_key("0123456789abcdef0123456789abcdef")
        );
        server.close(&events).await;
        phone.close().await.unwrap();
        stopped.store(true, Ordering::Release);
        worker.join().unwrap();
    }
}
