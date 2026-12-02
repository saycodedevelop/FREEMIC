//! Channel names and per-device memory (docs/MIXER.md "Channel names and device memory").
//!
//! Senders announce a stable random device id and a display name after they are accepted:
//! Android with `KL1 HELLO <session> <deviceId> <base64url(name)>` on the control port, the web
//! microphone with `{"type":"hello","deviceId":..,"name":..}` on its data channel. The host
//! never stores or shows the raw id: it keeps a short SHA-256 key ([`device_key`]). Per key it
//! remembers the main device's custom name, fader, EQ, reverb and echo sends, vocal removal, key change and
//! buffer mode (not the mute) and re-applies them when that device connects again (the key change
//! only to a music channel; the buffer mode separately for the device as a microphone and as a
//! music sender). At most [`MAX_DEVICES`] devices,
//! most recently used first, in `devices.json` in the app data directory.
use crate::link::LinkReport;
use crate::mixer::{AutoLevel, BufferMode, ChannelDsp, DuckRole, Mixer, MAX_EQ_DB, MAX_PITCH};
use crate::protocol::MAX_MICS;
use base64::Engine as _;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::PathBuf;

/// Longest display name in characters (Unicode scalar values); longer names are cut.
pub const MAX_NAME_CHARS: usize = 32;
/// Longest base64url name field accepted in HELLO (128 bytes of UTF-8).
pub const MAX_NAME_FIELD: usize = 172;
/// Remembered devices kept (least recently used dropped first).
pub const MAX_DEVICES: usize = 64;
/// Hex characters of the SHA-256 device key shown to the dashboard.
pub const KEY_CHARS: usize = 12;

/// Identity a sender announced, already validated.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Hello {
    /// Short key derived from the sender's device id ([`device_key`]).
    pub device: String,
    /// Cleaned display name, `None` when empty.
    pub name: Option<String>,
}
/// A sender's raw device id: 8..64 characters of `A-Z a-z 0-9 - _`.
pub fn valid_device_id(id: &str) -> bool {
    (8..=64).contains(&id.len())
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}
/// First [`KEY_CHARS`] hex characters of SHA-256(device id): stable, but not the id itself.
pub fn device_key(id: &str) -> String {
    let digest = Sha256::digest(id.as_bytes());
    digest
        .iter()
        .take(KEY_CHARS / 2)
        .map(|b| format!("{b:02x}"))
        .collect()
}
fn invisible(c: char) -> bool {
    c.is_control()
        || matches!(c, '\u{200b}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2060}'..='\u{2069}' | '\u{feff}')
}
/// Display name rules shared by every platform: control and bidi/zero-width formatting
/// characters removed, whitespace runs collapsed to one space, trimmed, cut to
/// [`MAX_NAME_CHARS`]. `None` when nothing is left.
pub fn clean_name(raw: &str) -> Option<String> {
    let mut out = String::new();
    let mut space = false;
    for c in raw.chars().filter(|c| !invisible(*c) || c.is_whitespace()) {
        if c.is_whitespace() {
            space = !out.is_empty();
            continue;
        }
        if space {
            out.push(' ');
            space = false;
        }
        out.push(c);
    }
    let cut: String = out.chars().take(MAX_NAME_CHARS).collect();
    let cut = cut.trim_end().to_owned();
    (!cut.is_empty()).then_some(cut)
}
/// Decodes the HELLO name field (base64url, padding optional, UTF-8). `None` when malformed or
/// longer than [`MAX_NAME_FIELD`]; `Some(None)` for a name that cleans to nothing.
pub fn decode_name(field: &str) -> Option<Option<String>> {
    if field.is_empty() || field.len() > MAX_NAME_FIELD {
        return None;
    }
    let engine = base64::engine::GeneralPurpose::new(
        &base64::alphabet::URL_SAFE,
        base64::engine::GeneralPurposeConfig::new()
            .with_decode_padding_mode(base64::engine::DecodePaddingMode::Indifferent),
    );
    let bytes = engine.decode(field).ok()?;
    Some(clean_name(&String::from_utf8(bytes).ok()?))
}
/// Hello from a raw device id and an optional name (the web microphone's JSON).
pub fn hello(device_id: &str, name: Option<&str>) -> Option<Hello> {
    valid_device_id(device_id).then(|| Hello {
        device: device_key(device_id),
        name: name.and_then(clean_name),
    })
}
/// `KL1 HELLO <session> <deviceId> <base64url(name)>` split on spaces: the session id and the
/// hello, or `None` for anything malformed (the whole message is then ignored).
pub fn parse_hello(parts: &[&str]) -> Option<(u32, Hello)> {
    if parts.len() != 5 || parts[0] != "KL1" || parts[1] != "HELLO" {
        return None;
    }
    let session: u32 = parts[2].parse().ok().filter(|id| *id != 0)?;
    if !valid_device_id(parts[3]) {
        return None;
    }
    let name = decode_name(parts[4])?;
    Some((
        session,
        Hello {
            device: device_key(parts[3]),
            name,
        },
    ))
}

/// What the main device remembers for one sender.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceSettings {
    /// Custom name given on the main device (`None`: show the name the sender sends).
    #[serde(default)]
    pub name: Option<String>,
    pub gain: f32,
    pub bass: f32,
    pub treble: f32,
    pub reverb: f32,
    /// Karaoke echo send (0.8; 0..1; absent or damaged = 0).
    #[serde(default, deserialize_with = "lenient_send")]
    pub echo: f32,
    pub vocal_removal: bool,
    /// Key change in semitones (-6..6) for when this device sends music (0.7; absent = 0).
    #[serde(default)]
    pub pitch: i32,
    /// Playout buffer mode when this device connects as a microphone (0.7; absent or unknown = auto).
    #[serde(default, deserialize_with = "lenient_buffer_mode")]
    pub buffer_mode_mic: BufferMode,
    /// Playout buffer mode when it connects as a music sender (0.7; absent or unknown = auto).
    #[serde(default, deserialize_with = "lenient_buffer_mode")]
    pub buffer_mode_music: BufferMode,
    /// Pop & wind filter when this device connects as a microphone (absent or damaged = on;
    /// music channels never use it).
    #[serde(default = "on", deserialize_with = "lenient_flag_on")]
    pub pop_filter: bool,
    /// Feedback suppression when this device connects as a microphone (0.8; absent or damaged =
    /// on; music channels never use it).
    #[serde(default = "on", deserialize_with = "lenient_flag_on")]
    pub feedback: bool,
    /// Auto level when this device connects as a microphone (0.8; absent or unknown = light;
    /// music channels never use it).
    #[serde(default, deserialize_with = "lenient_auto_level")]
    pub auto_level: AutoLevel,
    /// Banned on this main device (0.8, docs/MIXER.md "Disconnect and ban"): it may connect, but
    /// its audio is never played and its requests are ignored. Absent or damaged = not banned.
    #[serde(default, deserialize_with = "lenient_flag_off")]
    pub banned: bool,
    /// "Lower under voices" when this device sends music (0.8; absent or damaged = off;
    /// microphones never use it).
    #[serde(default, deserialize_with = "lenient_flag_off")]
    pub duck: bool,
    /// The MC's microphone (talk-over, 0.8.8) when this device connects as a microphone: every
    /// music channel goes down while it talks (absent or damaged = off; music never uses it).
    #[serde(default, deserialize_with = "lenient_flag_off")]
    pub talkover: bool,
}
fn on() -> bool {
    true
}
/// A missing or non-boolean flag that defaults to on reads as on.
fn lenient_flag_on<'de, D: serde::Deserializer<'de>>(d: D) -> Result<bool, D::Error> {
    Ok(serde_json::Value::deserialize(d)?.as_bool().unwrap_or(true))
}
/// A missing or non-boolean flag that defaults to off reads as off.
fn lenient_flag_off<'de, D: serde::Deserializer<'de>>(d: D) -> Result<bool, D::Error> {
    Ok(serde_json::Value::deserialize(d)?
        .as_bool()
        .unwrap_or(false))
}
/// A missing or damaged send level reads as 0 (dry); others are clamped to 0..1.
fn lenient_send<'de, D: serde::Deserializer<'de>>(d: D) -> Result<f32, D::Error> {
    let value = serde_json::Value::deserialize(d)?;
    Ok(value
        .as_f64()
        .filter(|v| v.is_finite())
        .map_or(0.0, |v| v.clamp(0.0, 1.0) as f32))
}
/// An unknown or damaged auto level reads as light (the default for microphones).
fn lenient_auto_level<'de, D: serde::Deserializer<'de>>(d: D) -> Result<AutoLevel, D::Error> {
    let value = serde_json::Value::deserialize(d)?;
    Ok(value
        .as_str()
        .and_then(AutoLevel::parse)
        .unwrap_or_default())
}
/// An unknown or damaged buffer mode reads as auto instead of dropping the whole device.
fn lenient_buffer_mode<'de, D: serde::Deserializer<'de>>(d: D) -> Result<BufferMode, D::Error> {
    let value = serde_json::Value::deserialize(d)?;
    Ok(value
        .as_str()
        .and_then(BufferMode::parse)
        .unwrap_or_default())
}
impl Default for DeviceSettings {
    fn default() -> Self {
        Self {
            name: None,
            gain: 1.0,
            bass: 0.0,
            treble: 0.0,
            reverb: 0.0,
            echo: 0.0,
            vocal_removal: false,
            pitch: 0,
            buffer_mode_mic: BufferMode::Auto,
            buffer_mode_music: BufferMode::Auto,
            pop_filter: true,
            feedback: true,
            auto_level: AutoLevel::Light,
            banned: false,
            duck: false,
            talkover: false,
        }
    }
}
impl DeviceSettings {
    /// Clamped copy, or `None` when a value is not finite (a damaged file).
    fn sanitized(self) -> Option<Self> {
        let finite = [self.gain, self.bass, self.treble, self.reverb]
            .iter()
            .all(|v| v.is_finite());
        finite.then(|| Self {
            name: self.name.as_deref().and_then(clean_name),
            gain: self.gain.clamp(0.0, 2.0),
            bass: self.bass.clamp(-MAX_EQ_DB, MAX_EQ_DB),
            treble: self.treble.clamp(-MAX_EQ_DB, MAX_EQ_DB),
            reverb: self.reverb.clamp(0.0, 1.0),
            echo: if self.echo.is_finite() {
                self.echo.clamp(0.0, 1.0)
            } else {
                0.0
            },
            vocal_removal: self.vocal_removal,
            pitch: self.pitch.clamp(-MAX_PITCH, MAX_PITCH),
            buffer_mode_mic: self.buffer_mode_mic,
            buffer_mode_music: self.buffer_mode_music,
            pop_filter: self.pop_filter,
            feedback: self.feedback,
            auto_level: self.auto_level,
            banned: self.banned,
            duck: self.duck,
            talkover: self.talkover,
        })
    }
    /// The remembered buffer mode for the device as a music sender or as a microphone.
    pub fn buffer_mode(&self, music: bool) -> BufferMode {
        if music {
            self.buffer_mode_music
        } else {
            self.buffer_mode_mic
        }
    }
    pub fn dsp(&self) -> ChannelDsp {
        ChannelDsp {
            bass: self.bass,
            treble: self.treble,
            reverb: self.reverb,
            echo: self.echo,
            vocal_removal: self.vocal_removal,
            pitch: self.pitch,
        }
    }
}
/// One entry of `remembered_devices` and of `devices.json`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RememberedDevice {
    pub device_id: String,
    #[serde(flatten)]
    pub settings: DeviceSettings,
}
#[derive(Serialize, Deserialize)]
struct StoredFile<T> {
    version: u32,
    devices: Vec<T>,
}
/// Remembered devices, most recently used first. Changes are kept in memory and written by
/// [`DeviceMemory::flush`] (the host worker calls it about once a second and when it stops).
#[derive(Default)]
pub struct DeviceMemory {
    path: Option<PathBuf>,
    entries: Vec<RememberedDevice>,
    dirty: bool,
}
impl DeviceMemory {
    /// Loads `path` (a missing or damaged file starts empty; invalid entries are dropped).
    pub fn load(path: PathBuf) -> Self {
        let entries = std::fs::read(&path)
            .ok()
            .and_then(|bytes| serde_json::from_slice::<StoredFile<serde_json::Value>>(&bytes).ok())
            .filter(|file| file.version == 1)
            .map(|file| file.devices)
            .unwrap_or_default()
            .into_iter()
            .filter_map(|value| serde_json::from_value::<RememberedDevice>(value).ok());
        let mut memory = Self {
            path: Some(path),
            ..Self::default()
        };
        for entry in entries {
            let valid_key = entry.device_id.len() == KEY_CHARS
                && entry.device_id.bytes().all(|b| b.is_ascii_hexdigit());
            if let Some(settings) = entry.settings.sanitized().filter(|_| valid_key) {
                if memory.get(&entry.device_id).is_none() && memory.entries.len() < MAX_DEVICES {
                    memory.entries.push(RememberedDevice {
                        device_id: entry.device_id,
                        settings,
                    });
                }
            }
        }
        memory
    }
    pub fn get(&self, device: &str) -> Option<&DeviceSettings> {
        self.entries
            .iter()
            .find(|e| e.device_id == device)
            .map(|e| &e.settings)
    }
    /// Marks a device as just used (it moves to the front of the LRU order).
    pub fn touch(&mut self, device: &str) {
        if let Some(index) = self.entries.iter().position(|e| e.device_id == device) {
            if index != 0 {
                let entry = self.entries.remove(index);
                self.entries.insert(0, entry);
                self.dirty = true;
            }
        }
    }
    pub fn remember(&mut self, device: &str, settings: DeviceSettings) {
        let Some(settings) = settings.sanitized() else {
            return;
        };
        if self
            .entries
            .first()
            .is_some_and(|e| e.device_id == device && e.settings == settings)
        {
            return;
        }
        self.entries.retain(|e| e.device_id != device);
        self.entries.insert(
            0,
            RememberedDevice {
                device_id: device.to_owned(),
                settings,
            },
        );
        self.drop_overflow();
        self.dirty = true;
    }
    /// Keeps at most [`MAX_DEVICES`]: the least recently used device that is not banned goes
    /// first (a ban must not be lost to the limit).
    fn drop_overflow(&mut self) {
        while self.entries.len() > MAX_DEVICES {
            let index = self
                .entries
                .iter()
                .rposition(|e| !e.settings.banned)
                .unwrap_or(self.entries.len() - 1);
            self.entries.remove(index);
        }
    }
    pub fn is_banned(&self, device: &str) -> bool {
        self.get(device).is_some_and(|s| s.banned)
    }
    /// Bans or unbans a device (12-hex key). Banning a device that is not remembered yet adds it
    /// with default settings. Returns true when something changed.
    pub fn set_banned(&mut self, device: &str, banned: bool) -> bool {
        if let Some(entry) = self.entries.iter_mut().find(|e| e.device_id == device) {
            if entry.settings.banned == banned {
                return false;
            }
            entry.settings.banned = banned;
            self.dirty = true;
            return true;
        }
        if !banned {
            return false;
        }
        self.entries.insert(
            0,
            RememberedDevice {
                device_id: device.to_owned(),
                settings: DeviceSettings {
                    banned: true,
                    ..DeviceSettings::default()
                },
            },
        );
        self.drop_overflow();
        self.dirty = true;
        true
    }
    pub fn forget(&mut self, device: &str) -> bool {
        let before = self.entries.len();
        self.entries.retain(|e| e.device_id != device);
        self.dirty |= self.entries.len() != before;
        self.entries.len() != before
    }
    pub fn list(&self) -> Vec<RememberedDevice> {
        self.entries.clone()
    }
    /// Writes pending changes (to a temporary file, then renamed over the old one).
    pub fn flush(&mut self) -> Result<(), String> {
        let Some(path) = self.path.as_ref().filter(|_| self.dirty) else {
            return Ok(());
        };
        let file = StoredFile::<RememberedDevice> {
            version: 1,
            devices: self.entries.clone(),
        };
        let bytes = serde_json::to_vec_pretty(&file).map_err(|e| e.to_string())?;
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let temporary = path.with_extension("json.tmp");
        std::fs::write(&temporary, bytes).map_err(|e| e.to_string())?;
        std::fs::rename(&temporary, path).map_err(|e| e.to_string())?;
        self.dirty = false;
        Ok(())
    }
}

/// Name and identity of the session in one mixer slot (host worker and dashboard commands).
#[derive(Clone, Debug, Default, PartialEq)]
pub struct ChannelMeta {
    pub session: u32,
    /// A music channel (Android music sender); microphones never get a key change.
    pub music: bool,
    pub device: Option<String>,
    pub sent_name: Option<String>,
    pub custom_name: Option<String>,
    /// Requested buffer mode (`Auto` for a new session, like the mixer).
    pub buffer_mode: BufferMode,
    /// Signal light (0.8.4) and its cause (0.8.5): the session's last 10 s (host worker, every 200 ms).
    pub link: LinkReport,
}
impl ChannelMeta {
    /// Custom name, else the sender's name, else empty (the dashboard shows its own label).
    pub fn name(&self) -> String {
        self.custom_name
            .clone()
            .or_else(|| self.sent_name.clone())
            .unwrap_or_default()
    }
}
#[derive(Default)]
pub struct ChannelTable {
    pub slots: [ChannelMeta; MAX_MICS],
}
impl ChannelTable {
    /// Host worker, every loop: a new session in a slot starts unnamed and unidentified (the
    /// mixer resets its controls at the same time). `music` for a music sender's session.
    /// Returns true for a new session (the caller then applies its defaults, see
    /// [`ChannelTable::start_session`]).
    pub fn sync(&mut self, slot: usize, session: u32, music: bool) -> bool {
        match self.slots.get_mut(slot) {
            Some(meta) if meta.session != session => {
                *meta = ChannelMeta {
                    session,
                    music: music && session != 0,
                    ..ChannelMeta::default()
                };
                true
            }
            _ => false,
        }
    }
    /// A new session (after [`ChannelTable::sync`] returned true): its `Auto` buffer mode, and for
    /// a microphone the pop & wind filter and feedback suppression on and auto level light (the
    /// mixer starts every session with all three off).
    pub fn start_session(&self, slot: usize, mixer: &Mixer) {
        self.apply_buffer_mode(slot, mixer);
        let microphone = self
            .slots
            .get(slot)
            .is_some_and(|m| m.session != 0 && !m.music);
        mixer.set_channel_pop_filter(slot, microphone);
        mixer.set_channel_feedback(slot, microphone);
        mixer.set_channel_auto_level(
            slot,
            if microphone {
                AutoLevel::Light
            } else {
                AutoLevel::Off
            },
        );
        // Microphones are the voices that lower the music; music starts without ducking (lowered
        // only by the MC's talk-over). The MC's microphone is set from the device's memory.
        mixer.set_channel_duck(
            slot,
            if microphone {
                DuckRole::Voice
            } else {
                DuckRole::Music
            },
        );
    }
    /// True when the slot holds a live microphone session (the pop & wind filter, feedback
    /// suppression and auto level apply).
    pub fn is_mic(&self, slot: usize) -> bool {
        self.slots
            .get(slot)
            .is_some_and(|m| !m.music && m.session != 0)
    }
    /// Sends the slot's buffer mode to the mixer (`Auto` resolves by kind: music is stable).
    pub fn apply_buffer_mode(&self, slot: usize, mixer: &Mixer) {
        if let Some(meta) = self.slots.get(slot) {
            mixer.set_channel_buffer(slot, meta.buffer_mode, meta.music);
        }
    }
    /// Buffer mode of a slot (microphone or music); applied live.
    pub fn set_buffer_mode(&mut self, slot: usize, mode: BufferMode, mixer: &Mixer) {
        if let Some(meta) = self.slots.get_mut(slot) {
            meta.buffer_mode = mode;
        }
        self.apply_buffer_mode(slot, mixer);
    }
    pub fn buffer_mode(&self, slot: usize) -> BufferMode {
        self.slots
            .get(slot)
            .map_or(BufferMode::Auto, |m| m.buffer_mode)
    }
    /// True when the slot holds a live music session (the key change applies).
    pub fn is_music(&self, slot: usize) -> bool {
        self.slots
            .get(slot)
            .is_some_and(|m| m.music && m.session != 0)
    }
    /// A hello for the session in `slot`. The first one identifies the channel and re-applies
    /// the device's remembered settings; repeats only refresh the sent name. Returns true when
    /// remembered settings were applied.
    pub fn identify(
        &mut self,
        slot: usize,
        session: u32,
        hello: Hello,
        memory: &mut DeviceMemory,
        mixer: &Mixer,
    ) -> bool {
        let Some(meta) = self
            .slots
            .get_mut(slot)
            .filter(|m| m.session == session && session != 0)
        else {
            return false;
        };
        match meta.device.as_deref() {
            Some(device) if device != hello.device => return false,
            Some(_) => {
                meta.sent_name = hello.name;
                return false;
            }
            None => {}
        }
        meta.sent_name = hello.name;
        meta.device = Some(hello.device.clone());
        let Some(settings) = memory.get(&hello.device).cloned() else {
            return false;
        };
        memory.touch(&hello.device);
        meta.custom_name = settings.name.clone();
        mixer.set_channel_gain(slot, settings.gain);
        let mut dsp = settings.dsp();
        if meta.music {
            dsp.echo = 0.0; // echo is for voices: kept for when the device is a microphone again
        } else {
            dsp.pitch = 0; // the same phone as a microphone: never transposed
        }
        mixer.set_channel_dsp(slot, dsp);
        if !meta.music {
            mixer.set_channel_pop_filter(slot, settings.pop_filter);
            mixer.set_channel_feedback(slot, settings.feedback);
            mixer.set_channel_auto_level(slot, settings.auto_level);
            if settings.talkover {
                mixer.set_channel_duck(slot, DuckRole::Talkover);
            }
        } else if settings.duck {
            mixer.set_channel_duck(slot, DuckRole::Lowered);
        }
        // Remembered per kind: a phone set to Stable for music stays a low-latency microphone.
        meta.buffer_mode = settings.buffer_mode(meta.music);
        self.apply_buffer_mode(slot, mixer);
        true
    }
    /// Current settings of a slot as they would be remembered. Values that belong to the other
    /// kind (the key change and buffer mode as a music sender while this is a microphone, the
    /// microphone buffer mode, pop filter, feedback suppression and auto level while this is
    /// music) are kept from `remembered`.
    pub fn settings(
        &self,
        slot: usize,
        mixer: &Mixer,
        remembered: &DeviceSettings,
    ) -> DeviceSettings {
        let dsp = mixer.channel_dsp(slot);
        let music = self.is_music(slot);
        let current = self.buffer_mode(slot);
        DeviceSettings {
            name: self.slots.get(slot).and_then(|m| m.custom_name.clone()),
            gain: mixer.channel_gain(slot),
            bass: dsp.bass,
            treble: dsp.treble,
            reverb: dsp.reverb,
            echo: if music { remembered.echo } else { dsp.echo },
            vocal_removal: dsp.vocal_removal,
            pitch: if music { dsp.pitch } else { remembered.pitch },
            buffer_mode_mic: if music {
                remembered.buffer_mode_mic
            } else {
                current
            },
            buffer_mode_music: if music {
                current
            } else {
                remembered.buffer_mode_music
            },
            pop_filter: if music {
                remembered.pop_filter
            } else {
                mixer.channel_pop_filter(slot)
            },
            feedback: if music {
                remembered.feedback
            } else {
                mixer.channel_feedback(slot)
            },
            auto_level: if music {
                remembered.auto_level
            } else {
                mixer.channel_auto_level(slot)
            },
            banned: remembered.banned,
            duck: if music {
                mixer.channel_duck(slot) == DuckRole::Lowered
            } else {
                remembered.duck
            },
            talkover: if music {
                remembered.talkover
            } else {
                mixer.channel_duck(slot) == DuckRole::Talkover
            },
        }
    }
    /// After a dashboard change: remembers the slot's settings for its device (if identified).
    pub fn remember(&self, slot: usize, mixer: &Mixer, memory: &mut DeviceMemory) {
        if let Some(device) = self.slots.get(slot).and_then(|m| m.device.as_deref()) {
            let remembered = memory.get(device).cloned().unwrap_or_default();
            memory.remember(device, self.settings(slot, mixer, &remembered));
        }
    }
    /// Custom name (`None` or blank: back to the sender's name).
    pub fn set_custom_name(&mut self, slot: usize, name: Option<&str>) {
        if let Some(meta) = self.slots.get_mut(slot) {
            meta.custom_name = name.and_then(clean_name);
        }
    }
    /// Back to defaults (fader 1, flat, dry, vocals kept, original key, auto buffer, pop filter and
    /// feedback suppression on and auto level light for a microphone, sender's name; the mute is left as it is) and forgets the device (with
    /// both remembered buffer modes).
    pub fn reset(&mut self, slot: usize, mixer: &Mixer, memory: &mut DeviceMemory) {
        let Some(meta) = self.slots.get_mut(slot) else {
            return;
        };
        meta.custom_name = None;
        meta.buffer_mode = BufferMode::Auto;
        mixer.set_channel_gain(slot, 1.0);
        mixer.set_channel_dsp(slot, ChannelDsp::default());
        if let Some(device) = meta.device.as_deref() {
            // Settings are forgotten, a ban is not.
            let banned = memory.is_banned(device);
            memory.forget(device);
            if banned {
                memory.set_banned(device, true);
            }
        }
        self.start_session(slot, mixer);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const ID: &str = "0123456789abcdef0123456789abcdef";
    fn b64(text: &str) -> String {
        base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(text.as_bytes())
    }
    fn temp_path(name: &str) -> PathBuf {
        let mut bytes = [0u8; 8];
        getrandom::getrandom(&mut bytes).unwrap();
        std::env::temp_dir()
            .join(format!("karaokelink-test-{}", u64::from_ne_bytes(bytes)))
            .join(name)
    }
    #[test]
    fn hello_is_parsed_and_limited() {
        let key = device_key(ID);
        assert_eq!(key.len(), KEY_CHARS);
        // Same vector as the Android HelloTest: both platforms derive the same key.
        assert_eq!(key, "3eb1bd439947");
        assert!(!key.contains(&ID[..8]));
        assert_eq!(key, device_key(ID));
        assert_ne!(key, device_key("0123456789abcdef0123456789abcdee"));
        let message = format!("KL1 HELLO 77 {ID} {}", b64("น้อง Mic 🎤"));
        let parts: Vec<_> = message.split(' ').collect();
        assert_eq!(
            parse_hello(&parts),
            Some((
                77,
                Hello {
                    device: key.clone(),
                    name: Some("น้อง Mic 🎤".into())
                }
            ))
        );
        // Padding is optional; control/bidi characters are removed, whitespace collapsed.
        let padded = base64::engine::general_purpose::URL_SAFE.encode("a\u{202e}b\n\t c\u{0}");
        assert_eq!(
            parse_hello(&["KL1", "HELLO", "5", ID, &padded])
                .unwrap()
                .1
                .name,
            Some("ab c".into())
        );
        // Names are cut to 32 characters (Thai/emoji count as characters, not bytes).
        let long = "ก".repeat(40);
        let parsed = parse_hello(&["KL1", "HELLO", "5", ID, &b64(&long)])
            .unwrap()
            .1;
        assert_eq!(parsed.name.unwrap().chars().count(), MAX_NAME_CHARS);
        // Only whitespace/control: no name, but still identified.
        assert_eq!(
            parse_hello(&["KL1", "HELLO", "5", ID, &b64(" \u{7}\u{200b} ")])
                .unwrap()
                .1
                .name,
            None
        );
        let too_long = b64(&"x".repeat(130));
        assert!(too_long.len() > MAX_NAME_FIELD);
        for bad in [
            vec!["KL1", "HELLO", "5", ID],
            vec!["KL1", "HELLO", "5", ID, "bmFtZQ", "extra"],
            vec!["KL1", "HELLO", "0", ID, "bmFtZQ"],
            vec!["KL1", "HELLO", "x", ID, "bmFtZQ"],
            vec!["KL1", "HELLO", "5", "short", "bmFtZQ"],
            vec!["KL1", "HELLO", "5", "0123456789abcdef!", "bmFtZQ"],
            vec!["KL1", "HELLO", "5", &"a".repeat(65), "bmFtZQ"],
            vec!["KL1", "HELLO", "5", ID, "not base64!"],
            vec!["KL1", "HELLO", "5", ID, "bmFtZQ+/"],
            vec!["KL1", "HELLO", "5", ID, ""],
            vec!["KL1", "HELLO", "5", ID, &too_long],
            vec!["KL1", "HELLO", "5", ID, "_w"], // 0xff: not UTF-8
            vec!["KL2", "HELLO", "5", ID, "bmFtZQ"],
        ] {
            assert_eq!(parse_hello(&bad), None, "{bad:?}");
        }
        assert_eq!(clean_name("  Karaoke   PC  "), Some("Karaoke PC".into()));
        assert_eq!(hello("short", Some("x")), None);
        assert_eq!(hello(ID, Some("  ")).unwrap().name, None);
    }
    #[test]
    fn memory_persists_bounded_and_in_lru_order() {
        let path = temp_path("devices.json");
        let mut memory = DeviceMemory::load(path.clone());
        assert!(memory.list().is_empty());
        let settings = |gain: f32| DeviceSettings {
            name: Some("Nok".into()),
            gain,
            bass: 3.0,
            treble: -2.0,
            reverb: 0.25,
            echo: 0.4,
            vocal_removal: true,
            pitch: -3,
            buffer_mode_mic: BufferMode::Low,
            buffer_mode_music: BufferMode::Stable,
            pop_filter: false,
            feedback: false,
            auto_level: AutoLevel::Medium,
            banned: false,
            duck: true,
            talkover: true,
        };
        for n in 0..70 {
            memory.remember(
                &device_key(&format!("device-{n:04}")),
                settings(n as f32 / 100.0),
            );
        }
        assert_eq!(memory.list().len(), MAX_DEVICES);
        // Least recently used (the first six) dropped.
        assert!(memory.get(&device_key("device-0005")).is_none());
        assert!(memory.get(&device_key("device-0006")).is_some());
        memory.touch(&device_key("device-0006"));
        memory.flush().unwrap();
        let loaded = DeviceMemory::load(path.clone());
        assert_eq!(loaded.list(), memory.list());
        assert_eq!(loaded.list()[0].device_id, device_key("device-0006"));
        assert_eq!(
            loaded.get(&device_key("device-0069")),
            Some(&settings(0.69))
        );
        // Forget and clamp/drop damaged entries on load.
        memory.forget(&device_key("device-0069"));
        memory.flush().unwrap();
        assert!(DeviceMemory::load(path.clone())
            .get(&device_key("device-0069"))
            .is_none());
        let json = serde_json::json!({"version": 1, "devices": [
            {"deviceId": "abcdefabcdef", "name": "A\u{0}B", "gain": 9.0, "bass": -40.0, "treble": 0.0, "reverb": 2.0, "echo": 7.5, "vocalRemoval": false, "pitch": 9},
            {"deviceId": "not-a-key", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false},
            {"deviceId": "abcdefabcde0", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0},
            {"deviceId": "abcdefabcde9", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "echo": "loud", "vocalRemoval": false},
        ]});
        std::fs::write(&path, json.to_string()).unwrap();
        let loaded = DeviceMemory::load(path.clone());
        assert_eq!(loaded.list().len(), 2);
        assert_eq!(loaded.get("abcdefabcde9").map(|d| d.echo), Some(0.0));
        assert_eq!(
            loaded.get("abcdefabcdef"),
            Some(&DeviceSettings {
                name: Some("AB".into()),
                gain: 2.0,
                bass: -12.0,
                treble: 0.0,
                reverb: 1.0,
                // Clamped like the reverb send.
                echo: 1.0,
                vocal_removal: false,
                pitch: 6,
                buffer_mode_mic: BufferMode::Auto,
                buffer_mode_music: BufferMode::Auto,
                pop_filter: true,
                feedback: true,
                auto_level: AutoLevel::Light,
                banned: false,
                duck: false,
                talkover: false,
            })
        );
        // A 0.6 file (no pitch) loads with the original key.
        let json = serde_json::json!({"version": 1, "devices": [
            {"deviceId": "abcdefabcdef", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": true},
        ]});
        std::fs::write(&path, json.to_string()).unwrap();
        assert_eq!(
            DeviceMemory::load(path.clone())
                .get("abcdefabcdef")
                .map(|s| (s.pitch, s.buffer_mode_mic, s.buffer_mode_music)),
            Some((0, BufferMode::Auto, BufferMode::Auto))
        );
        // Buffer mode: stored as a word; an unknown or damaged value reads as auto.
        let json = serde_json::json!({"version": 1, "devices": [
            {"deviceId": "abcdefabcdef", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false, "bufferModeMic": "low", "bufferModeMusic": "stable"},
            {"deviceId": "abcdefabcde1", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false, "bufferModeMic": "turbo"},
            {"deviceId": "abcdefabcde2", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false, "bufferModeMusic": 2},
        ]});
        std::fs::write(&path, json.to_string()).unwrap();
        let loaded = DeviceMemory::load(path.clone());
        let modes: Vec<_> = loaded
            .list()
            .iter()
            .map(|d| (d.settings.buffer_mode_mic, d.settings.buffer_mode_music))
            .collect();
        assert_eq!(
            modes,
            [
                (BufferMode::Low, BufferMode::Stable),
                (BufferMode::Auto, BufferMode::Auto),
                (BufferMode::Auto, BufferMode::Auto)
            ]
        );
        let json = serde_json::to_value(&loaded.list()[0]).unwrap();
        assert_eq!(
            (&json["bufferModeMic"], &json["bufferModeMusic"]),
            (&"low".into(), &"stable".into())
        );
        // Pop & wind filter: a file without it (0.7.1 and older) or with a damaged value reads
        // as on; only an explicit false is off.
        let json = serde_json::json!({"version": 1, "devices": [
            {"deviceId": "abcdefabcdef", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false},
            {"deviceId": "abcdefabcde1", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false, "popFilter": false},
            {"deviceId": "abcdefabcde2", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false, "popFilter": "off"},
        ]});
        std::fs::write(&path, json.to_string()).unwrap();
        let loaded = DeviceMemory::load(path.clone());
        let filters: Vec<_> = loaded
            .list()
            .iter()
            .map(|d| d.settings.pop_filter)
            .collect();
        assert_eq!(filters, [true, false, true]);
        assert_eq!(
            serde_json::to_value(&loaded.list()[1]).unwrap()["popFilter"],
            false
        );
        // Feedback suppression and auto level (0.8): a 0.7 file without them reads as on / light;
        // a damaged flag reads as on and an unknown or damaged level as light.
        let json = serde_json::json!({"version": 1, "devices": [
            {"deviceId": "abcdefabcdef", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false, "pitch": 2, "bufferModeMic": "low", "bufferModeMusic": "stable", "popFilter": false},
            {"deviceId": "abcdefabcde1", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false, "feedback": false, "autoLevel": "medium"},
            {"deviceId": "abcdefabcde2", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false, "feedback": "no", "autoLevel": "loud"},
            {"deviceId": "abcdefabcde3", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false, "feedback": null, "autoLevel": 2},
            {"deviceId": "abcdefabcde4", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false, "feedback": true, "autoLevel": "off"},
        ]});
        std::fs::write(&path, json.to_string()).unwrap();
        let loaded = DeviceMemory::load(path.clone());
        let values: Vec<_> = loaded
            .list()
            .iter()
            .map(|d| (d.settings.feedback, d.settings.auto_level))
            .collect();
        assert_eq!(
            values,
            [
                (true, AutoLevel::Light),
                (false, AutoLevel::Medium),
                (true, AutoLevel::Light),
                (true, AutoLevel::Light),
                (true, AutoLevel::Off)
            ]
        );
        // The old fields of the 0.7 entry are kept.
        let old = &loaded.list()[0].settings;
        assert_eq!(
            (old.pitch, old.buffer_mode_mic, old.pop_filter),
            (2, BufferMode::Low, false)
        );
        let json = serde_json::to_value(&loaded.list()[1]).unwrap();
        assert_eq!(
            (&json["feedback"], &json["autoLevel"]),
            (&false.into(), &"medium".into())
        );
        std::fs::write(&path, b"{ broken").unwrap();
        assert!(DeviceMemory::load(path.clone()).list().is_empty());
        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }
    #[test]
    fn remembered_settings_return_when_the_device_reconnects() {
        let mixer = Mixer::new().unwrap();
        let mut memory = DeviceMemory::default();
        let mut table = ChannelTable::default();
        let phone = hello(ID, Some("Phone")).unwrap();
        mixer.session(2, 41, true);
        table.sync(2, 41, true);
        assert!(!table.identify(2, 41, phone.clone(), &mut memory, &mixer));
        assert_eq!(table.slots[2].name(), "Phone");
        // Dashboard changes are remembered for this device (mute is not).
        mixer.set_channel_gain(2, 1.5);
        mixer.set_channel_muted(2, true);
        mixer.set_channel_dsp(
            2,
            ChannelDsp {
                bass: 4.0,
                treble: -3.0,
                reverb: 0.5,
                // Echo is for voices: on this music channel it is neither played nor remembered.
                echo: 0.3,
                vocal_removal: true,
                pitch: -2,
            },
        );
        table.set_custom_name(2, Some("  Lead\nvocal "));
        table.set_buffer_mode(2, BufferMode::Low, &mixer);
        assert_eq!(mixer.channel_buffer_request(2), 1);
        table.remember(2, &mixer, &mut memory);
        assert_eq!(table.slots[2].name(), "Lead vocal");
        // A repeated hello only refreshes the sent name; another device id is ignored.
        assert!(!table.identify(
            2,
            41,
            hello(ID, Some("Renamed")).unwrap(),
            &mut memory,
            &mixer
        ));
        assert_eq!(table.slots[2].sent_name.as_deref(), Some("Renamed"));
        let other = hello("ffffffffffffffff", Some("Other")).unwrap();
        assert!(!table.identify(2, 41, other.clone(), &mut memory, &mixer));
        assert_eq!(table.slots[2].device, Some(phone.device.clone()));
        // Reconnect in another slot: defaults first, then the hello restores everything.
        mixer.session(2, 0, false);
        table.sync(2, 0, false);
        mixer.session(5, 77, true);
        table.sync(5, 77, true);
        assert_eq!(mixer.channel_dsp(5), ChannelDsp::default());
        assert_eq!(mixer.channel_buffer_request(5), 0);
        assert_eq!(table.buffer_mode(5), BufferMode::Auto);
        assert!(!table.identify(5, 76, phone.clone(), &mut memory, &mixer)); // stale session
        assert!(table.identify(5, 77, phone.clone(), &mut memory, &mixer));
        assert_eq!(mixer.channel_gain(5), 1.5);
        assert!(!mixer.channel_muted(5));
        assert_eq!(
            mixer.channel_dsp(5),
            ChannelDsp {
                bass: 4.0,
                treble: -3.0,
                reverb: 0.5,
                echo: 0.0,
                vocal_removal: true,
                pitch: -2
            }
        );
        assert_eq!(table.slots[5].name(), "Lead vocal");
        assert_eq!(table.buffer_mode(5), BufferMode::Low);
        assert_eq!(mixer.channel_buffer_request(5), 1);
        assert_eq!(
            memory
                .get(&phone.device)
                .map(|s| (s.buffer_mode_mic, s.buffer_mode_music)),
            Some((BufferMode::Auto, BufferMode::Low))
        );
        // The same phone as a microphone: everything but the key change, which stays remembered.
        mixer.session(7, 90, false);
        table.sync(7, 90, false);
        assert!(table.identify(7, 90, phone.clone(), &mut memory, &mixer));
        assert_eq!(mixer.channel_dsp(7).pitch, 0);
        assert_eq!(mixer.channel_dsp(7).bass, 4.0);
        // The buffer mode is remembered per kind: this phone as a microphone is still auto.
        assert_eq!(table.buffer_mode(7), BufferMode::Auto);
        assert_eq!(mixer.channel_buffer_request(7), 0);
        table.set_buffer_mode(7, BufferMode::Stable, &mixer);
        assert_eq!(mixer.channel_buffer_request(7), 2);
        mixer.set_channel_gain(7, 0.5);
        table.remember(7, &mixer, &mut memory);
        assert_eq!(
            memory.get(&phone.device).map(|s| (
                s.gain,
                s.pitch,
                s.buffer_mode_mic,
                s.buffer_mode_music
            )),
            Some((0.5, -2, BufferMode::Stable, BufferMode::Low))
        );
        mixer.session(7, 0, false);
        table.sync(7, 0, false);
        // A device without memory keeps the defaults.
        mixer.session(6, 78, false);
        table.sync(6, 78, false);
        assert!(!table.identify(6, 78, other, &mut memory, &mixer));
        assert_eq!(mixer.channel_gain(6), 1.0);
        // Reset: defaults again and the device is forgotten.
        table.reset(5, &mixer, &mut memory);
        assert_eq!(mixer.channel_gain(5), 1.0);
        assert_eq!(mixer.channel_dsp(5).pitch, 0);
        assert_eq!(mixer.channel_dsp(5), ChannelDsp::default());
        assert_eq!(table.slots[5].name(), "Phone");
        assert!(memory.get(&phone.device).is_none());
        // Reset: auto again, which is stable for this music channel.
        assert_eq!(table.buffer_mode(5), BufferMode::Auto);
        assert_eq!(mixer.channel_buffer_request(5), 2);
        // Clearing a custom name falls back to the sent one; unknown slots are ignored.
        table.set_custom_name(5, Some("X"));
        table.set_custom_name(5, Some("   "));
        assert_eq!(table.slots[5].name(), "Phone");
        table.set_custom_name(MAX_MICS, Some("X"));
        table.sync(MAX_MICS, 1, true);
        assert!(!table.is_music(MAX_MICS) && table.is_music(5) && !table.is_music(6));
    }
    #[test]
    fn pop_filter_is_on_for_microphones_and_remembered_as_the_mic_kind() {
        let mixer = Mixer::new().unwrap();
        let mut memory = DeviceMemory::default();
        let mut table = ChannelTable::default();
        let phone = hello(ID, Some("Phone")).unwrap();
        // New sessions: a microphone gets the filter, a music channel never does.
        mixer.session(0, 10, false);
        assert!(table.sync(0, 10, false));
        table.start_session(0, &mixer);
        mixer.session(1, 11, true);
        assert!(table.sync(1, 11, true));
        table.start_session(1, &mixer);
        assert!(mixer.channel_pop_filter(0) && !mixer.channel_pop_filter(1));
        assert!(table.is_mic(0) && !table.is_mic(1) && !table.is_mic(2));
        // Turned off on the microphone: remembered for the device.
        table.identify(0, 10, phone.clone(), &mut memory, &mixer);
        mixer.set_channel_pop_filter(0, false);
        table.remember(0, &mixer, &mut memory);
        assert_eq!(memory.get(&phone.device).map(|s| s.pop_filter), Some(false));
        // The same phone sending music: a change there keeps the microphone setting.
        table.identify(1, 11, phone.clone(), &mut memory, &mixer);
        assert!(!mixer.channel_pop_filter(1));
        mixer.set_channel_gain(1, 0.8);
        table.remember(1, &mixer, &mut memory);
        assert_eq!(memory.get(&phone.device).map(|s| s.pop_filter), Some(false));
        // Reconnecting as a microphone restores "off" after the default "on".
        mixer.session(3, 12, false);
        table.sync(3, 12, false);
        table.start_session(3, &mixer);
        assert!(mixer.channel_pop_filter(3));
        assert!(table.identify(3, 12, phone.clone(), &mut memory, &mixer));
        assert!(!mixer.channel_pop_filter(3));
        // Reset: on again for the microphone, still off for music.
        table.reset(3, &mixer, &mut memory);
        assert!(mixer.channel_pop_filter(3));
        table.reset(1, &mixer, &mut memory);
        assert!(!mixer.channel_pop_filter(1));
    }
    #[test]
    fn ducking_roles_follow_the_kind_and_lowered_music_is_remembered_as_the_music_kind() {
        let mixer = Mixer::new().unwrap();
        let mut memory = DeviceMemory::default();
        let mut table = ChannelTable::default();
        let tablet = hello(ID, Some("Tablet")).unwrap();
        // A microphone is a voice; music starts without ducking.
        mixer.session(0, 10, false);
        table.sync(0, 10, false);
        table.start_session(0, &mixer);
        mixer.session(1, 11, true);
        table.sync(1, 11, true);
        table.start_session(1, &mixer);
        assert_eq!(mixer.channel_duck(0), DuckRole::Voice);
        assert_eq!(mixer.channel_duck(1), DuckRole::Music);
        // Turned on for the music channel: remembered for the device as a music sender.
        table.identify(1, 11, tablet.clone(), &mut memory, &mixer);
        mixer.set_channel_duck(1, DuckRole::Lowered);
        table.remember(1, &mixer, &mut memory);
        assert_eq!(memory.get(&tablet.device).map(|s| s.duck), Some(true));
        // The same device as a microphone stays a voice and keeps the music setting.
        mixer.session(2, 12, false);
        table.sync(2, 12, false);
        table.start_session(2, &mixer);
        table.identify(2, 12, tablet.clone(), &mut memory, &mixer);
        assert_eq!(mixer.channel_duck(2), DuckRole::Voice);
        table.remember(2, &mixer, &mut memory);
        assert_eq!(memory.get(&tablet.device).map(|s| s.duck), Some(true));
        // Music again: lowered from the HELLO on; reset turns it off.
        mixer.session(3, 13, true);
        table.sync(3, 13, true);
        table.start_session(3, &mixer);
        assert_eq!(mixer.channel_duck(3), DuckRole::Music);
        assert!(table.identify(3, 13, tablet.clone(), &mut memory, &mixer));
        assert_eq!(mixer.channel_duck(3), DuckRole::Lowered);
        table.reset(3, &mixer, &mut memory);
        assert_eq!(mixer.channel_duck(3), DuckRole::Music);
        // Echo is for voices: the device as a microphone with echo, then as music: none played,
        // the value kept for the microphone.
        mixer.session(4, 20, false);
        table.sync(4, 20, false);
        table.start_session(4, &mixer);
        table.identify(4, 20, tablet.clone(), &mut memory, &mixer);
        mixer.set_channel_echo(4, 0.4);
        table.remember(4, &mixer, &mut memory);
        mixer.session(5, 21, true);
        table.sync(5, 21, true);
        table.start_session(5, &mixer);
        table.identify(5, 21, tablet.clone(), &mut memory, &mixer);
        assert_eq!(mixer.channel_dsp(5).echo, 0.0);
        mixer.set_channel_gain(5, 1.1);
        table.remember(5, &mixer, &mut memory);
        assert_eq!(memory.get(&tablet.device).map(|s| s.echo), Some(0.4));
        // Old files without "duck" (or damaged) load as off.
        let json = serde_json::json!({"deviceId": "abcdefabcdef", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false, "duck": "yes"});
        let device: RememberedDevice = serde_json::from_value(json).unwrap();
        assert!(!device.settings.duck);
    }
    #[test]
    fn the_mcs_microphone_is_remembered_as_the_mic_kind() {
        let mixer = Mixer::new().unwrap();
        let mut memory = DeviceMemory::default();
        let mut table = ChannelTable::default();
        let phone = hello(ID, Some("MC")).unwrap();
        mixer.session(0, 10, false);
        table.sync(0, 10, false);
        table.start_session(0, &mixer);
        table.identify(0, 10, phone.clone(), &mut memory, &mixer);
        // Marked as the MC's microphone: remembered for the device as a microphone.
        mixer.set_channel_duck(0, DuckRole::Talkover);
        table.remember(0, &mixer, &mut memory);
        assert_eq!(memory.get(&phone.device).map(|s| s.talkover), Some(true));
        // The same phone sending music: plain music, the microphone setting kept.
        mixer.session(1, 11, true);
        table.sync(1, 11, true);
        table.start_session(1, &mixer);
        table.identify(1, 11, phone.clone(), &mut memory, &mixer);
        assert_eq!(mixer.channel_duck(1), DuckRole::Music);
        table.remember(1, &mixer, &mut memory);
        assert_eq!(memory.get(&phone.device).map(|s| s.talkover), Some(true));
        // A microphone again: the MC's from its HELLO on; reset makes it a plain voice.
        mixer.session(2, 12, false);
        table.sync(2, 12, false);
        table.start_session(2, &mixer);
        assert_eq!(mixer.channel_duck(2), DuckRole::Voice);
        assert!(table.identify(2, 12, phone.clone(), &mut memory, &mixer));
        assert_eq!(mixer.channel_duck(2), DuckRole::Talkover);
        table.reset(2, &mixer, &mut memory);
        assert_eq!(mixer.channel_duck(2), DuckRole::Voice);
        // Old files without "talkover" (or damaged) load as off.
        let json = serde_json::json!({"deviceId": "abcdefabcdef", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false, "talkover": 1});
        let device: RememberedDevice = serde_json::from_value(json).unwrap();
        assert!(!device.settings.talkover);
    }
    #[test]
    fn feedback_and_auto_level_default_for_microphones_and_are_remembered_as_the_mic_kind() {
        let mixer = Mixer::new().unwrap();
        let mut memory = DeviceMemory::default();
        let mut table = ChannelTable::default();
        let phone = hello(ID, Some("Phone")).unwrap();
        // New sessions: a microphone gets feedback suppression on and auto level light (in the
        // same step as the pop filter); a music channel never gets either.
        mixer.session(0, 10, false);
        assert!(table.sync(0, 10, false));
        table.start_session(0, &mixer);
        mixer.session(1, 11, true);
        assert!(table.sync(1, 11, true));
        table.start_session(1, &mixer);
        assert!(mixer.channel_feedback(0) && !mixer.channel_feedback(1));
        assert_eq!(mixer.channel_auto_level(0), AutoLevel::Light);
        assert_eq!(mixer.channel_auto_level(1), AutoLevel::Off);
        // Changed on the microphone: remembered for the device.
        table.identify(0, 10, phone.clone(), &mut memory, &mixer);
        mixer.set_channel_feedback(0, false);
        mixer.set_channel_auto_level(0, AutoLevel::Medium);
        table.remember(0, &mixer, &mut memory);
        let remembered = |memory: &DeviceMemory| {
            memory
                .get(&phone.device)
                .map(|s| (s.feedback, s.auto_level))
        };
        assert_eq!(remembered(&memory), Some((false, AutoLevel::Medium)));
        // The same phone sending music: not applied there, and a change there keeps the
        // microphone values.
        table.identify(1, 11, phone.clone(), &mut memory, &mixer);
        assert!(!mixer.channel_feedback(1));
        assert_eq!(mixer.channel_auto_level(1), AutoLevel::Off);
        mixer.set_channel_gain(1, 0.8);
        table.remember(1, &mixer, &mut memory);
        assert_eq!(remembered(&memory), Some((false, AutoLevel::Medium)));
        // Reconnecting as a microphone restores the remembered values after the defaults.
        mixer.session(3, 12, false);
        table.sync(3, 12, false);
        table.start_session(3, &mixer);
        assert!(mixer.channel_feedback(3));
        assert_eq!(mixer.channel_auto_level(3), AutoLevel::Light);
        assert!(table.identify(3, 12, phone.clone(), &mut memory, &mixer));
        assert!(!mixer.channel_feedback(3));
        assert_eq!(mixer.channel_auto_level(3), AutoLevel::Medium);
        // Reset: back to on / light for the microphone, still off for music.
        table.reset(3, &mixer, &mut memory);
        assert!(mixer.channel_feedback(3));
        assert_eq!(mixer.channel_auto_level(3), AutoLevel::Light);
        table.reset(1, &mixer, &mut memory);
        assert!(!mixer.channel_feedback(1));
        assert_eq!(mixer.channel_auto_level(1), AutoLevel::Off);
    }
    #[test]
    fn bans_persist_survive_the_limit_reset_and_old_files_load_unbanned() {
        let path = temp_path("devices.json");
        // A file written before 0.8 (no "banned"), and one with a damaged value: not banned.
        let json = serde_json::json!({"version": 1, "devices": [
            {"deviceId": "abcdefabcdef", "gain": 1.5, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false},
            {"deviceId": "abcdefabcde1", "gain": 1.0, "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false, "banned": "yes"},
        ]});
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(&path, json.to_string()).unwrap();
        let mut memory = DeviceMemory::load(path.clone());
        assert_eq!(memory.list().len(), 2);
        assert!(!memory.is_banned("abcdefabcdef") && !memory.is_banned("abcdefabcde1"));
        // Ban a remembered device (its settings stay) and an unknown one (added with defaults).
        assert!(memory.set_banned("abcdefabcdef", true));
        assert!(!memory.set_banned("abcdefabcdef", true), "no change");
        assert!(memory.set_banned("0123456789ab", true));
        assert!(
            !memory.set_banned("fedcbafedcba", false),
            "unknown and not banned"
        );
        assert_eq!(memory.get("abcdefabcdef").unwrap().gain, 1.5);
        assert_eq!(memory.list()[0].device_id, "0123456789ab");
        memory.flush().unwrap();
        let text = std::fs::read_to_string(&path).unwrap();
        assert!(text.contains("\"banned\": true"), "{text}");
        let mut loaded = DeviceMemory::load(path.clone());
        assert!(loaded.is_banned("abcdefabcdef") && loaded.is_banned("0123456789ab"));
        assert!(!loaded.is_banned("abcdefabcde1"));
        // 70 newer devices: the banned ones are never dropped for space.
        for n in 0..70 {
            loaded.remember(
                &device_key(&format!("device-{n:04}")),
                DeviceSettings::default(),
            );
        }
        assert_eq!(loaded.list().len(), MAX_DEVICES);
        assert!(loaded.is_banned("abcdefabcdef") && loaded.is_banned("0123456789ab"));
        assert!(loaded.get("abcdefabcde1").is_none());
        // Unban keeps the entry; forget lifts a ban with it.
        assert!(loaded.set_banned("abcdefabcdef", false));
        assert!(loaded.get("abcdefabcdef").is_some() && !loaded.is_banned("abcdefabcdef"));
        assert!(loaded.forget("0123456789ab"));
        assert!(!loaded.is_banned("0123456789ab"));
        // A dashboard change to a banned channel is remembered without losing the ban, and
        // "Reset channel" forgets the settings but keeps the ban.
        let mixer = Mixer::new().unwrap();
        let mut memory = DeviceMemory::default();
        let mut table = ChannelTable::default();
        let phone = hello(ID, Some("Phone")).unwrap();
        mixer.session(0, 7, false);
        table.sync(0, 7, false);
        table.identify(0, 7, phone.clone(), &mut memory, &mixer);
        memory.set_banned(&phone.device, true);
        mixer.set_channel_gain(0, 0.5);
        table.remember(0, &mixer, &mut memory);
        assert_eq!(
            memory.get(&phone.device).map(|s| (s.gain, s.banned)),
            Some((0.5, true))
        );
        table.reset(0, &mixer, &mut memory);
        assert_eq!(
            memory.get(&phone.device).map(|s| (s.gain, s.banned)),
            Some((1.0, true))
        );
        // Serialized for the dashboard as a flat field.
        let listed = serde_json::to_value(memory.list()).unwrap();
        assert_eq!(listed[0]["banned"], true);
        assert_eq!(listed[0]["deviceId"], phone.device.as_str());
    }
}
