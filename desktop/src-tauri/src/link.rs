//! Signal light per channel (0.8.4): green, yellow or red from the channel's dropouts (concealed
//! 5 ms blocks of its playout) in the last [`WINDOW`]. The Android main device uses the same
//! thresholds (app/.../core/network/LinkQuality.kt).
use serde::Serialize;
use std::collections::VecDeque;
use std::time::{Duration, Instant};

pub const WINDOW: Duration = Duration::from_secs(10);
/// 0.5 % of the 2000 blocks in the window: short gaps now and then.
pub const FAIR_BLOCKS: u32 = 10;
/// 3 %: frequent dropouts, clearly audible.
pub const POOR_BLOCKS: u32 = 60;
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

/// One slot's dropouts over the last [`WINDOW`]; starts over for a new session.
#[derive(Debug, Default)]
pub struct LinkMeter {
    session: u32,
    samples: VecDeque<(Instant, u32)>,
    quality: LinkQuality,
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
    /// The playout's running count of concealed blocks at `now` (it may start over).
    pub fn observe(&mut self, missing: u32, now: Instant) -> LinkQuality {
        match self.samples.back() {
            Some(&(_, last)) if missing < last => {
                self.samples.clear();
                self.samples.push_back((now, missing));
            }
            // Dropouts since the last sample still count (against the oldest sample below).
            Some(&(at, _)) if now.duration_since(at) < SAMPLE_EVERY => {}
            _ => self.samples.push_back((now, missing)),
        }
        while self.samples.len() > 1 && now.duration_since(self.samples[0].0) > WINDOW {
            self.samples.pop_front();
        }
        let first = self.samples.front().map_or(missing, |&(_, value)| value);
        let lost = missing.saturating_sub(first);
        self.quality = if lost >= POOR_BLOCKS {
            LinkQuality::Poor
        } else if lost >= FAIR_BLOCKS {
            LinkQuality::Fair
        } else {
            LinkQuality::Good
        };
        self.quality
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dropouts_in_the_last_ten_seconds_rate_the_channel() {
        let start = Instant::now();
        let at = |ms: u64| start + Duration::from_millis(ms);
        let mut meter = LinkMeter::default();
        meter.sync(7);
        assert_eq!(meter.observe(0, at(0)), LinkQuality::Good);
        assert_eq!(meter.observe(9, at(2_000)), LinkQuality::Good);
        assert_eq!(meter.observe(10, at(4_000)), LinkQuality::Fair);
        assert_eq!(meter.observe(70, at(6_000)), LinkQuality::Poor);
        // The window still holds the burst; ten quiet seconds later it is green again.
        assert_eq!(meter.observe(70, at(12_000)), LinkQuality::Poor);
        assert_eq!(meter.observe(70, at(17_000)), LinkQuality::Good);
        // A counter that starts over is not a burst.
        assert_eq!(meter.observe(2, at(17_500)), LinkQuality::Good);
        assert_eq!(meter.observe(15, at(18_000)), LinkQuality::Fair);
        assert_eq!(meter.quality, LinkQuality::Fair);
        // A new session in the slot starts green.
        meter.sync(8);
        assert_eq!(meter.quality, LinkQuality::Good);
        assert_eq!(meter.observe(500, at(18_100)), LinkQuality::Good);
    }

    #[test]
    fn a_fast_loop_keeps_few_samples() {
        let start = Instant::now();
        let mut meter = LinkMeter::default();
        meter.sync(1);
        for ms in 0..20_000u64 {
            meter.observe(0, start + Duration::from_millis(ms));
        }
        assert!(meter.samples.len() <= 45, "{}", meter.samples.len());
        // Dropouts between samples still count.
        assert_eq!(
            meter.observe(60, start + Duration::from_millis(20_001)),
            LinkQuality::Poor
        );
    }

    #[test]
    fn serializes_as_the_dashboard_expects() {
        let names: Vec<String> = [LinkQuality::Good, LinkQuality::Fair, LinkQuality::Poor]
            .iter()
            .map(|q| serde_json::to_string(q).unwrap())
            .collect();
        assert_eq!(names, ["\"good\"", "\"fair\"", "\"poor\""]);
    }
}
