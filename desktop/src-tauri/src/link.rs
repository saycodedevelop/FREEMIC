//! Signal light per channel (0.8.4): green, yellow or red from the channel's dropouts (concealed
//! 5 ms blocks of its playout) in the last [`WINDOW`], and (0.8.5) the main cause of a yellow or red
//! light from what else happened in that window: packets lost on the way (and how many a resend
//! recovered), packets that arrived too late, pauses in what the phone sent (`KL1 HEALTH`) and the
//! phone's own Wi-Fi signal. The Android main device uses the same thresholds
//! (app/.../core/network/LinkQuality.kt).
use serde::Serialize;
use std::collections::VecDeque;
use std::time::{Duration, Instant};

pub const WINDOW: Duration = Duration::from_secs(10);
/// 0.5 % of the 2000 blocks in the window: short gaps now and then.
pub const FAIR_BLOCKS: u32 = 10;
/// 3 %: frequent dropouts, clearly audible.
pub const POOR_BLOCKS: u32 = 60;
/// The sending phone's Wi-Fi at or below this (dBm) is weak (as its own warning, 0.8.4).
pub const WEAK_DBM: i32 = -75;
/// At most one sample per this interval (the host worker loop runs far more often).
const SAMPLE_EVERY: Duration = Duration::from_millis(250);

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum LinkQuality {
    #[default]
    Good,
    Fair,
    Poor,
}

/// Main cause of a yellow or red light (0.8.5); `None` while green or when nothing explains it.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
pub enum LinkCause {
    #[default]
    #[serde(rename = "")]
    None,
    /// Packets were lost on the way and a resend could not bring them back in time.
    #[serde(rename = "wifi-lost")]
    WifiLost,
    /// Packets were held up and arrived after their turn (busy Wi-Fi, the phone scanning).
    #[serde(rename = "wifi-late")]
    WifiLate,
    /// The phone itself paused sending (battery saver, the app in the background).
    #[serde(rename = "phone")]
    Phone,
    /// The phone's own Wi-Fi signal is weak.
    #[serde(rename = "weak-wifi")]
    WeakWifi,
}

/// Running counts of one session (each may start over with a new session or sender).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct LinkCounters {
    /// Concealed 5 ms blocks of the playout.
    pub missing: u32,
    /// Packets missing when a later one arrived.
    pub lost: u32,
    /// Of those, the ones that still arrived (resent or reordered).
    pub recovered: u32,
    /// Packets that arrived after their turn was played.
    pub late: u32,
    /// 5 ms blocks missing from pauses in what the phone sent (`KL1 HEALTH paused=`).
    pub paused: u32,
}

/// What happened in the last [`WINDOW`] (`host_status().peers[].link`).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LinkStats {
    pub dropouts: u32,
    pub lost: u32,
    pub recovered: u32,
    pub late: u32,
    pub paused: u32,
    /// The phone's Wi-Fi signal in dBm (`KL1 HEALTH rssi=`), when it reports one.
    pub rssi: Option<i32>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct LinkReport {
    pub quality: LinkQuality,
    pub cause: LinkCause,
    pub stats: LinkStats,
}

/// One slot's link over the last [`WINDOW`]; starts over for a new session.
#[derive(Debug, Default)]
pub struct LinkMeter {
    session: u32,
    samples: VecDeque<(Instant, LinkCounters)>,
    report: LinkReport,
}
impl LinkMeter {
    /// Starts over when the slot holds another session (0: empty).
    pub fn sync(&mut self, session: u32) {
        if self.session != session {
            *self = Self {
                session,
                ..Self::default()
            };
        }
    }
    /// The session's running counts at `now`, and the phone's Wi-Fi signal if known.
    pub fn observe(&mut self, counts: LinkCounters, rssi: Option<i32>, now: Instant) -> LinkReport {
        match self.samples.back() {
            Some(&(_, last)) if went_back(&counts, &last) => {
                self.samples.clear();
                self.samples.push_back((now, counts));
            }
            // What happened since the last sample still counts (against the oldest sample below).
            Some(&(at, _)) if now.duration_since(at) < SAMPLE_EVERY => {}
            _ => self.samples.push_back((now, counts)),
        }
        while self.samples.len() > 1 && now.duration_since(self.samples[0].0) > WINDOW {
            self.samples.pop_front();
        }
        let first = self.samples.front().map_or(counts, |&(_, value)| value);
        let stats = LinkStats {
            dropouts: counts.missing.saturating_sub(first.missing),
            lost: counts.lost.saturating_sub(first.lost),
            recovered: counts.recovered.saturating_sub(first.recovered),
            late: counts.late.saturating_sub(first.late),
            paused: counts.paused.saturating_sub(first.paused),
            rssi,
        };
        let quality = if stats.dropouts >= POOR_BLOCKS {
            LinkQuality::Poor
        } else if stats.dropouts >= FAIR_BLOCKS {
            LinkQuality::Fair
        } else {
            LinkQuality::Good
        };
        self.report = LinkReport {
            quality,
            cause: cause(quality, &stats),
            stats,
        };
        self.report
    }
}

fn went_back(now: &LinkCounters, before: &LinkCounters) -> bool {
    now.missing < before.missing
        || now.lost < before.lost
        || now.recovered < before.recovered
        || now.late < before.late
        || now.paused < before.paused
}

/// The main cause of a yellow or red light: a phone that paused sending (its late burst follows);
/// else its weak Wi-Fi; else packets lost (not recovered) or held up, whichever is more.
pub fn cause(quality: LinkQuality, stats: &LinkStats) -> LinkCause {
    if quality == LinkQuality::Good {
        return LinkCause::None;
    }
    let unrecovered = stats.lost.saturating_sub(stats.recovered);
    if stats.paused >= 4 && stats.paused * 2 >= stats.late {
        LinkCause::Phone
    } else if stats.rssi.is_some_and(|rssi| rssi <= WEAK_DBM) {
        LinkCause::WeakWifi
    } else if unrecovered == 0 && stats.late == 0 {
        LinkCause::None
    } else if unrecovered >= stats.late {
        LinkCause::WifiLost
    } else {
        LinkCause::WifiLate
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn missing(missing: u32) -> LinkCounters {
        LinkCounters {
            missing,
            ..LinkCounters::default()
        }
    }

    #[test]
    fn dropouts_in_the_last_ten_seconds_rate_the_channel() {
        let start = Instant::now();
        let at = |ms: u64| start + Duration::from_millis(ms);
        let mut meter = LinkMeter::default();
        meter.sync(7);
        let mut light = |count: u32, ms: u64| meter.observe(missing(count), None, at(ms)).quality;
        assert_eq!(light(0, 0), LinkQuality::Good);
        assert_eq!(light(9, 2_000), LinkQuality::Good);
        assert_eq!(light(10, 4_000), LinkQuality::Fair);
        assert_eq!(light(70, 6_000), LinkQuality::Poor);
        // The window still holds the burst; ten quiet seconds later it is green again.
        assert_eq!(light(70, 12_000), LinkQuality::Poor);
        assert_eq!(light(70, 17_000), LinkQuality::Good);
        // A counter that starts over is not a burst.
        assert_eq!(light(2, 17_500), LinkQuality::Good);
        assert_eq!(light(15, 18_000), LinkQuality::Fair);
        assert_eq!(meter.report.quality, LinkQuality::Fair);
        // A new session in the slot starts green.
        meter.sync(8);
        assert_eq!(meter.report.quality, LinkQuality::Good);
        assert_eq!(
            meter.observe(missing(500), None, at(18_100)).quality,
            LinkQuality::Good
        );
    }

    #[test]
    fn a_fast_loop_keeps_few_samples() {
        let start = Instant::now();
        let mut meter = LinkMeter::default();
        meter.sync(1);
        for ms in 0..20_000u64 {
            meter.observe(missing(0), None, start + Duration::from_millis(ms));
        }
        assert!(meter.samples.len() <= 45, "{}", meter.samples.len());
        // Dropouts between samples still count.
        let at = start + Duration::from_millis(20_001);
        assert_eq!(
            meter.observe(missing(60), None, at).quality,
            LinkQuality::Poor
        );
    }

    #[test]
    fn the_cause_is_what_happened_most_in_the_window() {
        let start = Instant::now();
        let report = |counts: LinkCounters, rssi: Option<i32>| {
            let mut meter = LinkMeter::default();
            meter.sync(1);
            meter.observe(LinkCounters::default(), None, start);
            meter.observe(counts, rssi, start + Duration::from_secs(5))
        };
        let lost = LinkCounters {
            missing: 20,
            lost: 40,
            recovered: 25,
            late: 5,
            paused: 0,
        };
        let r = report(lost, Some(-60));
        assert_eq!(
            (r.quality, r.cause),
            (LinkQuality::Fair, LinkCause::WifiLost)
        );
        let expected = LinkStats {
            dropouts: 20,
            lost: 40,
            recovered: 25,
            late: 5,
            paused: 0,
            rssi: Some(-60),
        };
        assert_eq!(r.stats, expected);
        let late = LinkCounters {
            missing: 70,
            late: 50,
            ..LinkCounters::default()
        };
        assert_eq!(report(late, None).cause, LinkCause::WifiLate);
        // A pause in what the phone sent explains the late burst after it.
        let paused = LinkCounters { paused: 30, ..late };
        assert_eq!(report(paused, None).cause, LinkCause::Phone);
        // A weak signal on the phone, when the phone did not pause.
        assert_eq!(report(late, Some(-80)).cause, LinkCause::WeakWifi);
        // Lost packets that a resend recovered do not count; nothing else: no cause.
        let recovered = LinkCounters {
            missing: 12,
            lost: 30,
            recovered: 30,
            ..LinkCounters::default()
        };
        assert_eq!(report(recovered, None).cause, LinkCause::None);
        // Green: never a cause.
        assert_eq!(report(missing(3), Some(-90)).cause, LinkCause::None);
    }

    #[test]
    fn serializes_as_the_dashboard_expects() {
        let json = |value: serde_json::Value| value.to_string();
        let qualities = [LinkQuality::Good, LinkQuality::Fair, LinkQuality::Poor]
            .map(|q| json(serde_json::to_value(q).unwrap()));
        assert_eq!(qualities, ["\"good\"", "\"fair\"", "\"poor\""]);
        let causes = [
            LinkCause::None,
            LinkCause::WifiLost,
            LinkCause::WifiLate,
            LinkCause::Phone,
            LinkCause::WeakWifi,
        ]
        .map(|c| json(serde_json::to_value(c).unwrap()));
        assert_eq!(
            causes,
            [
                "\"\"",
                "\"wifi-lost\"",
                "\"wifi-late\"",
                "\"phone\"",
                "\"weak-wifi\""
            ]
        );
        let stats = LinkStats {
            dropouts: 1,
            lost: 2,
            recovered: 3,
            late: 4,
            paused: 5,
            rssi: None,
        };
        assert_eq!(
            serde_json::to_string(&stats).unwrap(),
            r#"{"dropouts":1,"lost":2,"recovered":3,"late":4,"paused":5,"rssi":null}"#
        );
    }
}
