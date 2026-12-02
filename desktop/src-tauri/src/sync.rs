//! Shared channel settings (docs/PROTOCOL.md "STATE / SET"): this PC is the authority and does
//! all the processing; a sender (Android phone or web mic) only asks for changes and shows what
//! this PC reports. Shared: mute, fader, bass, treble, reverb send and echo send (0.8).
//!
//! - PC -> Android sender `KL1 STATE <session> <version> <ack> muted=0|1 gain=1.00 bass=0.0
//!   treble=0.0 reverb=0.00 echo=0.00` on every change (at most every [`MIN_GAP`]) and every [`PERIOD`]
//!   as a snapshot. `<version>` counts the snapshots sent, `<ack>` is the last SET applied.
//! - Android sender -> PC `KL1 SET <session> <id> [key=value ...]`: the keys it changed that
//!   this PC has not confirmed yet; `<id>` counts its requests (0 = none: it only announces that
//!   it takes part). Repeated every 500 ms until a STATE has `ack >= id`.
//! - Web mic: the page puts `"set": {"id": n, ...}` in its pings and this PC answers with
//!   `"state": {"v", "ack", "muted", "gain", "bass", "treble", "reverb", "echo"}` in the pong when
//!   there is something new (a change, a SET to confirm, or the periodic snapshot).
//!
//! Senders that never send SET (older apps and pages, music senders) keep local-only controls.
use crate::protocol::MAX_MICS;
use std::time::{Duration, Instant};

/// At most 10 STATE per second while a slider on this PC moves.
pub const MIN_GAP: Duration = Duration::from_millis(100);
/// Snapshot for a sender that missed one.
pub const PERIOD: Duration = Duration::from_secs(3);
/// Highest counter on the wire (fits a Kotlin `Int` and a JS number).
pub const MAX_COUNTER: u32 = i32::MAX as u32;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SharedState {
    pub muted: bool,
    /// Fader 0..2.
    pub gain: f32,
    /// dB, -12..12.
    pub bass: f32,
    pub treble: f32,
    /// Reverb send 0..1.
    pub reverb: f32,
    /// Echo send 0..1 (0.8; older senders skip the key).
    pub echo: f32,
}
impl Default for SharedState {
    fn default() -> Self {
        Self {
            muted: false,
            gain: 1.0,
            bass: 0.0,
            treble: 0.0,
            reverb: 0.0,
            echo: 0.0,
        }
    }
}
fn round(value: f32, scale: f32) -> f32 {
    (value * scale).round() / scale
}
impl SharedState {
    /// Clamped, with the wire's decimals, so equal states compare equal.
    pub fn normalized(self) -> Self {
        Self {
            muted: self.muted,
            gain: round(self.gain.clamp(0.0, 2.0), 100.0),
            bass: round(self.bass.clamp(-12.0, 12.0), 10.0),
            treble: round(self.treble.clamp(-12.0, 12.0), 10.0),
            reverb: round(self.reverb.clamp(0.0, 1.0), 100.0),
            echo: round(self.echo.clamp(0.0, 1.0), 100.0),
        }
    }
}

/// Some of the shared keys (None = unchanged).
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Changes {
    pub muted: Option<bool>,
    pub gain: Option<f32>,
    pub bass: Option<f32>,
    pub treble: Option<f32>,
    pub reverb: Option<f32>,
    pub echo: Option<f32>,
}
impl Changes {
    /// A value for a known key, checked against its range; Err for a bad value.
    fn put(&mut self, key: &str, value: Value) -> Result<(), ()> {
        let number = |value: Value, min: f32, max: f32| match value {
            Value::Number(n) if n.is_finite() && (min..=max).contains(&n) => Ok(n),
            _ => Err(()),
        };
        match key {
            "muted" => {
                self.muted = Some(match value {
                    Value::Bool(b) => b,
                    _ => return Err(()),
                })
            }
            "gain" => self.gain = Some(number(value, 0.0, 2.0)?),
            "bass" => self.bass = Some(number(value, -12.0, 12.0)?),
            "treble" => self.treble = Some(number(value, -12.0, 12.0)?),
            "reverb" => self.reverb = Some(number(value, 0.0, 1.0)?),
            "echo" => self.echo = Some(number(value, 0.0, 1.0)?),
            _ => {} // later versions may add keys
        }
        Ok(())
    }
}
enum Value {
    Bool(bool),
    Number(f32),
}

pub fn state_message(session: u32, version: u32, ack: u32, state: SharedState) -> String {
    let s = state.normalized();
    format!(
        "KL1 STATE {session} {version} {ack} muted={} gain={:.2} bass={:.1} treble={:.1} reverb={:.2} echo={:.2}",
        u8::from(s.muted),
        s.gain,
        s.bass,
        s.treble,
        s.reverb,
        s.echo
    )
}
fn counter(text: &str) -> Option<u32> {
    if text.is_empty() || text.len() > 10 || !text.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    text.parse().ok().filter(|n| *n <= MAX_COUNTER)
}
/// `KL1 SET <session> <id> [key=value ...]`: (session, id, changes). Malformed values, repeated
/// keys or out-of-range numbers reject the whole message; unknown keys are skipped.
pub fn parse_set(parts: &[&str]) -> Option<(u32, u32, Changes)> {
    if parts.len() < 4 || parts.len() > 12 || parts[0] != "KL1" || parts[1] != "SET" {
        return None;
    }
    let session: u32 = parts[2].parse().ok().filter(|id| *id != 0)?;
    let id = counter(parts[3])?;
    let mut changes = Changes::default();
    let mut seen: Vec<&str> = Vec::new();
    for pair in &parts[4..] {
        let (key, text) = pair.split_once('=')?;
        if key.is_empty() || pair.len() > 24 || seen.contains(&key) {
            return None;
        }
        seen.push(key);
        let value = if key == "muted" {
            match text {
                "1" => Value::Bool(true),
                "0" => Value::Bool(false),
                _ => return None,
            }
        } else {
            if text.is_empty()
                || !text
                    .bytes()
                    .all(|b| b.is_ascii_digit() || b == b'.' || b == b'-')
            {
                if ["gain", "bass", "treble", "reverb", "echo"].contains(&key) {
                    return None;
                }
                continue;
            }
            Value::Number(text.parse().ok()?)
        };
        changes.put(key, value).ok()?;
    }
    Some((session, id, changes))
}
/// The page's `"set": {"id": n, "muted": bool, "gain": number, ...}` in a ping.
pub fn parse_page_set(value: &serde_json::Value) -> Option<(u32, Changes)> {
    let set = value.as_object()?;
    let id = set
        .get("id")?
        .as_u64()
        .filter(|id| *id <= u64::from(MAX_COUNTER))? as u32;
    let mut changes = Changes::default();
    for (key, value) in set {
        let value = match value {
            serde_json::Value::Bool(b) => Value::Bool(*b),
            serde_json::Value::Number(n) => Value::Number(n.as_f64()? as f32),
            _ if key == "id" => continue,
            _ => return None,
        };
        if key != "id" {
            changes.put(key, value).ok()?;
        }
    }
    Some((id, changes))
}
/// The pong's `"state"` object for a web mic page.
pub fn page_state(version: u32, ack: u32, state: SharedState) -> serde_json::Value {
    let s = state.normalized();
    serde_json::json!({
        "v": version, "ack": ack, "muted": s.muted,
        "gain": s.gain, "bass": s.bass, "treble": s.treble, "reverb": s.reverb, "echo": s.echo,
    })
}

/// The shared settings of one slot's session.
#[derive(Clone, Debug, Default)]
pub struct ChannelSync {
    pub session: u32,
    /// The sender takes part (it sent SET at least once).
    pub synced: bool,
    /// The mute came from the sender's own button ("Mic off").
    pub muted_by_sender: bool,
    version: u32,
    ack: u32,
    sent: Option<SharedState>,
    sent_at: Option<Instant>,
    /// A STATE is owed (a SET to confirm).
    due: bool,
}
impl ChannelSync {
    /// A sender's SET: the changes to apply, or None for a repeat of one already applied.
    pub fn receive(&mut self, id: u32, changes: Changes) -> Option<Changes> {
        self.synced = true;
        self.due = true;
        if id <= self.ack {
            return None;
        }
        self.ack = id;
        if let Some(muted) = changes.muted {
            self.muted_by_sender = muted;
        }
        Some(changes)
    }
    /// This PC's own mute button.
    pub fn host_muted(&mut self) {
        self.muted_by_sender = false;
    }
    /// The STATE to send now for the mixer's values: (version, ack, state).
    pub fn outgoing(
        &mut self,
        state: SharedState,
        now: Instant,
    ) -> Option<(u32, u32, SharedState)> {
        if !self.synced {
            return None;
        }
        let current = state.normalized();
        if !current.muted {
            self.muted_by_sender = false;
        }
        let changed = self.sent != Some(current);
        let since = self.sent_at.map(|at| now.saturating_duration_since(at));
        if changed && since.is_some_and(|since| since < MIN_GAP) {
            return None;
        }
        if !changed && !self.due && since.is_some_and(|since| since < PERIOD) {
            return None;
        }
        if changed {
            self.version = (self.version + 1).min(MAX_COUNTER);
        }
        self.sent = Some(current);
        self.sent_at = Some(now);
        self.due = false;
        Some((self.version, self.ack, current))
    }
}

/// Shared settings per mixer slot; the host worker and the dashboard commands share it.
#[derive(Debug, Default)]
pub struct SyncTable {
    pub slots: [ChannelSync; MAX_MICS],
}
impl SyncTable {
    /// Keeps a slot in step with its session: a new session starts not shared.
    pub fn sync(&mut self, slot: usize, session: u32) {
        if let Some(entry) = self.slots.get_mut(slot) {
            if entry.session != session {
                *entry = ChannelSync {
                    session,
                    ..ChannelSync::default()
                };
            }
        }
    }
    /// A SET for `session` in `slot`: the changes to apply.
    pub fn receive(
        &mut self,
        slot: usize,
        session: u32,
        id: u32,
        changes: Changes,
    ) -> Option<Changes> {
        self.slots
            .get_mut(slot)
            .filter(|s| s.session == session && session != 0)?
            .receive(id, changes)
    }
    /// The dashboard's mute button.
    pub fn host_muted(&mut self, slot: usize) {
        if let Some(entry) = self.slots.get_mut(slot) {
            entry.host_muted();
        }
    }
    pub fn get(&self, slot: usize, session: u32) -> Option<&ChannelSync> {
        self.slots.get(slot).filter(|s| s.session == session)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn parts(text: &str) -> Vec<&str> {
        text.split(' ').collect()
    }
    #[test]
    fn messages_round_trip_and_reject_malformed_ones() {
        let state = SharedState {
            muted: true,
            gain: 1.234,
            bass: -3.3,
            treble: 12.0,
            reverb: 0.2,
            echo: 0.456,
        };
        assert_eq!(
            state_message(42, 7, 3, state),
            "KL1 STATE 42 7 3 muted=1 gain=1.23 bass=-3.3 treble=12.0 reverb=0.20 echo=0.46"
        );
        assert_eq!(
            parse_set(&parts("KL1 SET 42 5 gain=0.80 reverb=1.00 echo=0.35")),
            Some((
                42,
                5,
                Changes {
                    gain: Some(0.8),
                    reverb: Some(1.0),
                    echo: Some(0.35),
                    ..Changes::default()
                }
            ))
        );
        assert_eq!(
            parse_set(&parts("KL1 SET 9 0")),
            Some((9, 0, Changes::default()))
        );
        assert_eq!(
            parse_set(&parts("KL1 SET 9 2 muted=0 bass=6.0 future=x")).map(|s| s.2),
            Some(Changes {
                muted: Some(false),
                bass: Some(6.0),
                ..Changes::default()
            })
        );
        for bad in [
            "KL1 SET 42",
            "KL1 SET 0 1",
            "KL1 SET 42 -1",
            "KL1 SET 42 x",
            "KL1 SET 42 1 gain=3",
            "KL1 SET 42 1 gain=NaN",
            "KL1 SET 42 1 gain=1e1",
            "KL1 SET 42 1 muted=2",
            "KL1 SET 42 1 gain=1 gain=1",
            "KL1 SET 42 1 gain",
            "KL1 SET 42 1 =1",
            "KL1 SET 42 1 reverb=-0.1",
            "KL1 SET 42 1 echo=1.5",
            "KL1 SET 42 1 echo=x",
            "KL1 SET 42 1 bass=13",
            "KL1 SET 42 99999999999",
            "KL1 SET 42 2147483648",
        ] {
            assert_eq!(parse_set(&parts(bad)), None, "{bad}");
        }
    }
    #[test]
    fn page_set_and_state_json() {
        let set =
            serde_json::json!({"id": 3, "muted": true, "gain": 1.5, "echo": 0.3, "future": true});
        assert_eq!(
            parse_page_set(&set),
            Some((
                3,
                Changes {
                    muted: Some(true),
                    gain: Some(1.5),
                    echo: Some(0.3),
                    ..Changes::default()
                }
            ))
        );
        for bad in [
            serde_json::json!({"muted": true}),
            serde_json::json!({"id": -1}),
            serde_json::json!({"id": 1.5}),
            serde_json::json!({"id": 1, "gain": 3}),
            serde_json::json!({"id": 1, "echo": -0.5}),
            serde_json::json!({"id": 1, "muted": 1}),
            serde_json::json!({"id": 1, "gain": "1"}),
            serde_json::json!({"id": 2147483648u64}),
            serde_json::json!(5),
        ] {
            assert_eq!(parse_page_set(&bad), None, "{bad}");
        }
        assert_eq!(
            page_state(2, 1, SharedState::default()),
            serde_json::json!({"v": 2, "ack": 1, "muted": false, "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "echo": 0.0})
        );
    }
    #[test]
    fn state_goes_out_on_change_at_most_ten_per_second_plus_a_slow_snapshot() {
        let start = Instant::now();
        let at = |ms: u64| start + Duration::from_millis(ms);
        let mut sync = ChannelSync::default();
        assert_eq!(sync.outgoing(SharedState::default(), at(0)), None); // not taking part
        assert_eq!(sync.receive(0, Changes::default()), None); // the announcement
        assert_eq!(
            sync.outgoing(SharedState::default(), at(10)),
            Some((1, 0, SharedState::default()))
        );
        assert_eq!(sync.outgoing(SharedState::default(), at(20)), None);
        let mut sent = 0;
        for ms in (30..=1000).step_by(10) {
            let state = SharedState {
                gain: 1.0 + ms as f32 / 2000.0,
                ..SharedState::default()
            };
            if sync.outgoing(state, at(ms)).is_some() {
                sent += 1;
            }
        }
        assert!((9..=10).contains(&sent), "{sent}");
        let last = SharedState {
            gain: 1.6,
            ..SharedState::default()
        };
        assert!(sync.outgoing(last, at(1200)).is_some());
        assert_eq!(sync.outgoing(last, at(4000)), None);
        assert!(sync.outgoing(last, at(4300)).is_some());
    }
    #[test]
    fn each_set_is_applied_once_and_repeats_are_confirmed() {
        let now = Instant::now();
        let mut table = SyncTable::default();
        table.sync(0, 7);
        let mute = Changes {
            muted: Some(true),
            ..Changes::default()
        };
        assert_eq!(table.receive(0, 7, 1, mute), Some(mute));
        assert!(table.slots[0].muted_by_sender);
        assert_eq!(table.receive(0, 7, 1, mute), None);
        assert_eq!(table.receive(0, 8, 2, mute), None); // another session
        let muted = SharedState {
            muted: true,
            ..SharedState::default()
        };
        assert_eq!(table.slots[0].outgoing(muted, now), Some((1, 1, muted)));
        // The repeat is confirmed again even though nothing changed.
        table.receive(0, 7, 1, mute);
        assert_eq!(table.slots[0].outgoing(muted, now), Some((1, 1, muted)));
        table.host_muted(0);
        assert!(!table.slots[0].muted_by_sender);
        // A new session in the slot starts over.
        table.sync(0, 9);
        assert!(!table.slots[0].synced);
        assert_eq!(table.get(0, 9).map(|s| s.synced), Some(false));
    }
}
