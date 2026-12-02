//! Audio transport per channel (docs/PROTOCOL.md "CODECS / CODEC", 0.8.3). A 0.8.3+ Android
//! sender announces `KL1 CODECS <session> OPUS` after it was accepted; this PC then chooses the
//! format of each such channel and tells it with `KL1 CODEC <session> PCM` or
//! `KL1 CODEC <session> OPUS <ms> <kbps>`. Every packet names its own format (byte 23), so a
//! switch needs no further handshake; the message is repeated every [`RETRY`] (at most
//! [`MAX_TRIES`] times) until the channel's packets arrive in the wanted format. Senders that
//! never announce Opus (older apps, the web microphone) stay on PCM and get no message. A 0.8.7
//! sender also announces `RED` and is asked for `OPUS <ms> <kbps> RED`: every packet carries the
//! previous one too (format 3).
use crate::protocol::MAX_MICS;
use serde::{Deserialize, Serialize};
use std::time::{Duration, Instant};

/// "Audio transport" on this PC.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TransportMode {
    /// PCM; a channel with frequent dropouts (in [`BAD_WINDOWS`] of the last [`RECENT_WINDOWS`]
    /// 5 s windows) switches to Opus 10 ms for the rest of its session.
    #[default]
    Auto,
    /// PCM for everyone: the lowest delay (the 0.8.2 behaviour).
    Low,
    /// Opus 10 ms for every sender that can: about 1/6 of the bytes and half the packets, ~7.5 ms
    /// more delay.
    Save,
}
/// Opus bitrate of music channels.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MusicQuality {
    #[default]
    Standard,
    High,
}
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct TransportSettings {
    pub mode: TransportMode,
    pub quality: MusicQuality,
}
impl TransportMode {
    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "auto" => Some(Self::Auto),
            "low" => Some(Self::Low),
            "save" => Some(Self::Save),
            _ => None,
        }
    }
}
impl MusicQuality {
    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "standard" => Some(Self::Standard),
            "high" => Some(Self::High),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Codec {
    Pcm,
    /// `red` (0.8.7): every packet carries the previous one too (format 3).
    Opus {
        ms: u32,
        kbps: u32,
        red: bool,
    },
}
impl Codec {
    /// Byte 23 of the channel's packets in this format.
    pub fn format(self) -> u8 {
        match self {
            Self::Pcm => 1,
            Self::Opus { red: false, .. } => 2,
            Self::Opus { red: true, .. } => 3,
        }
    }
    pub fn message(self, session: u32) -> String {
        match self {
            Self::Pcm => format!("KL1 CODEC {session} PCM"),
            Self::Opus { ms, kbps, red } => format!(
                "KL1 CODEC {session} OPUS {ms} {kbps}{}",
                if red { " RED" } else { "" }
            ),
        }
    }
}
/// Opus bitrate in kbit/s: microphones 64; music 96 / 128 mono, 160 / 256 stereo (Standard / High).
pub fn bitrate(music: bool, stereo: bool, quality: MusicQuality) -> u32 {
    match (music, stereo, quality) {
        (false, _, _) => 64,
        (true, false, MusicQuality::Standard) => 96,
        (true, false, MusicQuality::High) => 128,
        (true, true, MusicQuality::Standard) => 160,
        (true, true, MusicQuality::High) => 256,
    }
}
/// Resend interval while the channel's packets are not in the wanted format yet.
pub const RETRY: Duration = Duration::from_millis(500);
pub const MAX_TRIES: u32 = 20;
/// Auto: a window with at least [`LOSS_LIMIT`] concealed 5 ms blocks (1 %) is a bad window;
/// [`BAD_WINDOWS`] of the last [`RECENT_WINDOWS`] (30 s, the current one included) switch the
/// channel to Opus. 0.8.7: one bad window did before, so a single Wi-Fi stall switched a channel
/// (and lost the PCM resend of older senders) for its whole session.
pub const LOSS_WINDOW: Duration = Duration::from_secs(5);
pub const LOSS_LIMIT: u32 = 10;
pub const RECENT_WINDOWS: u32 = 6;
pub const BAD_WINDOWS: u32 = 3;

/// One slot's transport state for its current session.
#[derive(Clone, Debug, Default)]
pub struct CodecSync {
    session: u32,
    /// The sender announced Opus (`KL1 CODECS ... OPUS`).
    capable: bool,
    /// It also announced RED (0.8.7): Opus with the previous packet attached.
    red: bool,
    /// A CODECS came in: answer it even if nothing changed.
    due: bool,
    sent: Option<Codec>,
    sent_at: Option<Instant>,
    tries: u32,
    /// Auto: this session had frequent dropouts (stays on Opus until the sender reconnects).
    pub struggling: bool,
    window_start: Option<Instant>,
    window_missing: u32,
    /// Bad windows among the last completed ones (newest in bit 0).
    recent: u32,
    last_missing: Option<u32>,
}
impl CodecSync {
    /// Starts over for a new session in the slot (0: empty).
    pub fn sync(&mut self, session: u32) {
        if self.session != session {
            *self = Self {
                session,
                ..Self::default()
            };
        }
    }
    /// `KL1 CODECS <session> OPUS [RED]` from the slot's sender.
    pub fn announce(&mut self, session: u32, red: bool) {
        self.sync(session);
        self.capable = true;
        self.red = red;
        self.due = true;
    }
    /// Auto: the playout's running count of concealed blocks (it may start over).
    pub fn observe(&mut self, missing: u32, now: Instant) {
        let added = match self.last_missing {
            Some(last) if missing >= last => missing - last,
            _ => 0,
        };
        self.last_missing = Some(missing);
        let start = *self.window_start.get_or_insert(now);
        if now.duration_since(start) >= LOSS_WINDOW {
            let bad = u32::from(self.window_missing >= LOSS_LIMIT);
            self.recent = ((self.recent << 1) | bad) & ((1 << (RECENT_WINDOWS - 1)) - 1);
            self.window_start = Some(now);
            self.window_missing = 0;
        }
        self.window_missing += added;
        let current = u32::from(self.window_missing >= LOSS_LIMIT);
        if self.recent.count_ones() + current >= BAD_WINDOWS {
            self.struggling = true;
        }
    }
    pub fn wanted(&self, settings: TransportSettings, music: bool, stereo: bool) -> Codec {
        let opus = Codec::Opus {
            ms: 10,
            kbps: bitrate(music, stereo, settings.quality),
            red: self.red,
        };
        match (self.capable, settings.mode) {
            (false, _) | (true, TransportMode::Low) => Codec::Pcm,
            (true, TransportMode::Save) => opus,
            (true, TransportMode::Auto) => {
                if self.struggling {
                    opus
                } else {
                    Codec::Pcm
                }
            }
        }
    }
    /// The CODEC message due now: on a change, in answer to CODECS, and every [`RETRY`] while the
    /// packets (`format`: byte 23 of the last one, 0 = none yet) are not in the wanted format.
    pub fn outgoing(&mut self, wanted: Codec, format: u8, now: Instant) -> Option<String> {
        if !self.capable || self.session == 0 {
            return None;
        }
        let retry = format != 0
            && format != wanted.format()
            && self.tries < MAX_TRIES
            && self
                .sent_at
                .is_some_and(|at| now.duration_since(at) >= RETRY);
        if self.sent != Some(wanted) {
            self.tries = 0;
        } else if !self.due && !retry {
            return None;
        }
        self.due = false;
        self.sent = Some(wanted);
        self.sent_at = Some(now);
        self.tries += 1;
        Some(wanted.message(self.session))
    }
}
#[derive(Default)]
pub struct CodecTable {
    pub slots: [CodecSync; MAX_MICS],
}

#[cfg(test)]
mod tests {
    use super::*;
    const AUTO: TransportSettings = TransportSettings {
        mode: TransportMode::Auto,
        quality: MusicQuality::Standard,
    };
    #[test]
    fn senders_without_opus_never_hear_codec() {
        let now = Instant::now();
        let mut sync = CodecSync::default();
        sync.sync(7);
        let save = TransportSettings {
            mode: TransportMode::Save,
            ..AUTO
        };
        assert_eq!(sync.wanted(save, false, false), Codec::Pcm);
        assert_eq!(sync.outgoing(Codec::Pcm, 1, now), None);
    }
    #[test]
    fn the_mode_picks_the_codec_and_the_bitrate() {
        let mut sync = CodecSync::default();
        sync.announce(7, false);
        let save = |quality| TransportSettings {
            mode: TransportMode::Save,
            quality,
        };
        assert_eq!(sync.wanted(AUTO, false, false), Codec::Pcm);
        let low = TransportSettings {
            mode: TransportMode::Low,
            ..AUTO
        };
        assert_eq!(sync.wanted(low, true, true), Codec::Pcm);
        assert_eq!(
            sync.wanted(save(MusicQuality::Standard), false, false),
            Codec::Opus {
                ms: 10,
                kbps: 64,
                red: false
            }
        );
        assert_eq!(
            sync.wanted(save(MusicQuality::High), true, true),
            Codec::Opus {
                ms: 10,
                kbps: 256,
                red: false
            }
        );
        assert_eq!(bitrate(true, false, MusicQuality::Standard), 96);
        let opus = Codec::Opus {
            ms: 10,
            kbps: 64,
            red: false,
        };
        assert_eq!(opus.message(42), "KL1 CODEC 42 OPUS 10 64");
        assert_eq!(opus.format(), 2);
        assert_eq!(Codec::Pcm.message(42), "KL1 CODEC 42 PCM");
        // 0.8.7 senders (RED) get the previous packet attached: format 3. Older senders never see
        // the extra word (they would refuse the message).
        sync.announce(7, true);
        let red = sync.wanted(save(MusicQuality::Standard), false, false);
        assert_eq!(red.message(42), "KL1 CODEC 42 OPUS 10 64 RED");
        assert_eq!(red.format(), 3);
        assert_eq!(sync.wanted(AUTO, false, false), Codec::Pcm);
    }
    #[test]
    fn answers_retries_until_the_packets_follow_and_stops_after_max_tries() {
        let start = Instant::now();
        let at = |ms: u64| start + Duration::from_millis(ms);
        let opus = Codec::Opus {
            ms: 10,
            kbps: 64,
            red: false,
        };
        let mut sync = CodecSync::default();
        sync.announce(9, false);
        // The announcement is answered even when PCM is wanted.
        assert_eq!(
            sync.outgoing(Codec::Pcm, 1, at(0)).as_deref(),
            Some("KL1 CODEC 9 PCM")
        );
        assert_eq!(sync.outgoing(Codec::Pcm, 1, at(600)), None);
        // A change goes out at once; repeated every 500 ms while PCM still arrives.
        assert_eq!(
            sync.outgoing(opus, 1, at(700)).as_deref(),
            Some("KL1 CODEC 9 OPUS 10 64")
        );
        assert_eq!(sync.outgoing(opus, 1, at(900)), None);
        assert!(sync.outgoing(opus, 1, at(1200)).is_some());
        // Opus arrives: quiet.
        assert_eq!(sync.outgoing(opus, 2, at(2000)), None);
        // A repeated CODECS (the sender restarted its encoder) is answered again.
        sync.announce(9, false);
        assert!(sync.outgoing(opus, 2, at(2100)).is_some());
        // A sender that never follows: at most MAX_TRIES messages.
        let mut stubborn = CodecSync::default();
        stubborn.announce(3, false);
        let sent = (0..100)
            .filter(|n| stubborn.outgoing(opus, 1, at(n * 600)).is_some())
            .count();
        assert_eq!(sent as u32, MAX_TRIES);
        // A new session in the slot starts over (not capable until it announces).
        stubborn.sync(4);
        assert!(!stubborn.capable);
        assert_eq!(stubborn.outgoing(opus, 1, at(99_000)), None);
    }
    #[test]
    fn auto_switches_a_channel_with_frequent_dropouts_to_opus_for_its_session() {
        let start = Instant::now();
        let at = |s: u64| start + Duration::from_secs(s);
        let mut sync = CodecSync::default();
        sync.announce(5, true);
        // A few dropouts per window: stays PCM (the counter may also start over).
        for (s, missing) in [(0, 0), (2, 4), (6, 8), (12, 3), (16, 9)] {
            sync.observe(missing, at(s));
        }
        assert_eq!(sync.wanted(AUTO, false, false), Codec::Pcm);
        // 0.8.7: one bad window (a single Wi-Fi stall) is not enough any more.
        sync.observe(14, at(17));
        sync.observe(19, at(18));
        assert!(!sync.struggling);
        // Clean windows in between, then a second bad one: still PCM.
        sync.observe(19, at(25));
        sync.observe(19, at(30));
        sync.observe(19, at(36));
        sync.observe(40, at(37));
        assert!(!sync.struggling);
        // A third bad window within 30 s: Opus 10 ms (with the previous packet) from now on.
        sync.observe(41, at(42));
        sync.observe(60, at(43));
        assert!(sync.struggling);
        assert_eq!(
            sync.wanted(AUTO, false, false),
            Codec::Opus {
                ms: 10,
                kbps: 64,
                red: true
            }
        );
        sync.observe(60, at(200));
        assert!(sync.struggling);
        sync.sync(6);
        assert!(!sync.struggling);
        // Bad windows further apart than 30 s never add up.
        let mut spaced = CodecSync::default();
        spaced.announce(7, false);
        let mut missing = 0;
        for window in 0..20u64 {
            if window % 3 == 0 {
                missing += 20;
            }
            spaced.observe(missing, at(window * 5));
            spaced.observe(missing, at(window * 5 + 1));
        }
        assert!(!spaced.struggling);
    }
}
