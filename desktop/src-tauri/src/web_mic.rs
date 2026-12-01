use crate::{
    browser_audio::{self, Event, Peer},
    host::Status,
    protocol::MAX_MICS,
};
use bytes::Bytes;
use http_body_util::{BodyExt, Full};
use hyper::{
    body::Body, header, server::conn::http1, service::service_fn, Method, Request, Response,
    StatusCode,
};
use hyper_util::rt::TokioIo;
use qrcode::{render::svg, QrCode};
use serde::Deserialize;
use std::{
    collections::HashMap,
    convert::Infallible,
    net::Ipv4Addr,
    sync::{atomic::AtomicU32, mpsc::SyncSender, Arc, Mutex},
    thread,
    time::Duration,
};
use tokio::{
    net::TcpListener,
    sync::{watch, Mutex as AsyncMutex, Semaphore},
    task::JoinSet,
};
const PORT: u16 = 40103;
const ORIGIN: &str = "https://saycodedevelop.github.io";
const MAX_BODY: usize = 24576;
pub(crate) struct Active {
    pub(crate) peer: Peer,
    secret: String,
}
pub(crate) struct Server {
    pub(crate) token: String,
    pub(crate) events: SyncSender<Event>,
    /// Session id of the browser channel whose latency is being measured (0 = none); the
    /// page learns it from its pongs (`"measure": true`, docs/PROTOCOL.md).
    pub(crate) measuring: Arc<AtomicU32>,
    pub(crate) peers: AsyncMutex<HashMap<String, Active>>,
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
pub(crate) fn same_token(a: &str, b: &str) -> bool {
    a.len() == b.len()
        && a.bytes()
            .zip(b.bytes())
            .fold(0, |different, (a, b)| different | (a ^ b))
            == 0
}
pub(crate) fn valid_token(value: &str) -> bool {
    value.len() == 64 && value.bytes().all(|b| b.is_ascii_hexdigit())
}
pub(crate) fn valid_id(value: &str) -> bool {
    (16..=64).contains(&value.len())
        && value.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-')
        && value.bytes().filter(|b| b.is_ascii_hexdigit()).count() >= 16
}
fn json(status: StatusCode, value: serde_json::Value, cors: bool) -> Response<Full<Bytes>> {
    let mut response = Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::CACHE_CONTROL, "no-store")
        .header("X-Content-Type-Options", "nosniff");
    if cors {
        response = response
            .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, ORIGIN)
            .header(header::VARY, "Origin")
            .header(
                header::ACCESS_CONTROL_ALLOW_METHODS,
                "GET, POST, DELETE, OPTIONS",
            )
            .header(
                header::ACCESS_CONTROL_ALLOW_HEADERS,
                "Authorization, Content-Type, X-Peer-Secret",
            )
            .header(header::ACCESS_CONTROL_MAX_AGE, "600")
            .header("Access-Control-Allow-Private-Network", "true");
    }
    response
        .body(Full::new(Bytes::from(value.to_string())))
        .unwrap()
}
async fn read_json<B: Body<Data = Bytes> + Unpin>(body: &mut B) -> Result<serde_json::Value, ()> {
    let mut bytes = Vec::new();
    while let Some(frame) = body.frame().await {
        let frame = frame.map_err(|_| ())?;
        if let Some(data) = frame.data_ref() {
            if bytes.len() + data.len() > MAX_BODY {
                return Err(());
            }
            bytes.extend_from_slice(data);
        }
    }
    serde_json::from_slice(&bytes).map_err(|_| ())
}
#[derive(Deserialize)]
pub(crate) struct Connect {
    pub(crate) id: String,
    pub(crate) secret: String,
    pub(crate) offer: String,
}
/// Why a pairing request was not answered with an SDP answer. Shared by the LAN HTTP
/// endpoint and the encrypted relay so both paths apply identical rules.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Refusal {
    /// Malformed id, secret or offer.
    Offer,
    /// The id is already paired with a different secret.
    Offline,
    /// All microphone slots are taken.
    Full,
    /// WebRTC negotiation failed.
    Connection,
}
impl Refusal {
    pub(crate) fn code(&self) -> &'static str {
        match self {
            Refusal::Offer => "offer",
            Refusal::Offline => "offline",
            Refusal::Full => "full",
            Refusal::Connection => "connection",
        }
    }
    fn status(&self) -> StatusCode {
        match self {
            Refusal::Offer | Refusal::Connection => StatusCode::BAD_REQUEST,
            Refusal::Offline => StatusCode::FORBIDDEN,
            Refusal::Full => StatusCode::CONFLICT,
        }
    }
}
pub(crate) fn valid_connect(data: &Connect) -> bool {
    valid_id(&data.id)
        && valid_token(&data.secret)
        && data.offer.len() <= 20000
        && data.offer.contains("m=application")
}
/// Validates a pairing request and returns the SDP answer. Repeating a request with the
/// same id and secret returns the existing answer instead of creating a second peer.
pub(crate) async fn connect(server: &Server, data: Connect) -> Result<String, Refusal> {
    if !valid_connect(&data) {
        return Err(Refusal::Offer);
    }
    let mut peers = server.peers.lock().await;
    if let Some(active) = peers.get(&data.id) {
        if !same_token(&active.secret, &data.secret) {
            return Err(Refusal::Offline);
        }
        return Ok(active.peer.answer.clone());
    }
    // Pre-check before negotiating WebRTC; the shared Android/browser slot pool in
    // host.rs is authoritative and replies "full" when Android mics hold the slots.
    if peers.len() >= MAX_MICS {
        return Err(Refusal::Full);
    }
    match browser_audio::accept(
        data.offer,
        data.id.clone(),
        server.events.clone(),
        server.measuring.clone(),
    )
    .await
    {
        Ok(peer) => {
            let answer = peer.answer.clone();
            peers.insert(
                data.id,
                Active {
                    peer,
                    secret: data.secret,
                },
            );
            Ok(answer)
        }
        Err(_) => Err(Refusal::Connection),
    }
}
/// Closes the peer when the secret matches; returns whether a peer was closed.
pub(crate) async fn disconnect(server: &Server, id: &str, secret: &str) -> bool {
    let active = {
        let mut peers = server.peers.lock().await;
        if peers
            .get(id)
            .is_some_and(|peer| same_token(secret, &peer.secret))
        {
            peers.remove(id)
        } else {
            None
        }
    };
    match active {
        Some(active) => {
            active.peer.close(&server.events).await;
            true
        }
        None => false,
    }
}
async fn handle<B: Body<Data = Bytes> + Unpin>(
    mut request: Request<B>,
    server: Arc<Server>,
) -> Result<Response<Full<Bytes>>, Infallible> {
    let allowed = request
        .headers()
        .get(header::ORIGIN)
        .and_then(|h| h.to_str().ok())
        == Some(ORIGIN);
    if !allowed {
        return Ok(json(
            StatusCode::FORBIDDEN,
            serde_json::json!({"error":"origin"}),
            false,
        ));
    }
    if request.method() == Method::OPTIONS {
        return Ok(json(StatusCode::OK, serde_json::json!({"ok":true}), true));
    }
    let token = request
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|h| h.to_str().ok())
        .and_then(|h| h.strip_prefix("Bearer "))
        .unwrap_or("");
    if !same_token(token, &server.token) {
        return Ok(json(
            StatusCode::UNAUTHORIZED,
            serde_json::json!({"error":"offline"}),
            true,
        ));
    }
    let path = request.uri().path().to_owned();
    if request.method() == Method::GET && path == "/health" {
        return Ok(json(
            StatusCode::OK,
            serde_json::json!({"ok":true,"protocol":"KaraokeLink/1","capacity":MAX_MICS}),
            true,
        ));
    }
    if request.method() == Method::POST && path == "/connect" {
        if request
            .headers()
            .get(header::CONTENT_LENGTH)
            .and_then(|h| h.to_str().ok())
            .and_then(|h| h.parse::<usize>().ok())
            .is_some_and(|n| n > MAX_BODY)
        {
            return Ok(json(
                StatusCode::PAYLOAD_TOO_LARGE,
                serde_json::json!({"error":"offer"}),
                true,
            ));
        }
        let data = read_json(request.body_mut())
            .await
            .ok()
            .and_then(|v| serde_json::from_value::<Connect>(v).ok());
        let Some(data) = data else {
            return Ok(json(
                StatusCode::BAD_REQUEST,
                serde_json::json!({"error":"offer"}),
                true,
            ));
        };
        return Ok(match connect(&server, data).await {
            Ok(answer) => json(StatusCode::OK, serde_json::json!({"answer":answer}), true),
            Err(refusal) => json(
                refusal.status(),
                serde_json::json!({"error":refusal.code()}),
                true,
            ),
        });
    }
    if request.method() == Method::DELETE && path.starts_with("/peers/") {
        let id = path.trim_start_matches("/peers/");
        let secret = request
            .headers()
            .get("X-Peer-Secret")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("");
        disconnect(&server, id, secret).await;
        return Ok(json(StatusCode::OK, serde_json::json!({"ok":true}), true));
    }
    Ok(json(
        StatusCode::NOT_FOUND,
        serde_json::json!({"error":"not_found"}),
        true,
    ))
}
fn update(status: &Mutex<Status>, state: &str, error: Option<String>) {
    let mut current = status.lock().unwrap();
    current.web_state = state.into();
    current.web_error = error;
}
fn refresh_invite(status: &Mutex<Status>, token: &str) {
    let addresses = crate::host::interfaces().unwrap_or_default();
    let hosts = addresses
        .iter()
        .filter(|ip| {
            ip.parse::<Ipv4Addr>()
                .is_ok_and(|ip| ip.is_private() || ip.is_link_local())
        })
        .take(8)
        .cloned()
        .collect::<Vec<_>>();
    if hosts.is_empty() {
        {
            let mut current = status.lock().unwrap();
            current.web_url.clear();
            current.web_qr_svg.clear();
        }
        update(
            status,
            "retrying",
            Some("WEB_UNAVAILABLE|No LAN address".into()),
        );
        return;
    }
    let origin = include_str!("../../../web-mic/origin.txt")
        .trim()
        .trim_end_matches('/');
    let url = format!(
        "{origin}/#hosts={}&port={PORT}&key={token}",
        hosts.join(",")
    );
    let mut current = status.lock().unwrap();
    current.addresses = addresses;
    if current.web_url != url {
        current.web_qr_svg = QrCode::new(url.as_bytes())
            .map(|code| code.render::<svg::Color>().min_dimensions(220, 220).build())
            .unwrap_or_default();
        current.web_url = url;
    }
    current.web_state = "ready".into();
    current.web_error = None;
}
async fn run(
    status: Arc<Mutex<Status>>,
    events: SyncSender<Event>,
    measuring: Arc<AtomicU32>,
    mut stop: watch::Receiver<bool>,
) {
    let mut random = [0u8; 32];
    if getrandom::getrandom(&mut random).is_err() {
        update(
            &status,
            "retrying",
            Some("WEB_UNAVAILABLE|Random generator".into()),
        );
        return;
    }
    let token = random
        .iter()
        .map(|n| format!("{n:02x}"))
        .collect::<String>();
    let listener = loop {
        match TcpListener::bind(("0.0.0.0", PORT)).await {
            Ok(listener) => break listener,
            Err(error) => update(
                &status,
                "retrying",
                Some(format!("WEB_UNAVAILABLE|TCP {PORT}: {error}")),
            ),
        }
        tokio::select! { _ = tokio::time::sleep(Duration::from_secs(2)) => {}, _ = stop.changed() => return }
    };
    let server = Arc::new(Server {
        token: token.clone(),
        events,
        measuring,
        peers: AsyncMutex::new(HashMap::new()),
    });
    // The relay runs beside the LAN server and never blocks it: it only reports a soft
    // state for the dashboard and retries on its own when ntfy.sh is unreachable.
    let (relay_state, relay_watch) = watch::channel("connecting");
    let relay = tokio::spawn(crate::relay::run(
        server.clone(),
        crate::relay::RELAY.to_owned(),
        relay_state,
        stop.clone(),
    ));
    let limit = Arc::new(Semaphore::new(8));
    let mut tasks = JoinSet::new();
    let mut maintenance = tokio::time::interval(Duration::from_secs(1));
    loop {
        tokio::select! {
            _ = stop.changed() => break,
            result = listener.accept() => {
                if let Ok((stream,_)) = result {
                    if let Ok(permit) = limit.clone().try_acquire_owned() {
                        let server = server.clone();
                        tasks.spawn(async move {
                            let _permit = permit;
                            let service = service_fn(move |request|handle(request,server.clone()));
                            let _ = tokio::time::timeout(Duration::from_secs(15), http1::Builder::new().keep_alive(false).max_buf_size(16384).serve_connection(TokioIo::new(stream),service)).await;
                        });
                    }
                }
            },
            _ = maintenance.tick() => {
                refresh_invite(&status,&token);
                status.lock().unwrap().web_relay = (*relay_watch.borrow()).into();
                let stale = if let Ok(mut peers) = server.peers.try_lock() {
                    let ids = peers.iter().filter(|(_,p)|p.peer.expired()).map(|(id,_)|id.clone()).collect::<Vec<_>>();
                    ids.into_iter().filter_map(|id|peers.remove(&id)).collect::<Vec<_>>()
                } else { Vec::new() };
                for active in stale { active.peer.close(&server.events).await; }
            },
            _ = tasks.join_next(), if !tasks.is_empty() => {},
        }
    }
    tasks.abort_all();
    while tasks.join_next().await.is_some() {}
    let _ = relay.await;
    for (_, active) in std::mem::take(&mut *server.peers.lock().await) {
        active.peer.close(&server.events).await;
    }
    let mut current = status.lock().unwrap();
    current.web_url.clear();
    current.web_qr_svg.clear();
    current.web_state = "off".into();
    current.web_relay = "off".into();
    current.web_error = None;
}
/// `measuring`: session id of the browser channel being measured (0 = none), set by the host.
pub fn start(
    status: Arc<Mutex<Status>>,
    events: SyncSender<Event>,
    measuring: Arc<AtomicU32>,
) -> WebMic {
    let (stop, receiver) = watch::channel(false);
    let worker = thread::spawn(move || {
        match tokio::runtime::Builder::new_multi_thread()
            .worker_threads(2)
            .enable_all()
            .build()
        {
            Ok(runtime) => {
                runtime.block_on(run(status, events, measuring, receiver));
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
#[cfg(test)]
mod tests {
    use super::*;
    fn server() -> Arc<Server> {
        let (events, _) = std::sync::mpsc::sync_channel(256);
        Arc::new(Server {
            token: "a".repeat(64),
            events,
            measuring: Arc::default(),
            peers: AsyncMutex::new(HashMap::new()),
        })
    }
    fn request(
        method: Method,
        path: &str,
        token: &str,
        origin: &str,
        body: String,
    ) -> Request<Full<Bytes>> {
        Request::builder()
            .method(method)
            .uri(path)
            .header(header::ORIGIN, origin)
            .header(header::AUTHORIZATION, format!("Bearer {token}"))
            .body(Full::new(Bytes::from(body)))
            .unwrap()
    }
    #[tokio::test]
    async fn lan_api_requires_both_pages_origin_and_current_qr_secret() {
        let server = server();
        for (origin, token, status) in [
            (ORIGIN, "a".repeat(64), StatusCode::OK),
            (ORIGIN, "b".repeat(64), StatusCode::UNAUTHORIZED),
            (
                "https://evil.example",
                "a".repeat(64),
                StatusCode::FORBIDDEN,
            ),
        ] {
            let response = handle(
                request(Method::GET, "/health", &token, origin, String::new()),
                server.clone(),
            )
            .await
            .unwrap();
            assert_eq!(response.status(), status);
            assert_eq!(
                response
                    .headers()
                    .contains_key(header::ACCESS_CONTROL_ALLOW_ORIGIN),
                origin == ORIGIN
            );
        }
        assert_eq!(
            handle(
                request(Method::OPTIONS, "/connect", "", ORIGIN, String::new()),
                server
            )
            .await
            .unwrap()
            .status(),
            StatusCode::OK
        );
    }
    #[tokio::test]
    async fn malformed_and_oversized_offers_never_create_a_peer() {
        let server = server();
        for body in ["{}".to_owned(), " ".repeat(MAX_BODY + 1)] {
            let response = handle(
                request(Method::POST, "/connect", &"a".repeat(64), ORIGIN, body),
                server.clone(),
            )
            .await
            .unwrap();
            assert_eq!(response.status(), StatusCode::BAD_REQUEST);
            assert!(server.peers.lock().await.is_empty());
        }
    }
    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn actual_http_pairing_opens_a_native_data_channel() {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        use webrtc::{
            api::{media_engine::MediaEngine, setting_engine::SettingEngine, APIBuilder},
            ice::mdns::MulticastDnsMode,
            peer_connection::{
                configuration::RTCConfiguration, sdp::session_description::RTCSessionDescription,
            },
        };
        let (events, input) = std::sync::mpsc::sync_channel(256);
        let bridge = std::thread::spawn(move || {
            while let Ok(event) = input.recv() {
                match event {
                    Event::Connect { reply, .. } => {
                        let _ = reply.send(Ok(42));
                    }
                    Event::Bye(_) => break,
                    _ => {}
                }
            }
        });
        let server = Arc::new(Server {
            token: "a".repeat(64),
            events,
            measuring: Arc::default(),
            peers: AsyncMutex::new(HashMap::new()),
        });
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let wire_server = server.clone();
        let http = tokio::spawn(async move {
            let (stream, _) = listener.accept().await.unwrap();
            http1::Builder::new()
                .keep_alive(false)
                .serve_connection(
                    TokioIo::new(stream),
                    service_fn(move |request| handle(request, wire_server.clone())),
                )
                .await
                .unwrap();
        });
        let mut setting = SettingEngine::default();
        setting.set_ice_multicast_dns_mode(MulticastDnsMode::Disabled);
        let api = APIBuilder::new()
            .with_media_engine(MediaEngine::default())
            .with_setting_engine(setting)
            .build();
        let phone = api
            .new_peer_connection(RTCConfiguration::default())
            .await
            .unwrap();
        let channel = phone.create_data_channel("pcm", None).await.unwrap();
        let (ready, received) = tokio::sync::oneshot::channel();
        let ready = Arc::new(Mutex::new(Some(ready)));
        channel.on_message(Box::new(move |message| {
            let value: serde_json::Value = serde_json::from_slice(&message.data).unwrap();
            if value["session"] == 42 {
                if let Some(ready) = ready.lock().unwrap().take() {
                    let _ = ready.send(());
                }
            }
            Box::pin(async {})
        }));
        let mut gathered = phone.gathering_complete_promise().await;
        phone
            .set_local_description(phone.create_offer(None).await.unwrap())
            .await
            .unwrap();
        tokio::time::timeout(Duration::from_secs(10), gathered.recv())
            .await
            .unwrap();
        let body = serde_json::json!({"id":"11111111-1111-4111-8111-111111111111","secret":"b".repeat(64),"offer":phone.local_description().await.unwrap().sdp}).to_string();
        let mut stream = tokio::net::TcpStream::connect(address).await.unwrap();
        let request = format!("POST /connect HTTP/1.1\r\nHost: {address}\r\nOrigin: {ORIGIN}\r\nAuthorization: Bearer {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}","a".repeat(64),body.len());
        stream.write_all(request.as_bytes()).await.unwrap();
        let mut response = Vec::new();
        tokio::time::timeout(Duration::from_secs(15), stream.read_to_end(&mut response))
            .await
            .unwrap()
            .unwrap();
        let response = String::from_utf8(response).unwrap();
        assert!(response.starts_with("HTTP/1.1 200"), "{response}");
        assert!(response
            .to_lowercase()
            .contains("access-control-allow-origin: https://saycodedevelop.github.io"));
        let answer: serde_json::Value =
            serde_json::from_str(response.split_once("\r\n\r\n").unwrap().1).unwrap();
        phone
            .set_remote_description(
                RTCSessionDescription::answer(answer["answer"].as_str().unwrap().into()).unwrap(),
            )
            .await
            .unwrap();
        tokio::time::timeout(Duration::from_secs(10), received)
            .await
            .unwrap()
            .unwrap();
        for (_, active) in std::mem::take(&mut *server.peers.lock().await) {
            active.peer.close(&server.events).await;
        }
        phone.close().await.unwrap();
        http.await.unwrap();
        bridge.join().unwrap();
    }
}
