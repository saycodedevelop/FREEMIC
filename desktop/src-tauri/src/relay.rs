//! End-to-end encrypted pairing relay for browsers that cannot reach the LAN host directly
//! (iPhone/Safari blocks https -> http LAN requests as mixed content).
//!
//! Only the WebRTC offer/answer exchange passes through the relay; audio still flows over
//! WebRTC directly on the LAN. The relay is the public ntfy.sh service (no account, no
//! database of our own). It never blocks the LAN path: if it is unreachable this task just
//! retries with backoff and the HTTP pairing server keeps working.
//!
//! What the relay can see: two topic names derived from the QR key with SHA-256 (they do
//! not reveal the key), message sizes and timing, the client IP addresses, and opaque
//! AES-256-GCM blobs. It cannot read or forge offers, answers or peer secrets because the
//! key only travels inside the QR code. The topic string is the GCM additional data, so a
//! blob cannot be moved into another topic; requests carry a timestamp that must be fresh
//! and each blob (unique random IV) is accepted at most once, so the relay cannot replay
//! a pairing later.
//!
//! Wire format (must match web-mic/src/engine/relay.js):
//!   enc key   = SHA-256("KaraokeLink relay key v1"   || K)
//!   request   = "kl" + hex(SHA-256("KaraokeLink relay topic v1" || K))[0..40]
//!   reply(id) = "kl" + hex(SHA-256("KaraokeLink relay reply v1" || K || utf8(id)))[0..40]
//!   body      = base64url_nopad(IV[12] || AES-256-GCM(plaintext, aad = utf8(topic)))
//!   plaintext = UTF-8 JSON (first byte "{"), or 0x01 || deflate-raw(JSON) when compressed.
use crate::web_mic::{self, Connect, Refusal, Server};
use aes_gcm::{
    aead::{Aead, KeyInit, Payload},
    Aes256Gcm, Nonce,
};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use bytes::Bytes;
use http_body_util::{BodyExt, Empty, Full};
use hyper::{body::Incoming, header, Method, Request, Response, StatusCode};
use hyper_util::rt::TokioIo;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    io::{Read, Write},
    sync::{Arc, Mutex, OnceLock},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tokio::{
    io::{AsyncRead, AsyncWrite},
    net::TcpStream,
    sync::{watch, Semaphore},
    task::JoinSet,
};

/// Relay base URL. The only place the desktop names the relay service.
pub const RELAY: &str = "https://ntfy.sh";
/// ntfy.sh turns larger message bodies into attachments.
pub const LIMIT: usize = 4096;
const COMPRESSED: u8 = 1;
const MAX_PLAIN: usize = 32 * 1024;
const MAX_AGE_MS: i64 = 60_000;
const MAX_FUTURE_MS: i64 = 30_000;
/// Longer than the whole acceptance window (age + future skew), so a blob can never be
/// accepted twice.
const SEEN_FOR: Duration = Duration::from_secs(120);
const MAX_SEEN: usize = 4096;
/// ntfy.sh sends keepalives every 45 s; reconnect if nothing arrives for longer.
const IDLE: Duration = Duration::from_secs(100);

pub struct Keys {
    secret: [u8; 32],
    cipher: Aes256Gcm,
    pub request_topic: String,
}
fn digest(parts: &[&[u8]]) -> [u8; 32] {
    let mut hash = Sha256::new();
    for part in parts {
        hash.update(part);
    }
    hash.finalize().into()
}
fn topic(hash: [u8; 32]) -> String {
    let hex = hash.iter().map(|b| format!("{b:02x}")).collect::<String>();
    format!("kl{}", &hex[..40])
}
impl Keys {
    pub fn new(secret: [u8; 32]) -> Self {
        let key = digest(&[b"KaraokeLink relay key v1", &secret]);
        Keys {
            cipher: Aes256Gcm::new(&key.into()),
            request_topic: topic(digest(&[b"KaraokeLink relay topic v1", &secret])),
            secret,
        }
    }
    /// Builds the keys from the 64-hex QR key.
    pub fn from_hex(token: &str) -> Option<Self> {
        if !web_mic::valid_token(token) {
            return None;
        }
        let mut secret = [0u8; 32];
        for (i, byte) in secret.iter_mut().enumerate() {
            *byte = u8::from_str_radix(&token[i * 2..i * 2 + 2], 16).ok()?;
        }
        Some(Keys::new(secret))
    }
    pub fn reply_topic(&self, id: &str) -> String {
        topic(digest(&[
            b"KaraokeLink relay reply v1",
            &self.secret,
            id.as_bytes(),
        ]))
    }
    pub fn seal_with(&self, topic: &str, plaintext: &[u8], iv: [u8; 12]) -> String {
        let sealed = self
            .cipher
            .encrypt(
                Nonce::from_slice(&iv),
                Payload {
                    msg: plaintext,
                    aad: topic.as_bytes(),
                },
            )
            .expect("AES-GCM encryption of a bounded message");
        let mut out = iv.to_vec();
        out.extend_from_slice(&sealed);
        URL_SAFE_NO_PAD.encode(out)
    }
    pub fn seal(&self, topic: &str, plaintext: &[u8]) -> Option<String> {
        let mut iv = [0u8; 12];
        getrandom::getrandom(&mut iv).ok()?;
        Some(self.seal_with(topic, plaintext, iv))
    }
    pub fn open(&self, topic: &str, body: &str) -> Option<Vec<u8>> {
        if body.len() > LIMIT * 2 {
            return None;
        }
        let bytes = URL_SAFE_NO_PAD.decode(body.trim()).ok()?;
        if bytes.len() < 12 + 16 + 1 {
            return None;
        }
        self.cipher
            .decrypt(
                Nonce::from_slice(&bytes[..12]),
                Payload {
                    msg: &bytes[12..],
                    aad: topic.as_bytes(),
                },
            )
            .ok()
    }
}
/// Encrypts a JSON value. When the plain form exceeds the relay limit and the receiver
/// can inflate (`compress`), it is deflate-compressed first; `None` means it cannot fit.
pub fn encode(
    keys: &Keys,
    topic: &str,
    value: &serde_json::Value,
    compress: bool,
) -> Option<String> {
    let plain = value.to_string().into_bytes();
    let body = keys.seal(topic, &plain)?;
    if body.len() <= LIMIT {
        return Some(body);
    }
    if !compress {
        return None;
    }
    let mut deflated = vec![COMPRESSED];
    let mut encoder =
        flate2::write::DeflateEncoder::new(&mut deflated, flate2::Compression::best());
    encoder.write_all(&plain).ok()?;
    encoder.finish().ok()?;
    keys.seal(topic, &deflated)
        .filter(|body| body.len() <= LIMIT)
}
pub fn decode(keys: &Keys, topic: &str, body: &str) -> Option<serde_json::Value> {
    let plain = keys.open(topic, body)?;
    let json = if plain.first() == Some(&COMPRESSED) {
        let mut inflated = Vec::new();
        flate2::read::DeflateDecoder::new(&plain[1..])
            .take(MAX_PLAIN as u64 + 1)
            .read_to_end(&mut inflated)
            .ok()?;
        if inflated.len() > MAX_PLAIN {
            return None;
        }
        inflated
    } else {
        plain
    };
    serde_json::from_slice(&json).ok()
}
pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}
/// Requests older than 60 s or more than 30 s in the future are ignored.
pub fn fresh(ts: i64, now: i64) -> bool {
    let age = now.saturating_sub(ts);
    (-MAX_FUTURE_MS..=MAX_AGE_MS).contains(&age)
}
#[derive(Deserialize)]
struct Message {
    v: u32,
    #[serde(rename = "type")]
    kind: String,
    id: String,
    secret: String,
    #[serde(default)]
    offer: String,
    ts: i64,
    /// The phone can inflate a compressed answer (DecompressionStream "deflate-raw").
    #[serde(default)]
    z: u8,
}
/// Remembers accepted blobs (by IV) so a relayed message is processed at most once.
#[derive(Default)]
pub struct Seen(HashMap<String, Instant>);
impl Seen {
    fn first(&mut self, body: &str) -> bool {
        let now = Instant::now();
        self.0.retain(|_, at| now.duration_since(*at) < SEEN_FOR);
        if self.0.len() >= MAX_SEEN {
            return false;
        }
        // 16 base64url characters = the 12-byte random IV.
        self.0
            .insert(body.get(..16).unwrap_or(body).to_owned(), now)
            .is_none()
    }
}
/// Handles one message from the request topic. Returns the reply topic and encrypted body
/// to publish, or `None` when nothing should be sent (forged, stale, duplicate or
/// malformed messages are ignored silently, and "bye" needs no reply).
pub async fn process(
    server: &Server,
    keys: &Keys,
    seen: &Mutex<Seen>,
    body: &str,
    now: i64,
) -> Option<(String, String)> {
    let value = decode(keys, &keys.request_topic, body)?;
    let message = serde_json::from_value::<Message>(value).ok()?;
    if message.v != 1
        || !fresh(message.ts, now)
        || !web_mic::valid_id(&message.id)
        || !web_mic::valid_token(&message.secret)
    {
        return None;
    }
    if !seen.lock().unwrap().first(body) {
        return None;
    }
    match message.kind.as_str() {
        "connect" => {
            let topic = keys.reply_topic(&message.id);
            let reply = match web_mic::connect(
                server,
                Connect {
                    id: message.id.clone(),
                    secret: message.secret,
                    offer: message.offer,
                },
            )
            .await
            {
                Ok(answer) => {
                    serde_json::json!({"v":1,"type":"answer","id":message.id,"answer":answer})
                }
                Err(Refusal::Offer) => return None,
                Err(refusal) => {
                    serde_json::json!({"v":1,"type":"error","id":message.id,"error":refusal.code()})
                }
            };
            let body = encode(keys, &topic, &reply, message.z == 1).or_else(|| {
                let error =
                    serde_json::json!({"v":1,"type":"error","id":message.id,"error":"connection"});
                encode(keys, &topic, &error, false)
            })?;
            Some((topic, body))
        }
        "bye" => {
            web_mic::disconnect(server, &message.id, &message.secret).await;
            None
        }
        _ => None,
    }
}

// --- Minimal HTTP/1.1 client over rustls (ring) for the relay; plain http for tests. ---

struct Endpoint {
    tls: bool,
    host: String,
    port: u16,
}
fn endpoint(base: &str) -> Result<Endpoint, String> {
    let (tls, rest) = if let Some(rest) = base.strip_prefix("https://") {
        (true, rest)
    } else if let Some(rest) = base.strip_prefix("http://") {
        (false, rest)
    } else {
        return Err("relay url".into());
    };
    let authority = rest.trim_end_matches('/');
    if authority.is_empty() || authority.contains(['/', '@', '?', '#']) {
        return Err("relay url".into());
    }
    let (host, port) = match authority.rsplit_once(':') {
        Some((host, port)) => (host, port.parse().map_err(|_| "relay port")?),
        None => (authority, if tls { 443 } else { 80 }),
    };
    Ok(Endpoint {
        tls,
        host: host.to_owned(),
        port,
    })
}
trait Io: AsyncRead + AsyncWrite + Unpin + Send {}
impl<T: AsyncRead + AsyncWrite + Unpin + Send> Io for T {}
fn tls_config() -> Result<Arc<rustls::ClientConfig>, String> {
    static CONFIG: OnceLock<Result<Arc<rustls::ClientConfig>, String>> = OnceLock::new();
    CONFIG
        .get_or_init(|| {
            let mut roots = rustls::RootCertStore::empty();
            roots.extend(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
            let mut config = rustls::ClientConfig::builder_with_provider(Arc::new(
                rustls::crypto::ring::default_provider(),
            ))
            .with_safe_default_protocol_versions()
            .map_err(|e| e.to_string())?
            .with_root_certificates(roots)
            .with_no_client_auth();
            config.alpn_protocols = vec![b"http/1.1".to_vec()];
            Ok(Arc::new(config))
        })
        .clone()
}
/// Keeps the connection task alive as long as the response is in use.
struct Connection(tokio::task::JoinHandle<()>);
impl Drop for Connection {
    fn drop(&mut self) {
        self.0.abort();
    }
}
async fn send(
    base: &str,
    method: Method,
    path: &str,
    body: Option<String>,
) -> Result<(Response<Incoming>, Connection), String> {
    let target = endpoint(base)?;
    let work = async {
        let tcp = TcpStream::connect((target.host.as_str(), target.port))
            .await
            .map_err(|e| e.to_string())?;
        let _ = tcp.set_nodelay(true);
        let io: Box<dyn Io> = if target.tls {
            let name = rustls::pki_types::ServerName::try_from(target.host.clone())
                .map_err(|e| e.to_string())?;
            Box::new(
                tokio_rustls::TlsConnector::from(tls_config()?)
                    .connect(name, tcp)
                    .await
                    .map_err(|e| e.to_string())?,
            )
        } else {
            Box::new(tcp)
        };
        let (mut sender, connection) = hyper::client::conn::http1::handshake(TokioIo::new(io))
            .await
            .map_err(|e| e.to_string())?;
        let task = Connection(tokio::spawn(async move {
            let _ = connection.await;
        }));
        let host = if (target.tls && target.port == 443) || (!target.tls && target.port == 80) {
            target.host.clone()
        } else {
            format!("{}:{}", target.host, target.port)
        };
        let mut builder = Request::builder()
            .method(method)
            .uri(path)
            .header(header::HOST, host)
            .header(header::USER_AGENT, "KaraokeLink");
        let body = match body {
            Some(body) => {
                builder = builder.header(header::CONTENT_TYPE, "text/plain");
                Full::new(Bytes::from(body)).boxed()
            }
            None => Empty::<Bytes>::new().boxed(),
        };
        let response = sender
            .send_request(builder.body(body).map_err(|e| e.to_string())?)
            .await
            .map_err(|e| e.to_string())?;
        Ok((response, task))
    };
    tokio::time::timeout(Duration::from_secs(15), work)
        .await
        .map_err(|_| "relay timeout".to_owned())?
}
/// Publishes an encrypted body to a topic.
pub async fn post(base: &str, topic: &str, body: String) -> Result<(), String> {
    let (response, _connection) =
        send(base, Method::POST, &format!("/{topic}"), Some(body)).await?;
    let status = response.status();
    let _ = tokio::time::timeout(Duration::from_secs(5), response.into_body().collect()).await;
    if status == StatusCode::OK {
        Ok(())
    } else {
        Err(format!("relay status {status}"))
    }
}
/// Streams ntfy JSON events (`/<topic>/json?since=...`), calling `event` for each line.
/// Returns when the stream ends, idles too long, or `event` returns false.
pub async fn stream(
    base: &str,
    topic: &str,
    since: &str,
    mut event: impl FnMut(serde_json::Value) -> bool,
) -> Result<(), String> {
    let (response, _connection) = send(
        base,
        Method::GET,
        &format!("/{topic}/json?since={since}"),
        None,
    )
    .await?;
    if response.status() != StatusCode::OK {
        return Err(format!("relay status {}", response.status()));
    }
    let mut body = response.into_body();
    let mut line = Vec::new();
    loop {
        let frame = match tokio::time::timeout(IDLE, body.frame()).await {
            Err(_) => return Err("relay idle".into()),
            Ok(None) => return Ok(()),
            Ok(Some(frame)) => frame.map_err(|e| e.to_string())?,
        };
        let Some(data) = frame.data_ref() else {
            continue;
        };
        for &byte in data.iter() {
            if byte != b'\n' {
                if line.len() > LIMIT * 4 {
                    return Err("relay line".into());
                }
                line.push(byte);
                continue;
            }
            let parsed = serde_json::from_slice::<serde_json::Value>(&line);
            line.clear();
            if let Ok(value) = parsed {
                if !event(value) {
                    return Ok(());
                }
            }
        }
    }
}
fn valid_message_id(id: &str) -> bool {
    (1..=64).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_alphanumeric())
}
fn dispatch(
    handlers: &mut JoinSet<()>,
    limit: &Arc<Semaphore>,
    context: &(Arc<Server>, Arc<Keys>, Arc<Mutex<Seen>>, String),
    body: String,
) {
    // At most 8 pairings are negotiated at once; extra messages are dropped (the phone
    // times out and can retry).
    let Ok(permit) = limit.clone().try_acquire_owned() else {
        return;
    };
    let (server, keys, seen, base) = context.clone();
    handlers.spawn(async move {
        let _permit = permit;
        if let Some((topic, reply)) = process(&server, &keys, &seen, &body, now_ms()).await {
            let _ = post(&base, &topic, reply).await;
        }
    });
}
/// Keeps a subscription to the request topic while the web microphone server runs.
/// `state` reports "connecting", "ready" or "offline" for the dashboard (a soft note only).
pub async fn run(
    server: Arc<Server>,
    base: String,
    state: watch::Sender<&'static str>,
    mut stop: watch::Receiver<bool>,
) {
    let Some(keys) = Keys::from_hex(&server.token).map(Arc::new) else {
        return;
    };
    let context = (
        server,
        keys.clone(),
        Arc::new(Mutex::new(Seen::default())),
        base.clone(),
    );
    let limit = Arc::new(Semaphore::new(8));
    // Start 30 s back so a phone that posted just before the subscription is still served;
    // afterwards resume from the last message id the relay delivered. Anything older than
    // the freshness window is rejected by `process` anyway.
    let mut since = ((now_ms() / 1000) - 30).to_string();
    let mut backoff = Duration::from_secs(1);
    let mut handlers = JoinSet::new();
    loop {
        let _ = state.send("connecting");
        let mut opened = false;
        let (incoming, mut queue) = tokio::sync::mpsc::unbounded_channel::<String>();
        let from = since.clone();
        let stopped = {
            let subscription = stream(&base, &keys.request_topic, &from, |event| {
                match event["event"].as_str() {
                    Some("open") => {
                        opened = true;
                        let _ = state.send("ready");
                    }
                    Some("message") => {
                        if let Some(id) = event["id"].as_str().filter(|id| valid_message_id(id)) {
                            since = id.to_owned();
                        }
                        if let Some(body) = event["message"].as_str() {
                            let _ = incoming.send(body.to_owned());
                        }
                    }
                    _ => {}
                }
                true
            });
            tokio::pin!(subscription);
            loop {
                tokio::select! {
                    _ = stop.changed() => break true,
                    _ = &mut subscription => break false,
                    Some(body) = queue.recv() => dispatch(&mut handlers, &limit, &context, body),
                    _ = handlers.join_next(), if !handlers.is_empty() => {},
                }
            }
        };
        // Messages delivered together with the end of the stream.
        while let Ok(body) = queue.try_recv() {
            dispatch(&mut handlers, &limit, &context, body);
        }
        if stopped {
            break;
        }
        if opened {
            backoff = Duration::from_secs(1);
        }
        let _ = state.send("offline");
        tokio::select! {
            _ = tokio::time::sleep(backoff) => {},
            _ = stop.changed() => break,
        }
        backoff = (backoff * 2).min(Duration::from_secs(60));
    }
    handlers.abort_all();
    while handlers.join_next().await.is_some() {}
    let _ = state.send("off");
}
#[cfg(test)]
mod tests {
    use super::*;
    use crate::browser_audio::Event;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use tokio::{
        io::{AsyncReadExt, AsyncWriteExt},
        net::TcpListener,
        sync::Mutex as AsyncMutex,
    };

    // Shared with web-mic/tests/relay.test.mjs: both sides must produce and accept these.
    const KEY: &str = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f";
    const ID: &str = "11111111-1111-4111-8111-111111111111";
    const REQUEST_TOPIC: &str = "kl12b82b8d2cc41278745cd5808e7b83fbe2f13925";
    const REPLY_TOPIC: &str = "kl589d6cf4f12785efabe9914fe737b9e2e63ce9dd";
    const BYE_BODY: &str = "oKGio6SlpqeoqaqrRzrK-VaQHZmmi3ejpb7xtL4DwCJmJ7FWdejQFjRhDRq5UFrPI0XQmaS-6O2fdOQe7BGBBFO8Be5MWeqb3V7nvJbFiDvrRGrjDkIq1sZxzoeNypR68KC48ecqbbbdoz2Pn9pKxX0DjcViTXC4d833pMOI8NGmak3NG66IQ2E9Oq-DPtxYL_K55-DkZJFmQxRKfIu0GwLyu1eO60FlJ-2NO_tbrSVwZmwfLfw1KcWhTw";
    const ERROR_BODY: &str = "sLGys7S1tre4ubq7Bdlq1D7iq0-c8cba3AerGIIeI-yGpBsp6Bojcs0_R01CP96UXzNMHLmhtDWN2B4f6kHe9qYRZTfT4_ouD_XKg5xBVk9DAlw_rBrd1zYMtcknqAj1RASgw2gpATXrWdCkGg";
    const COMPRESSED_BODY: &str = "wMHCw8TFxsfIycrL8gBO8I8djYCZ7PKhlSlJicrQZt-xY1CR_44u-HYv281qkaMHOzDnefU-D1SIlV6fA5sXzTMbvgEFK1eO5rDvQi8nzROUhuv0U86PDVwC";
    fn iv(start: u8) -> [u8; 12] {
        std::array::from_fn(|i| start + i as u8)
    }
    fn bye_json() -> String {
        format!(
            r#"{{"v":1,"type":"bye","id":"{ID}","secret":"{}","ts":1700000000000}}"#,
            "b".repeat(64)
        )
    }
    fn server(token: &str) -> (Arc<Server>, std::sync::mpsc::Receiver<Event>) {
        let (events, input) = std::sync::mpsc::sync_channel(256);
        (
            Arc::new(Server {
                token: token.into(),
                events,
                measuring: Arc::default(),
                peers: AsyncMutex::new(HashMap::new()),
            }),
            input,
        )
    }
    fn message(keys: &Keys, value: serde_json::Value) -> String {
        keys.seal(&keys.request_topic, value.to_string().as_bytes())
            .unwrap()
    }

    #[test]
    fn interop_vectors_match_the_browser() {
        let keys = Keys::from_hex(KEY).unwrap();
        assert_eq!(keys.request_topic, REQUEST_TOPIC);
        assert_eq!(keys.reply_topic(ID), REPLY_TOPIC);
        assert!(!keys.request_topic.contains(&KEY[..8]));
        assert_eq!(
            keys.seal_with(REQUEST_TOPIC, bye_json().as_bytes(), iv(0xa0)),
            BYE_BODY
        );
        let error = format!(r#"{{"v":1,"type":"error","id":"{ID}","error":"full"}}"#);
        assert_eq!(
            keys.seal_with(REPLY_TOPIC, error.as_bytes(), iv(0xb0)),
            ERROR_BODY
        );
        assert_eq!(
            decode(&keys, REQUEST_TOPIC, BYE_BODY).unwrap(),
            serde_json::from_str::<serde_json::Value>(&bye_json()).unwrap()
        );
        // Compressed by node's zlib (deflate-raw), as a browser CompressionStream would.
        assert_eq!(
            decode(&keys, REPLY_TOPIC, COMPRESSED_BODY).unwrap(),
            serde_json::json!({"v":1,"type":"answer","id":ID,"answer":"v=0\r\n".repeat(40)})
        );
    }
    #[test]
    fn rejects_tampering_wrong_topic_and_wrong_key() {
        let keys = Keys::from_hex(KEY).unwrap();
        let mut flipped = BYE_BODY.to_owned().into_bytes();
        flipped[40] = if flipped[40] == b'A' { b'B' } else { b'A' };
        assert!(keys
            .open(REQUEST_TOPIC, std::str::from_utf8(&flipped).unwrap())
            .is_none());
        assert!(keys.open(REPLY_TOPIC, BYE_BODY).is_none());
        assert!(Keys::from_hex(&"f".repeat(64))
            .unwrap()
            .open(REQUEST_TOPIC, BYE_BODY)
            .is_none());
        for body in ["", "AAAA", "not base64!", &"A".repeat(LIMIT * 3)] {
            assert!(keys.open(REQUEST_TOPIC, body).is_none(), "{body}");
        }
        assert!(Keys::from_hex("abc").is_none());
        assert!(Keys::from_hex(&"g".repeat(64)).is_none());
    }
    #[test]
    fn replay_window_accepts_60_s_old_and_30_s_future_only() {
        let now = 1_700_000_000_000;
        assert!(fresh(now, now));
        assert!(fresh(now - 60_000, now));
        assert!(!fresh(now - 60_001, now));
        assert!(fresh(now + 30_000, now));
        assert!(!fresh(now + 30_001, now));
        assert!(!fresh(i64::MIN, now));
        assert!(!fresh(i64::MAX, now));
        let mut seen = Seen::default();
        assert!(seen.first(BYE_BODY));
        assert!(!seen.first(BYE_BODY), "the same blob is accepted only once");
        assert!(seen.first(ERROR_BODY));
    }
    #[test]
    fn compresses_answers_only_when_needed_and_allowed() {
        let keys = Keys::from_hex(KEY).unwrap();
        let small = serde_json::json!({"v":1,"type":"answer","id":ID,"answer":"v=0\r\n"});
        let body = encode(&keys, REPLY_TOPIC, &small, true).unwrap();
        assert_eq!(keys.open(REPLY_TOPIC, &body).unwrap()[0], b'{');
        let candidates = (0..60)
            .map(|n| {
                format!("a=candidate:{n} 1 udp 2130706431 192.168.{n}.20 5{n:04} typ host\r\n")
            })
            .collect::<String>();
        let large = serde_json::json!({"v":1,"type":"answer","id":ID,"answer":candidates});
        assert!(encode(&keys, REPLY_TOPIC, &large, false).is_none());
        let body = encode(&keys, REPLY_TOPIC, &large, true).unwrap();
        assert!(body.len() <= LIMIT);
        assert_eq!(keys.open(REPLY_TOPIC, &body).unwrap()[0], COMPRESSED);
        assert_eq!(decode(&keys, REPLY_TOPIC, &body).unwrap(), large);
    }
    #[test]
    fn relay_urls_are_parsed_strictly() {
        let parsed = endpoint(RELAY).unwrap();
        assert!(parsed.tls && parsed.host == "ntfy.sh" && parsed.port == 443);
        let parsed = endpoint("http://127.0.0.1:8080/").unwrap();
        assert!(!parsed.tls && parsed.host == "127.0.0.1" && parsed.port == 8080);
        for bad in [
            "ftp://x",
            "https://",
            "https://a/b",
            "https://u@h",
            "http://h:x",
        ] {
            assert!(endpoint(bad).is_err(), "{bad}");
        }
    }
    #[tokio::test]
    async fn forged_stale_malformed_and_duplicate_messages_are_ignored() {
        let (server, _events) = server(KEY);
        let keys = Keys::from_hex(KEY).unwrap();
        let seen = Mutex::new(Seen::default());
        let now = now_ms();
        let secret = "c".repeat(64);
        let connect = |id: &str, offer: &str, ts: i64| serde_json::json!({"v":1,"type":"connect","id":id,"secret":secret,"offer":offer,"ts":ts});
        let other = Keys::from_hex(&"e".repeat(64)).unwrap();
        let forged = other
            .seal(
                &keys.request_topic,
                connect(ID, "m=application", now).to_string().as_bytes(),
            )
            .unwrap();
        let cases = [
            forged,
            "garbage".to_owned(),
            message(&keys, connect(ID, "m=application", now - 61_000)),
            message(&keys, connect(ID, "m=application", now + 31_000)),
            message(&keys, connect("short", "m=application", now)),
            message(&keys, connect(ID, "v=0 no data channel", now)),
            message(
                &keys,
                serde_json::json!({"v":2,"type":"connect","id":ID,"secret":secret,"offer":"m=application","ts":now}),
            ),
            message(
                &keys,
                serde_json::json!({"v":1,"type":"connect","id":ID,"secret":"short","offer":"m=application","ts":now}),
            ),
            message(
                &keys,
                serde_json::json!({"v":1,"type":"unknown","id":ID,"secret":secret,"ts":now}),
            ),
            message(
                &keys,
                serde_json::json!({"v":1,"type":"bye","id":ID,"secret":secret,"ts":now}),
            ),
            // A blob sealed for another topic is rejected by the AAD check.
            keys.seal(
                &keys.reply_topic(ID),
                connect(ID, "m=application", now).to_string().as_bytes(),
            )
            .unwrap(),
        ];
        for body in &cases {
            assert!(
                process(&server, &keys, &seen, body, now).await.is_none(),
                "{body}"
            );
        }
        assert!(server.peers.lock().await.is_empty());
    }

    /// Stand-in for ntfy.sh: `POST /<topic>` stores a message, `GET /<topic>/json?since=`
    /// streams an "open" event, the matching stored messages and then new ones live.
    #[derive(Default)]
    struct Mock {
        messages: std::sync::Mutex<Vec<(String, String)>>,
        posts: AtomicUsize,
        notify: tokio::sync::Notify,
    }
    async fn mock_relay() -> (String, Arc<Mock>) {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let mock = Arc::new(Mock::default());
        let state = mock.clone();
        tokio::spawn(async move {
            while let Ok((stream, _)) = listener.accept().await {
                tokio::spawn(mock_connection(stream, state.clone()));
            }
        });
        (base, mock)
    }
    async fn read_more(stream: &mut TcpStream, data: &mut Vec<u8>) -> bool {
        let mut buffer = [0u8; 4096];
        match stream.read(&mut buffer).await {
            Ok(0) | Err(_) => false,
            Ok(n) => {
                data.extend_from_slice(&buffer[..n]);
                true
            }
        }
    }
    async fn mock_connection(mut stream: TcpStream, mock: Arc<Mock>) {
        let mut data = Vec::new();
        let head_end = loop {
            if let Some(end) = data.windows(4).position(|w| w == b"\r\n\r\n") {
                break end + 4;
            }
            if !read_more(&mut stream, &mut data).await {
                return;
            }
        };
        let head = String::from_utf8_lossy(&data[..head_end]).to_string();
        let mut words = head.split_whitespace();
        let method = words.next().unwrap_or("").to_owned();
        let path = words.next().unwrap_or("").to_owned();
        if method == "POST" {
            let length = head
                .lines()
                .find_map(|line| {
                    line.to_ascii_lowercase()
                        .strip_prefix("content-length:")
                        .and_then(|v| v.trim().parse::<usize>().ok())
                })
                .unwrap_or(0);
            while data.len() < head_end + length {
                if !read_more(&mut stream, &mut data).await {
                    return;
                }
            }
            let body = String::from_utf8_lossy(&data[head_end..head_end + length]).to_string();
            mock.posts.fetch_add(1, Ordering::SeqCst);
            mock.messages
                .lock()
                .unwrap()
                .push((path.trim_start_matches('/').to_owned(), body));
            mock.notify.notify_waiters();
            let _ = stream
                .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}")
                .await;
            return;
        }
        let Some((topic, query)) = path.trim_start_matches('/').split_once("/json?since=") else {
            let _ = stream
                .write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n")
                .await;
            return;
        };
        let topic = topic.to_owned();
        // since=<message id "m<index>"> resumes after it; a timestamp replays everything.
        let mut cursor = query
            .strip_prefix('m')
            .and_then(|n| n.parse::<usize>().ok())
            .map_or(0, |n| n + 1);
        let open = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: application/x-ndjson\r\nConnection: close\r\n\r\n{}\n",
            serde_json::json!({"event":"open","topic":topic})
        );
        if stream.write_all(open.as_bytes()).await.is_err() {
            return;
        }
        loop {
            let waiter = mock.notify.notified();
            tokio::pin!(waiter);
            waiter.as_mut().enable();
            let pending = {
                let messages = mock.messages.lock().unwrap();
                let pending = messages
                    .iter()
                    .enumerate()
                    .skip(cursor)
                    .filter(|(_, (t, _))| *t == topic)
                    .map(|(i, (_, body))| {
                        serde_json::json!({"id":format!("m{i}"),"event":"message","topic":topic,"message":body})
                            .to_string()
                            + "\n"
                    })
                    .collect::<String>();
                cursor = messages.len();
                pending
            };
            if !pending.is_empty() && stream.write_all(pending.as_bytes()).await.is_err() {
                return;
            }
            waiter.await;
        }
    }
    async fn next_message(
        events: &mut tokio::sync::mpsc::UnboundedReceiver<serde_json::Value>,
        wait: Duration,
    ) -> Option<String> {
        loop {
            let event = tokio::time::timeout(wait, events.recv()).await.ok()??;
            if event["event"] == "message" {
                return event["message"].as_str().map(str::to_owned);
            }
        }
    }

    #[tokio::test]
    async fn unreachable_relay_reports_offline_and_stops_cleanly() {
        let (server, _events) = server(KEY);
        let unused = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", unused.local_addr().unwrap());
        drop(unused);
        let (state, mut watch_state) = watch::channel("connecting");
        let (stop, stop_rx) = watch::channel(false);
        let task = tokio::spawn(run(server, base, state, stop_rx));
        tokio::time::timeout(
            Duration::from_secs(5),
            watch_state.wait_for(|s| *s == "offline"),
        )
        .await
        .unwrap()
        .unwrap();
        stop.send(true).unwrap();
        tokio::time::timeout(Duration::from_secs(5), task)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(*watch_state.borrow(), "off");
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn pairs_a_real_webrtc_peer_through_a_mock_relay() {
        use webrtc::{
            api::{media_engine::MediaEngine, setting_engine::SettingEngine, APIBuilder},
            ice::mdns::MulticastDnsMode,
            peer_connection::{
                configuration::RTCConfiguration, sdp::session_description::RTCSessionDescription,
            },
        };
        let (base, mock) = mock_relay().await;
        let (server, input) = server(KEY);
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
        let (state, mut watch_state) = watch::channel("connecting");
        let (stop, stop_rx) = watch::channel(false);
        let host = tokio::spawn(run(server.clone(), base.clone(), state, stop_rx));
        tokio::time::timeout(
            Duration::from_secs(5),
            watch_state.wait_for(|s| *s == "ready"),
        )
        .await
        .unwrap()
        .unwrap();

        // Phone: subscribe to the reply topic first, then publish the encrypted offer.
        let keys = Keys::from_hex(KEY).unwrap();
        let reply_topic = keys.reply_topic(ID);
        let (sink, mut replies) = tokio::sync::mpsc::unbounded_channel();
        let reply_base = base.clone();
        let subscriber = tokio::spawn(async move {
            let _ = stream(&reply_base, &reply_topic, "0", |event| {
                sink.send(event).is_ok()
            })
            .await;
        });
        let opened = tokio::time::timeout(Duration::from_secs(5), replies.recv())
            .await
            .unwrap()
            .unwrap();
        assert_eq!(opened["event"], "open");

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
        let offer = phone.local_description().await.unwrap().sdp;
        let secret = "d".repeat(64);
        let connect = |secret: &str| {
            message(
                &keys,
                serde_json::json!({"v":1,"type":"connect","id":ID,"secret":secret,"offer":offer,"z":1,"ts":now_ms()}),
            )
        };
        let reply =
            |body: Option<String>| decode(&keys, &keys.reply_topic(ID), &body.unwrap()).unwrap();
        let first = connect(&secret);
        post(&base, &keys.request_topic, first.clone())
            .await
            .unwrap();
        let answer = reply(next_message(&mut replies, Duration::from_secs(15)).await);
        assert_eq!(answer["type"], "answer", "{answer}");
        assert_eq!(answer["id"], ID);

        // The relay replaying the exact blob is ignored; a fresh request with the same id
        // and secret gets the same answer; a different secret is refused.
        post(&base, &keys.request_topic, first).await.unwrap();
        assert!(next_message(&mut replies, Duration::from_millis(1500))
            .await
            .is_none());
        post(&base, &keys.request_topic, connect(&secret))
            .await
            .unwrap();
        let again = reply(next_message(&mut replies, Duration::from_secs(10)).await);
        assert_eq!(again["answer"], answer["answer"]);
        post(&base, &keys.request_topic, connect(&"e".repeat(64)))
            .await
            .unwrap();
        let refused = reply(next_message(&mut replies, Duration::from_secs(10)).await);
        assert_eq!(
            refused,
            serde_json::json!({"v":1,"type":"error","id":ID,"error":"offline"})
        );
        assert_eq!(server.peers.lock().await.len(), 1);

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

        let bye = message(
            &keys,
            serde_json::json!({"v":1,"type":"bye","id":ID,"secret":secret,"ts":now_ms()}),
        );
        post(&base, &keys.request_topic, bye).await.unwrap();
        let deadline = Instant::now() + Duration::from_secs(5);
        while !server.peers.lock().await.is_empty() {
            assert!(Instant::now() < deadline, "bye must close the peer");
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
        // 5 phone posts and 3 host replies went through the relay.
        assert_eq!(mock.posts.load(Ordering::SeqCst), 8);
        stop.send(true).unwrap();
        tokio::time::timeout(Duration::from_secs(5), host)
            .await
            .unwrap()
            .unwrap();
        subscriber.abort();
        phone.close().await.unwrap();
        bridge.join().unwrap();
    }

    /// Manual smoke test against the real ntfy.sh over rustls (needs internet):
    /// `cargo test -- --ignored real_ntfy`. Uses a random topic and an encrypted body.
    #[tokio::test]
    #[ignore]
    async fn real_ntfy_round_trip_over_rustls() {
        let mut random = [0u8; 32];
        getrandom::getrandom(&mut random).unwrap();
        let keys = Keys::new(random);
        let topic = keys.request_topic.clone();
        let body = keys.seal(&topic, b"{\"v\":1}").unwrap();
        let (sink, mut events) = tokio::sync::mpsc::unbounded_channel();
        let since = ((now_ms() / 1000) - 5).to_string();
        let listen_topic = topic.clone();
        let listener = tokio::spawn(async move {
            stream(RELAY, &listen_topic, &since, |event| {
                sink.send(event).is_ok()
            })
            .await
        });
        let open = tokio::time::timeout(Duration::from_secs(10), events.recv())
            .await
            .unwrap()
            .unwrap();
        assert_eq!(open["event"], "open");
        let started = Instant::now();
        post(RELAY, &topic, body.clone()).await.unwrap();
        let received = next_message(&mut events, Duration::from_secs(10))
            .await
            .unwrap();
        assert_eq!(received, body);
        assert_eq!(keys.open(&topic, &received).unwrap(), b"{\"v\":1}");
        eprintln!("ntfy.sh round trip {:?}", started.elapsed());
        listener.abort();
    }
}
