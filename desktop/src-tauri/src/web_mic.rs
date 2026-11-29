use crate::{
    browser_audio::{self, Event, Peer},
    host::Status,
};
use qrcode::{render::svg, QrCode};
use serde::Deserialize;
use std::{
    collections::HashMap,
    sync::{mpsc::SyncSender, Arc, Mutex},
    thread,
    time::Duration,
};
use tokio::sync::watch;

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Room {
    id: String,
    host_key: String,
    join_key: String,
}
#[derive(Deserialize)]
struct Offer {
    id: String,
    offer: String,
}
#[derive(Deserialize)]
struct Poll {
    active: Vec<String>,
    offers: Vec<Offer>,
}
struct Connected {
    peer: Peer,
    room: Room,
}
pub struct WebMic {
    stop: watch::Sender<bool>,
    worker: Option<thread::JoinHandle<()>>,
}
impl Drop for WebMic {
    fn drop(&mut self) {
        let _ = self.stop.send(true);
        if let Some(worker) = self.worker.take() {
            let _ = worker.join();
        }
    }
}
fn update(status: &Mutex<Status>, state: &str, error: Option<String>) {
    let mut status = status.lock().unwrap();
    status.web_state = state.into();
    status.web_error = error;
}
fn peer_url(origin: &str, room: &Room, id: &str) -> String {
    format!("{origin}/api/rooms/{}/peers/{id}", room.id)
}
async fn erase(client: &reqwest::Client, origin: &str, room: &Room, id: &str) {
    let _ = tokio::time::timeout(
        Duration::from_secs(1),
        client
            .delete(peer_url(origin, room, id))
            .bearer_auth(&room.host_key)
            .send(),
    )
    .await;
}
async fn answer(
    client: &reqwest::Client,
    origin: &str,
    room: &Room,
    id: &str,
    value: serde_json::Value,
) {
    let _ = client
        .post(peer_url(origin, room, id))
        .bearer_auth(&room.host_key)
        .json(&value)
        .send()
        .await;
}
async fn run(
    status: Arc<Mutex<Status>>,
    events: SyncSender<Event>,
    mut stop: watch::Receiver<bool>,
) {
    let origin = include_str!("../../../web-mic/origin.txt").trim();
    let Ok(client) = reqwest::Client::builder()
        .timeout(Duration::from_secs(3))
        .https_only(true)
        .build()
    else {
        return;
    };
    let mut room: Option<Room> = None;
    let mut peers: HashMap<String, Connected> = HashMap::new();
    update(&status, "connecting", None);
    loop {
        if *stop.borrow() {
            break;
        }
        let stale: Vec<_> = peers
            .iter()
            .filter(|(_, value)| value.peer.expired())
            .map(|(id, _)| id.clone())
            .collect();
        for id in stale {
            if let Some(value) = peers.remove(&id) {
                value.peer.close(&events).await;
                erase(&client, origin, &value.room, &id).await;
            }
        }
        if room.is_none() {
            let result = tokio::select! {
                response = client.post(format!("{origin}/api/rooms")).send() => response,
                _ = stop.changed() => break,
            };
            let created = match result {
                Ok(response) if response.status().is_success() => {
                    response.json::<Room>().await.ok()
                }
                _ => None,
            };
            if let Some(value) = created {
                let url = format!("{origin}/#room={}&key={}", value.id, value.join_key);
                let qr = QrCode::new(url.as_bytes())
                    .map(|code| code.render::<svg::Color>().min_dimensions(220, 220).build())
                    .unwrap_or_default();
                let mut current = status.lock().unwrap();
                current.web_url = url;
                current.web_qr_svg = qr;
                current.web_state = "ready".into();
                current.web_error = None;
                room = Some(value);
            } else {
                update(&status, "retrying", Some("WEB_UNAVAILABLE|".into()));
            }
        }
        if let Some(current) = room.as_ref() {
            let response = tokio::select! {
                response = client.get(format!("{origin}/api/rooms/{}/peers", current.id)).bearer_auth(&current.host_key).send() => response,
                _ = stop.changed() => break,
            };
            let response = match response {
                Ok(value) if value.status().as_u16() == 410 => {
                    room = None;
                    let mut current = status.lock().unwrap();
                    current.web_url.clear();
                    current.web_qr_svg.clear();
                    continue;
                }
                Ok(value) if value.status().is_success() => value.json::<Poll>().await.ok(),
                _ => None,
            };
            if let Some(poll) = response {
                update(&status, "ready", None);
                let deleted: Vec<_> = peers
                    .iter()
                    .filter(|(id, peer)| peer.room.id == current.id && !poll.active.contains(id))
                    .map(|(id, _)| id.clone())
                    .collect();
                for id in deleted {
                    if let Some(peer) = peers.remove(&id) {
                        peer.peer.close(&events).await;
                    }
                }
                for offer in poll.offers.into_iter().take(2) {
                    if let Some(existing) = peers.get(&offer.id) {
                        answer(
                            &client,
                            origin,
                            current,
                            &offer.id,
                            serde_json::json!({"answer": existing.peer.answer}),
                        )
                        .await;
                        continue;
                    }
                    if peers.len() >= 2 {
                        answer(
                            &client,
                            origin,
                            current,
                            &offer.id,
                            serde_json::json!({"error":"full"}),
                        )
                        .await;
                        continue;
                    }
                    let created = tokio::select! {
                        peer = browser_audio::accept(offer.offer, offer.id.clone(), events.clone()) => peer,
                        _ = stop.changed() => break,
                    };
                    match created {
                        Ok(peer) => {
                            answer(
                                &client,
                                origin,
                                current,
                                &offer.id,
                                serde_json::json!({"answer": peer.answer}),
                            )
                            .await;
                            peers.insert(
                                offer.id,
                                Connected {
                                    peer,
                                    room: current.clone(),
                                },
                            );
                        }
                        Err(_) => {
                            answer(
                                &client,
                                origin,
                                current,
                                &offer.id,
                                serde_json::json!({"error":"connection"}),
                            )
                            .await;
                        }
                    }
                }
            } else {
                // Established WebRTC audio stays on the LAN if the signaling service is briefly unavailable.
                update(&status, "retrying", Some("WEB_UNAVAILABLE|".into()));
            }
        }
        tokio::select! { _ = tokio::time::sleep(Duration::from_secs(1)) => {}, _ = stop.changed() => break }
    }
    for (id, value) in peers {
        value.peer.close(&events).await;
        erase(&client, origin, &value.room, &id).await;
    }
    if let Some(room) = room {
        let _ = tokio::time::timeout(
            Duration::from_secs(1),
            client
                .delete(format!("{origin}/api/rooms/{}", room.id))
                .bearer_auth(room.host_key)
                .send(),
        )
        .await;
    }
    let mut current = status.lock().unwrap();
    current.web_url.clear();
    current.web_qr_svg.clear();
    current.web_state = "off".into();
    current.web_error = None;
}
pub fn start(status: Arc<Mutex<Status>>, events: SyncSender<Event>) -> WebMic {
    let (stop, receiver) = watch::channel(false);
    let worker = thread::spawn(move || {
        match tokio::runtime::Builder::new_multi_thread()
            .worker_threads(2)
            .enable_all()
            .build()
        {
            Ok(runtime) => {
                runtime.block_on(run(status, events, receiver));
                runtime.shutdown_timeout(Duration::from_secs(2));
            }
            Err(error) => update(
                &status,
                "retrying",
                Some(format!("WEB_UNAVAILABLE|{error}")),
            ),
        }
    });
    WebMic {
        stop,
        worker: Some(worker),
    }
}
