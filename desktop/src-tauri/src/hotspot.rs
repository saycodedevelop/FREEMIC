//! Built-in Wi-Fi of the PC main device (docs/HOTSPOT.md).
//!
//! The PC creates its own WPA2 network so senders connect to it directly, close by, when the
//! router is far from the room. Two modes:
//! - share internet off (default): a Wi-Fi Direct group owner in legacy mode, an ordinary access
//!   point without internet that works even when the PC has no internet;
//! - share internet on: the Windows Mobile hotspot of the PC's internet connection (at most 8
//!   devices).
//!
//! Everything here except the Windows backend (`win.rs`) is plain Rust: settings and their
//! validation, the Wi-Fi QR text, the address of the new network and a small actor thread that
//! owns the backend's objects (WinRT objects stay on one thread) and publishes a [`Status`].
use qrcode::{render::svg, QrCode};
use serde::{Deserialize, Serialize};
use std::{
    net::{IpAddr, Ipv4Addr},
    path::PathBuf,
    sync::{mpsc, Arc, Mutex},
    thread,
    time::{Duration, Instant},
};

#[cfg(windows)]
mod win;

/// Longest SSID in bytes (UTF-8), IEEE 802.11.
pub const SSID_MAX_BYTES: usize = 32;
/// WPA2 passphrase length in characters (printable ASCII).
pub const PASSWORD_MIN: usize = 8;
pub const PASSWORD_MAX: usize = 63;
/// Default password characters: lowercase letters and digits without i, l, o, 0, 1.
const ALPHABET: &[u8] = b"abcdefghjkmnpqrstuvwxyz23456789";
/// Starting the Mobile hotspot can take several seconds on a slow adapter.
const START_TIMEOUT: Duration = Duration::from_secs(45);
const STOP_TIMEOUT: Duration = Duration::from_secs(15);
/// The actor refreshes client counts and the network address this often while on.
const POLL: Duration = Duration::from_secs(1);
/// The PC's internet connection and the hotspot network category are checked this often.
const CHECK: Duration = Duration::from_secs(5);

/// Which access point runs: Wi-Fi Direct without internet, or the Windows Mobile hotspot.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Mode {
    Local,
    Internet,
}
/// How this PC itself reaches the internet (warning: Wi-Fi shares the radio with the hotspot).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
// Only the Windows backend detects a connection.
#[cfg_attr(not(windows), allow(dead_code))]
pub enum Internet {
    #[default]
    None,
    Wifi,
    Wired,
}

/// Remembered in `hotspot.json` in the app data directory.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub ssid: String,
    pub password: String,
    #[serde(default)]
    pub share_internet: bool,
    /// Set while this app runs a Mobile hotspot, so the next launch stops a session a crash
    /// left behind (a Wi-Fi Direct group ends with the process).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub session: Option<Mode>,
}
impl Settings {
    /// `KaraokeLink-XXXX` and a 10-character password from 12 random bytes.
    fn generate(bytes: [u8; 12]) -> Self {
        Self {
            ssid: format!("KaraokeLink-{:02X}{:02X}", bytes[0], bytes[1]),
            password: bytes[2..]
                .iter()
                .map(|b| ALPHABET[*b as usize % ALPHABET.len()] as char)
                .collect(),
            share_internet: false,
            session: None,
        }
    }
    fn random() -> Self {
        let mut bytes = [0u8; 12];
        if getrandom::getrandom(&mut bytes).is_err() {
            // Still unique enough per PC: the clock's nanoseconds.
            let nanos = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_or(0, |d| d.as_nanos());
            bytes.copy_from_slice(&nanos.to_le_bytes()[..12]);
        }
        Self::generate(bytes)
    }
    /// Saved settings; missing or invalid values are replaced by new random ones.
    pub fn load(path: Option<&PathBuf>) -> Self {
        let fresh = Self::random();
        let Some(saved) = path
            .and_then(|path| std::fs::read(path).ok())
            .and_then(|bytes| serde_json::from_slice::<Self>(&bytes).ok())
        else {
            return fresh;
        };
        Self {
            ssid: if check_ssid(&saved.ssid).is_ok() {
                saved.ssid
            } else {
                fresh.ssid
            },
            password: if check_password(&saved.password).is_ok() {
                saved.password
            } else {
                fresh.password
            },
            ..saved
        }
    }
    fn save(&self, path: Option<&PathBuf>) {
        let Some(path) = path else { return };
        if let Some(directory) = path.parent() {
            let _ = std::fs::create_dir_all(directory);
        }
        if let Ok(bytes) = serde_json::to_vec_pretty(self) {
            let temporary = path.with_extension("json.tmp");
            if std::fs::write(&temporary, bytes).is_ok() {
                let _ = std::fs::rename(&temporary, path);
            }
        }
    }
}

/// 1–32 bytes of UTF-8 without control characters or surrounding spaces.
pub fn check_ssid(ssid: &str) -> Result<(), String> {
    if ssid.is_empty()
        || ssid.len() > SSID_MAX_BYTES
        || ssid.trim() != ssid
        || ssid.chars().any(char::is_control)
    {
        return Err("HOTSPOT_INVALID|ssid".into());
    }
    Ok(())
}
/// WPA2 passphrase: 8–63 printable ASCII characters.
pub fn check_password(password: &str) -> Result<(), String> {
    if !(PASSWORD_MIN..=PASSWORD_MAX).contains(&password.len())
        || !password.bytes().all(|b| (0x20..=0x7e).contains(&b))
    {
        return Err("HOTSPOT_INVALID|password".into());
    }
    Ok(())
}
/// The Wi-Fi network QR understood by Android and iPhone cameras (ZXing "WIFI:" format):
/// `\ ; , : "` are escaped with a backslash.
pub fn wifi_qr(ssid: &str, password: &str) -> String {
    fn escape(value: &str) -> String {
        let mut out = String::with_capacity(value.len());
        for c in value.chars() {
            if matches!(c, '\\' | ';' | ',' | ':' | '"') {
                out.push('\\');
            }
            out.push(c);
        }
        out
    }
    format!("WIFI:T:WPA;S:{};P:{};;", escape(ssid), escape(password))
}

/// An IPv4 address of a network adapter (`adapter`: its GUID on Windows, its name elsewhere).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Nic {
    pub ip: Ipv4Addr,
    pub adapter: String,
}
pub fn nics() -> Vec<Nic> {
    if_addrs::get_if_addrs()
        .unwrap_or_default()
        .into_iter()
        .filter(|i| !i.is_loopback())
        .filter_map(|i| match i.ip() {
            IpAddr::V4(ip) => Some(Nic {
                ip,
                #[cfg(windows)]
                adapter: i.adapter_name,
                #[cfg(not(windows))]
                adapter: i.name,
            }),
            IpAddr::V6(_) => None,
        })
        .collect()
}
/// The PC's address on its own Wi-Fi: Windows gives both the Mobile hotspot and a Wi-Fi Direct
/// group 192.168.137.1 (Internet Connection Sharing); otherwise the private address that
/// appeared after starting.
pub fn pick_address(before: &[Nic], now: &[Nic]) -> Option<Nic> {
    let shared = |ip: Ipv4Addr| ip.octets()[..3] == [192, 168, 137];
    now.iter()
        .find(|nic| shared(nic.ip))
        .or_else(|| {
            now.iter().find(|nic| {
                (nic.ip.is_private() || nic.ip.is_link_local())
                    && !before.iter().any(|old| old.ip == nic.ip)
            })
        })
        .cloned()
}
/// Same adapter GUID, with or without braces, in any case.
#[cfg(any(windows, test))]
pub fn same_adapter(a: &str, b: &str) -> bool {
    let clean = |s: &str| {
        s.trim_matches(|c| c == '{' || c == '}')
            .to_ascii_uppercase()
    };
    !a.is_empty() && clean(a) == clean(b)
}

/// The hotspot address while on: listed first in "Connect by IP" and the web-mic QR.
static ADDRESS: Mutex<Option<String>> = Mutex::new(None);
fn put_first(addresses: &mut Vec<String>, first: Option<&str>) {
    if let Some(index) = first.and_then(|first| addresses.iter().position(|a| a == first)) {
        let address = addresses.remove(index);
        addresses.insert(0, address);
    }
}
/// Moves the hotspot address (when on) to the front of the PC's address list.
pub fn put_hotspot_first(addresses: &mut Vec<String>) {
    let first = ADDRESS.lock().unwrap().clone();
    put_first(addresses, first.as_deref());
}

/// `hotspot_status` (contract: docs/HOTSPOT.md).
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    /// "off", "starting", "on" or "error".
    pub state: &'static str,
    /// Mode of the running (or last) access point.
    pub mode: Option<Mode>,
    /// Remembered settings (the running ones while on).
    pub ssid: String,
    pub password: String,
    pub share_internet: bool,
    /// Connected devices and the limit (Mobile hotspot only; `null` when unknown).
    pub clients: Option<u32>,
    pub max_clients: Option<u32>,
    /// This PC's IPv4 address on its own Wi-Fi once Windows assigned it.
    pub address: Option<String>,
    /// How the PC reaches the internet.
    pub internet: Internet,
    /// Windows treats the new network as Public (the firewall may block senders); `null` unknown.
    pub public_network: Option<bool>,
    /// Last error code ("HOTSPOT_UNSUPPORTED|", "NO_INTERNET_PROFILE|", "WIFI_OFF|",
    /// "HOTSPOT_STOPPED|", "HOTSPOT_FAILED|<detail>").
    pub error: Option<String>,
    /// `WIFI:T:WPA;S:…;P:…;;` while on, else "".
    pub wifi_qr: String,
    pub wifi_qr_svg: String,
}
impl Status {
    fn new(settings: &Settings) -> Self {
        Self {
            state: "off",
            mode: None,
            ssid: settings.ssid.clone(),
            password: settings.password.clone(),
            share_internet: settings.share_internet,
            clients: None,
            max_clients: None,
            address: None,
            internet: Internet::None,
            public_network: None,
            error: None,
            wifi_qr: String::new(),
            wifi_qr_svg: String::new(),
        }
    }
}

/// What the backend reports while an access point runs.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Poll {
    pub running: bool,
    pub clients: Option<u32>,
    pub max_clients: Option<u32>,
}
/// The platform's access point. Created and used on the actor thread only.
pub trait Backend {
    /// Starts the access point; returns once it runs, else an error code.
    fn start(&mut self, mode: Mode, ssid: &str, password: &str) -> Result<(), String>;
    fn stop(&mut self);
    fn poll(&mut self) -> Poll;
    fn internet(&mut self) -> Internet;
    /// Network category of an adapter: `Some(true)` for Public.
    fn public_network(&mut self, adapter: &str) -> Option<bool>;
    /// Stops a Mobile hotspot left running by a previous launch.
    fn cleanup(&mut self);
}

#[cfg(windows)]
pub fn platform() -> Box<dyn Backend> {
    Box::new(win::Windows::new())
}
#[cfg(not(windows))]
pub fn platform() -> Box<dyn Backend> {
    Box::new(Unsupported)
}
/// Other systems: the desktop app ships for Windows only.
#[cfg(not(windows))]
struct Unsupported;
#[cfg(not(windows))]
impl Backend for Unsupported {
    fn start(&mut self, _: Mode, _: &str, _: &str) -> Result<(), String> {
        Err("HOTSPOT_UNSUPPORTED|Windows only".into())
    }
    fn stop(&mut self) {}
    fn poll(&mut self) -> Poll {
        Poll::default()
    }
    fn internet(&mut self) -> Internet {
        Internet::None
    }
    fn public_network(&mut self, _: &str) -> Option<bool> {
        None
    }
    fn cleanup(&mut self) {}
}

enum Request {
    Start {
        settings: Settings,
        reply: mpsc::Sender<Result<(), String>>,
    },
    Stop(mpsc::Sender<()>),
    Shutdown(mpsc::Sender<()>),
}
/// The dashboard's side of the actor.
pub struct Handle {
    requests: mpsc::Sender<Request>,
    status: Arc<Mutex<Status>>,
}
impl Handle {
    pub fn status(&self) -> Status {
        self.status.lock().unwrap().clone()
    }
    /// Validates and remembers the settings, then (re)starts the access point.
    pub fn start(&self, share_internet: bool, ssid: &str, password: &str) -> Result<(), String> {
        check_ssid(ssid)?;
        check_password(password)?;
        let (reply, response) = mpsc::channel();
        let settings = Settings {
            ssid: ssid.into(),
            password: password.into(),
            share_internet,
            session: None,
        };
        self.requests
            .send(Request::Start { settings, reply })
            .map_err(|_| "HOTSPOT_FAILED|stopped".to_owned())?;
        match response.recv_timeout(START_TIMEOUT) {
            Ok(result) => result,
            Err(mpsc::RecvTimeoutError::Timeout) => Err("HOTSPOT_FAILED|timeout".into()),
            // The actor ended (app exit) before answering.
            Err(mpsc::RecvTimeoutError::Disconnected) => Err("HOTSPOT_FAILED|stopped".into()),
        }
    }
    pub fn stop(&self) {
        let (reply, response) = mpsc::channel();
        if self.requests.send(Request::Stop(reply)).is_ok() {
            let _ = response.recv_timeout(STOP_TIMEOUT);
        }
    }
    /// Stops the access point and ends the actor (app exit).
    pub fn shutdown(&self) {
        let (reply, response) = mpsc::channel();
        if self.requests.send(Request::Shutdown(reply)).is_ok() {
            let _ = response.recv_timeout(STOP_TIMEOUT);
        }
    }
}

struct Session {
    mode: Mode,
    /// Addresses before starting, to find the new network's.
    before: Vec<Nic>,
    adapter: Option<String>,
}
struct Actor {
    backend: Box<dyn Backend>,
    path: Option<PathBuf>,
    settings: Settings,
    status: Arc<Mutex<Status>>,
    session: Option<Session>,
}
impl Actor {
    fn set(&self, change: impl FnOnce(&mut Status)) {
        change(&mut self.status.lock().unwrap());
    }
    fn mark(&mut self, session: Option<Mode>) {
        self.settings.session = session;
        self.settings.save(self.path.as_ref());
    }
    fn start(&mut self, settings: Settings) -> Result<(), String> {
        self.stop();
        let mode = if settings.share_internet {
            Mode::Internet
        } else {
            Mode::Local
        };
        self.settings = settings;
        // Remember the settings (and a Mobile hotspot session) before Windows starts it.
        self.mark((mode == Mode::Internet).then_some(mode));
        let settings = self.settings.clone();
        self.set(|s| {
            *s = Status {
                state: "starting",
                mode: Some(mode),
                internet: s.internet,
                ..Status::new(&settings)
            }
        });
        let before = nics();
        let result = self.backend.start(mode, &settings.ssid, &settings.password);
        match &result {
            Ok(()) => {
                let text = wifi_qr(&settings.ssid, &settings.password);
                let svg = QrCode::new(text.as_bytes())
                    .map(|code| code.render::<svg::Color>().min_dimensions(200, 200).build())
                    .unwrap_or_default();
                self.set(|s| {
                    s.state = "on";
                    s.wifi_qr = text;
                    s.wifi_qr_svg = svg;
                });
                self.session = Some(Session {
                    mode,
                    before,
                    adapter: None,
                });
                self.refresh(true);
            }
            Err(error) => {
                if mode == Mode::Internet {
                    self.mark(None);
                }
                self.set(|s| {
                    s.state = "error";
                    s.error = Some(error.clone());
                });
            }
        }
        result
    }
    fn stop(&mut self) {
        if let Some(session) = self.session.take() {
            self.backend.stop();
            if session.mode == Mode::Internet {
                self.mark(None);
            }
        }
        *ADDRESS.lock().unwrap() = None;
        let settings = self.settings.clone();
        self.set(|s| {
            *s = Status {
                internet: s.internet,
                ..Status::new(&settings)
            }
        });
    }
    /// Client counts and the network address every second; internet and category every 5 s.
    fn refresh(&mut self, checks: bool) {
        if checks {
            let internet = self.backend.internet();
            self.set(|s| s.internet = internet);
        }
        let Some(session) = self.session.as_mut() else {
            return;
        };
        let poll = self.backend.poll();
        if !poll.running {
            // Windows ended it (radio off, adapter removed, power saving with no devices).
            let mode = session.mode;
            self.session = None;
            self.backend.stop();
            if mode == Mode::Internet {
                self.mark(None);
            }
            *ADDRESS.lock().unwrap() = None;
            let settings = self.settings.clone();
            self.set(|s| {
                *s = Status {
                    state: "error",
                    error: Some("HOTSPOT_STOPPED|".into()),
                    internet: s.internet,
                    ..Status::new(&settings)
                }
            });
            return;
        }
        let nic = pick_address(&session.before, &nics());
        let changed = nic.as_ref().map(|n| &n.adapter) != session.adapter.as_ref();
        session.adapter = nic.as_ref().map(|n| n.adapter.clone());
        let public = match (&nic, checks || changed) {
            (Some(nic), true) => {
                let public = self.backend.public_network(&nic.adapter);
                let rule = public == Some(true) && installer_rule_present();
                Some(firewall_blocks(public, &nic.ip.to_string(), rule))
            }
            (None, _) => Some(None),
            (Some(_), false) => None,
        };
        let address = nic.map(|n| n.ip.to_string());
        *ADDRESS.lock().unwrap() = address.clone();
        self.set(|s| {
            s.clients = poll.clients;
            s.max_clients = poll.max_clients;
            s.address = address;
            if let Some(public) = public {
                s.public_network = public;
            }
        });
    }
    fn run(mut self, requests: mpsc::Receiver<Request>) {
        if self.settings.session.is_some() {
            self.backend.cleanup();
            self.mark(None);
        }
        let mut checked: Option<Instant> = None;
        loop {
            match requests.recv_timeout(POLL) {
                Ok(Request::Start { settings, reply }) => {
                    let _ = reply.send(self.start(settings));
                    checked = Some(Instant::now());
                    continue;
                }
                Ok(Request::Stop(reply)) => {
                    self.stop();
                    let _ = reply.send(());
                }
                Ok(Request::Shutdown(reply)) => {
                    self.stop();
                    let _ = reply.send(());
                    return;
                }
                Err(mpsc::RecvTimeoutError::Disconnected) => {
                    self.stop();
                    return;
                }
                Err(mpsc::RecvTimeoutError::Timeout) => {}
            }
            let due = checked.is_none_or(|at| at.elapsed() >= CHECK);
            if due {
                checked = Some(Instant::now());
            }
            self.refresh(due);
        }
    }
}
/// Loads the settings from `path` and starts the actor thread with the backend `factory` makes
/// (on that thread). A Mobile hotspot session left by a crash is stopped first.
pub fn spawn(
    path: Option<PathBuf>,
    factory: impl FnOnce() -> Box<dyn Backend> + Send + 'static,
) -> Handle {
    let settings = Settings::load(path.as_ref());
    let status = Arc::new(Mutex::new(Status::new(&settings)));
    let (requests, receiver) = mpsc::channel();
    let shared = status.clone();
    thread::spawn(move || {
        Actor {
            backend: factory(),
            path,
            settings,
            status: shared,
            session: None,
        }
        .run(receiver)
    });
    Handle { requests, status }
}
/// Firewall rule added by the installer (desktop/src-tauri/windows/hooks.nsh): allows the app on
/// Public networks for remote addresses in the Internet Connection Sharing subnet only.
#[cfg(any(windows, test))]
pub const INSTALLER_RULE: &str = "KaraokeLink built-in Wi-Fi";
const ICS_PREFIX: &str = "192.168.137.";
/// Whether to warn that the firewall may block senders: a Public network is fine when the
/// installer's rule exists and the PC's address is on the subnet that rule covers.
pub fn firewall_blocks(public: Option<bool>, address: &str, rule: bool) -> Option<bool> {
    match public {
        Some(true) if rule && address.starts_with(ICS_PREFIX) => Some(false),
        other => other,
    }
}
/// Looks up the installer's rule (reading firewall rules needs no administrator rights).
#[cfg(windows)]
fn installer_rule_present() -> bool {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    std::process::Command::new("netsh")
        .args(["advfirewall", "firewall", "show", "rule"])
        .raw_arg(format!("name=\"{INSTALLER_RULE}\""))
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .is_ok_and(|o| o.status.success())
}
#[cfg(not(windows))]
fn installer_rule_present() -> bool {
    false
}
/// Opens the Windows "Allowed apps" firewall page, where the user can allow KaraokeLink on
/// Public networks (changing it asks for administrator approval there, not in this app).
pub fn open_firewall_settings() -> Result<(), String> {
    let mut child = std::process::Command::new("control.exe")
        .args([
            "/name",
            "Microsoft.WindowsFirewall",
            "/page",
            "pageConfigureApps",
        ])
        .spawn()
        .map_err(|e| format!("LINK_FAILED|{e}"))?;
    thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_installer_rule_covers_public_networks_on_the_ics_subnet_only() {
        assert_eq!(
            firewall_blocks(Some(true), "192.168.137.1", true),
            Some(false)
        );
        assert_eq!(
            firewall_blocks(Some(true), "192.168.137.1", false),
            Some(true)
        );
        assert_eq!(
            firewall_blocks(Some(true), "192.168.49.1", true),
            Some(true)
        );
        assert_eq!(
            firewall_blocks(Some(false), "192.168.137.1", false),
            Some(false)
        );
        assert_eq!(firewall_blocks(None, "192.168.137.1", true), None);
        assert!(!INSTALLER_RULE.is_empty());
        let hooks = include_str!("../windows/hooks.nsh");
        assert!(hooks.contains(&format!("\"{INSTALLER_RULE}\"")));
        assert!(hooks.contains("remoteip=192.168.137.0/24") && hooks.contains("profile=public"));
    }
    #[test]
    fn defaults_are_a_karaokelink_name_and_a_random_wpa2_password() {
        let settings = Settings::generate([0xab, 0x01, 0, 1, 2, 30, 31, 32, 200, 255, 7, 8]);
        assert_eq!(settings.ssid, "KaraokeLink-AB01");
        assert_eq!(settings.password, "abc9abrhhj");
        assert!(!settings.share_internet && settings.session.is_none());
        let random = Settings::random();
        assert!(random.ssid.starts_with("KaraokeLink-") && random.ssid.len() == 16);
        assert!(check_ssid(&random.ssid).is_ok() && check_password(&random.password).is_ok());
        assert_eq!(random.password.len(), 10);
        assert!(random.password.bytes().all(|b| ALPHABET.contains(&b)));
        assert_ne!(Settings::random().password, random.password);
    }

    #[test]
    fn ssid_and_password_follow_wpa2_limits() {
        let long = "x".repeat(32);
        for ok in ["K", "KaraokeLink-1A2B", "ห้องร้อง 5", long.as_str(), "a b"] {
            assert!(check_ssid(ok).is_ok(), "{ok}");
        }
        // 11 Thai characters are 33 bytes.
        let (long, thai) = ("x".repeat(33), "ก".repeat(11));
        for bad in [
            "",
            " lead",
            "trail ",
            "tab\there",
            long.as_str(),
            thai.as_str(),
        ] {
            assert_eq!(check_ssid(bad), Err("HOTSPOT_INVALID|ssid".into()), "{bad}");
        }
        let long = "p".repeat(63);
        for ok in ["12345678", "pass word;:,\"\\~", long.as_str()] {
            assert!(check_password(ok).is_ok(), "{ok}");
        }
        let long = "p".repeat(64);
        for bad in ["1234567", long.as_str(), "รหัสผ่าน1234", "new\nline12"] {
            assert_eq!(
                check_password(bad),
                Err("HOTSPOT_INVALID|password".into()),
                "{bad}"
            );
        }
    }

    #[test]
    fn wifi_qr_escapes_special_characters() {
        assert_eq!(
            wifi_qr("KaraokeLink-1A2B", "abcd2345"),
            "WIFI:T:WPA;S:KaraokeLink-1A2B;P:abcd2345;;"
        );
        assert_eq!(
            wifi_qr(r#"My;Room,"A":\B"#, r"p;a,s:s\w"),
            r#"WIFI:T:WPA;S:My\;Room\,\"A\"\:\\B;P:p\;a\,s\:s\\w;;"#
        );
        assert_eq!(
            wifi_qr("ห้อง 1", "12345678"),
            "WIFI:T:WPA;S:ห้อง 1;P:12345678;;"
        );
    }

    #[test]
    fn settings_are_remembered_and_invalid_values_replaced() {
        let dir = std::env::temp_dir().join(format!("kl-hotspot-{}", std::process::id()));
        let path = dir.join("hotspot.json");
        let _ = std::fs::remove_dir_all(&dir);
        let first = Settings::load(Some(&path));
        assert!(!path.exists(), "nothing is written before the first start");
        let saved = Settings {
            ssid: "Room 5".into(),
            password: "secret-pass".into(),
            share_internet: true,
            session: Some(Mode::Internet),
        };
        saved.save(Some(&path));
        assert_eq!(Settings::load(Some(&path)), saved);
        assert_ne!(Settings::load(None).ssid, first.ssid);
        std::fs::write(
            &path,
            r#"{"ssid":"","password":"short","shareInternet":true}"#,
        )
        .unwrap();
        let repaired = Settings::load(Some(&path));
        assert!(repaired.ssid.starts_with("KaraokeLink-") && repaired.password.len() == 10);
        assert!(repaired.share_internet && repaired.session.is_none());
        std::fs::write(&path, b"{ broken").unwrap();
        assert!(Settings::load(Some(&path)).ssid.starts_with("KaraokeLink-"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    fn nic(ip: [u8; 4], adapter: &str) -> Nic {
        Nic {
            ip: ip.into(),
            adapter: adapter.into(),
        }
    }
    #[test]
    fn the_hotspot_address_is_the_shared_subnet_or_the_new_private_address() {
        let lan = nic([192, 168, 1, 20], "{LAN}");
        let vpn = nic([100, 64, 0, 2], "{VPN}");
        let before = vec![lan.clone(), vpn.clone()];
        let ics = nic([192, 168, 137, 1], "{WFD}");
        assert_eq!(
            pick_address(&before, &[lan.clone(), ics.clone(), vpn.clone()]),
            Some(ics)
        );
        let direct = nic([192, 168, 173, 1], "{WFD2}");
        let public = nic([8, 8, 8, 8], "{X}");
        assert_eq!(
            pick_address(&before, &[lan.clone(), public, direct.clone()]),
            Some(direct)
        );
        assert_eq!(pick_address(&before, &before), None);
        assert!(same_adapter(
            "{0f1E2d3c-0000-0000-0000-000000000000}",
            "0F1E2D3C-0000-0000-0000-000000000000"
        ));
        assert!(!same_adapter("", "") && !same_adapter("{A}", "{B}"));
    }

    #[test]
    fn the_hotspot_address_is_listed_first() {
        let mut list = vec![
            "10.0.0.4".to_owned(),
            "192.168.1.20".into(),
            "192.168.137.1".into(),
        ];
        put_first(&mut list, Some("192.168.137.1"));
        assert_eq!(list, ["192.168.137.1", "10.0.0.4", "192.168.1.20"]);
        put_first(&mut list, Some("172.16.0.1"));
        put_first(&mut list, None);
        assert_eq!(list, ["192.168.137.1", "10.0.0.4", "192.168.1.20"]);
    }

    /// Scripted backend: records calls; `result` is the next start's answer.
    #[derive(Clone, Default)]
    struct Fake(Arc<Mutex<FakeState>>);
    #[derive(Default)]
    struct FakeState {
        calls: Vec<String>,
        result: Option<String>,
        running: bool,
        internet: Internet,
    }
    impl Backend for Fake {
        fn start(&mut self, mode: Mode, ssid: &str, password: &str) -> Result<(), String> {
            let mut state = self.0.lock().unwrap();
            state
                .calls
                .push(format!("start {mode:?} {ssid} {password}"));
            match state.result.take() {
                Some(error) => Err(error),
                None => {
                    state.running = true;
                    Ok(())
                }
            }
        }
        fn stop(&mut self) {
            let mut state = self.0.lock().unwrap();
            state.calls.push("stop".into());
            state.running = false;
        }
        fn poll(&mut self) -> Poll {
            let running = self.0.lock().unwrap().running;
            Poll {
                running,
                clients: Some(3),
                max_clients: Some(8),
            }
        }
        fn internet(&mut self) -> Internet {
            self.0.lock().unwrap().internet
        }
        fn public_network(&mut self, _: &str) -> Option<bool> {
            Some(true)
        }
        fn cleanup(&mut self) {
            self.0.lock().unwrap().calls.push("cleanup".into());
        }
    }
    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("kl-hotspot-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        dir.join("hotspot.json")
    }
    fn wait(handle: &Handle, done: impl Fn(&Status) -> bool) -> Status {
        let deadline = Instant::now() + Duration::from_secs(10);
        loop {
            let status = handle.status();
            if done(&status) || Instant::now() > deadline {
                return status;
            }
            thread::sleep(Duration::from_millis(20));
        }
    }

    #[test]
    fn start_stop_and_errors_follow_the_state_machine() {
        let path = temp("states");
        let fake = Fake::default();
        fake.0.lock().unwrap().internet = Internet::Wifi;
        let backend = fake.clone();
        let handle = spawn(Some(path.clone()), move || Box::new(backend));
        let initial = handle.status();
        assert_eq!(initial.state, "off");
        assert!(initial.ssid.starts_with("KaraokeLink-") && initial.wifi_qr.is_empty());
        assert_eq!(
            wait(&handle, |s| s.internet == Internet::Wifi).internet,
            Internet::Wifi
        );

        // Invalid values never reach the backend.
        assert_eq!(
            handle.start(false, "", "12345678"),
            Err("HOTSPOT_INVALID|ssid".into())
        );
        assert_eq!(
            handle.start(false, "Room", "short"),
            Err("HOTSPOT_INVALID|password".into())
        );

        assert_eq!(handle.start(false, "Room;1", "abcd2345"), Ok(()));
        let on = handle.status();
        assert_eq!(
            (on.state, on.mode, on.error.clone()),
            ("on", Some(Mode::Local), None)
        );
        assert_eq!(on.wifi_qr, r"WIFI:T:WPA;S:Room\;1;P:abcd2345;;");
        assert!(on.wifi_qr_svg.starts_with("<?xml") || on.wifi_qr_svg.contains("<svg"));
        assert_eq!((on.clients, on.max_clients), (Some(3), Some(8)));
        // Remembered without a session marker (a Wi-Fi Direct group ends with the process).
        let saved = Settings::load(Some(&path));
        assert_eq!(
            (
                saved.ssid.as_str(),
                saved.password.as_str(),
                saved.share_internet,
                saved.session
            ),
            ("Room;1", "abcd2345", false, None)
        );

        // Mobile hotspot: marked while it runs, cleared when stopped.
        assert_eq!(handle.start(true, "Room 2", "abcd2345"), Ok(()));
        assert_eq!(Settings::load(Some(&path)).session, Some(Mode::Internet));
        assert_eq!(handle.status().mode, Some(Mode::Internet));
        handle.stop();
        let off = handle.status();
        assert_eq!(
            (
                off.state,
                off.ssid.as_str(),
                off.share_internet,
                off.wifi_qr.as_str()
            ),
            ("off", "Room 2", true, "")
        );
        assert_eq!(Settings::load(Some(&path)).session, None);

        // A failed start reports its code and leaves no marker.
        fake.0.lock().unwrap().result = Some("NO_INTERNET_PROFILE|".into());
        assert_eq!(
            handle.start(true, "Room 2", "abcd2345"),
            Err("NO_INTERNET_PROFILE|".into())
        );
        let failed = handle.status();
        assert_eq!(
            (failed.state, failed.error.as_deref()),
            ("error", Some("NO_INTERNET_PROFILE|"))
        );
        assert_eq!(Settings::load(Some(&path)).session, None);

        // Windows turning the hotspot off is noticed on the next poll.
        assert_eq!(handle.start(false, "Room 2", "abcd2345"), Ok(()));
        fake.0.lock().unwrap().running = false;
        let stopped = wait(&handle, |s| s.state != "on");
        assert_eq!(
            (stopped.state, stopped.error.as_deref()),
            ("error", Some("HOTSPOT_STOPPED|"))
        );

        assert_eq!(handle.start(false, "Room 2", "abcd2345"), Ok(()));
        handle.shutdown();
        assert_eq!(handle.status().state, "off");
        assert_eq!(
            handle.start(false, "Room 2", "abcd2345"),
            Err("HOTSPOT_FAILED|stopped".into())
        );
        let calls = fake.0.lock().unwrap().calls.clone();
        assert_eq!(
            calls,
            [
                "start Local Room;1 abcd2345",
                "stop",
                "start Internet Room 2 abcd2345",
                "stop",
                "start Internet Room 2 abcd2345",
                "start Local Room 2 abcd2345",
                "stop",
                "start Local Room 2 abcd2345",
                "stop",
            ]
        );
        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }

    #[test]
    fn a_mobile_hotspot_left_by_a_crash_is_stopped_at_launch() {
        let path = temp("crash");
        Settings {
            ssid: "Room".into(),
            password: "abcd2345".into(),
            share_internet: true,
            session: Some(Mode::Internet),
        }
        .save(Some(&path));
        let fake = Fake::default();
        let backend = fake.clone();
        let handle = spawn(Some(path.clone()), move || Box::new(backend));
        assert_eq!(handle.status().ssid, "Room");
        let deadline = Instant::now() + Duration::from_secs(5);
        while Settings::load(Some(&path)).session.is_some() && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(20));
        }
        assert_eq!(fake.0.lock().unwrap().calls, ["cleanup"]);
        let saved = Settings::load(Some(&path));
        assert_eq!((saved.session, saved.share_internet), (None, true));
        handle.shutdown();
        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }
}
