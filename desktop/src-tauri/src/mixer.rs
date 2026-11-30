use crate::protocol::MAX_MICS;
use std::ffi::c_void;
use std::ptr::NonNull;
extern "C" {
    fn kl_desktop_capacity() -> u32;
    fn kl_desktop_new() -> *mut c_void;
    fn kl_desktop_free(p: *mut c_void);
    fn kl_desktop_peer(p: *mut c_void, slot: u32, id: u32, channels: u32);
    fn kl_desktop_gain(p: *mut c_void, gain: f32);
    fn kl_desktop_channel_gain(p: *mut c_void, slot: u32, gain: f32);
    fn kl_desktop_channel_muted(p: *mut c_void, slot: u32, muted: bool);
    fn kl_desktop_channel_gain_value(p: *mut c_void, slot: u32) -> f32;
    fn kl_desktop_channel_muted_value(p: *mut c_void, slot: u32) -> bool;
    fn kl_desktop_low_latency(p: *mut c_void, enabled: bool);
    fn kl_desktop_mute(p: *mut c_void, muted: bool);
    fn kl_desktop_buffer_ms(p: *mut c_void, slot: u32) -> i32;
    fn kl_desktop_callback_frames(p: *mut c_void) -> u32;
    fn kl_desktop_push(p: *mut c_void, slot: u32, bytes: *const u8, length: usize) -> bool;
    fn kl_desktop_render(p: *mut c_void, output: *mut f32, frames: usize, channels: usize);
}
pub struct Mixer(NonNull<c_void>);
// One network producer and one CPAL consumer. Session IDs/gain are atomic.
// The Arc outlives the network worker and the audio stream.
unsafe impl Send for Mixer {}
unsafe impl Sync for Mixer {}
impl Mixer {
    pub fn new() -> Result<Self, String> {
        if unsafe { kl_desktop_capacity() } as usize != MAX_MICS {
            return Err("Audio mixer capacity mismatch".into());
        }
        NonNull::new(unsafe { kl_desktop_new() })
            .map(Self)
            .ok_or("Audio allocation failed".into())
    }
    /// Only the host worker calls this. A changed session resets the slot's fader and mute.
    /// Mono session (microphones, browser channels, music from 0.5.0 senders).
    pub fn peer(&self, slot: usize, id: u32) {
        self.session(slot, id, false)
    }
    /// Like [`Mixer::peer`]; `stereo` for a music session that negotiated STEREO, whose
    /// 984-byte packets are then the only ones the slot accepts (and mono 504 otherwise).
    pub fn session(&self, slot: usize, id: u32, stereo: bool) {
        let channels = if stereo { 2 } else { 1 };
        unsafe { kl_desktop_peer(self.0.as_ptr(), slot as u32, id, channels) }
    }
    pub fn gain(&self, gain: f32) {
        unsafe { kl_desktop_gain(self.0.as_ptr(), gain) }
    }
    /// Fader of one channel (0-based slot), clamped to 0..2; out-of-range slots are ignored.
    pub fn set_channel_gain(&self, slot: usize, gain: f32) {
        if slot < MAX_MICS {
            unsafe { kl_desktop_channel_gain(self.0.as_ptr(), slot as u32, gain) }
        }
    }
    /// Mute of one channel (0-based slot); the session stays connected and keeps draining.
    pub fn set_channel_muted(&self, slot: usize, muted: bool) {
        if slot < MAX_MICS {
            unsafe { kl_desktop_channel_muted(self.0.as_ptr(), slot as u32, muted) }
        }
    }
    pub fn channel_gain(&self, slot: usize) -> f32 {
        if slot >= MAX_MICS {
            return 1.0;
        }
        unsafe { kl_desktop_channel_gain_value(self.0.as_ptr(), slot as u32) }
    }
    pub fn channel_muted(&self, slot: usize) -> bool {
        slot < MAX_MICS && unsafe { kl_desktop_channel_muted_value(self.0.as_ptr(), slot as u32) }
    }
    /// Low-latency playout (15 ms minimum reserve) or the stable profile (30 ms).
    /// The audio callback applies it, so it is safe while a stream is running.
    pub fn low_latency(&self, enabled: bool) {
        unsafe { kl_desktop_low_latency(self.0.as_ptr(), enabled) }
    }
    /// Master mute of every microphone on the PC output. Sessions stay connected and the
    /// callback keeps draining their queues, so unmuting plays live audio, not a backlog.
    pub fn mute(&self, muted: bool) {
        unsafe { kl_desktop_mute(self.0.as_ptr(), muted) }
    }
    /// Current playout reserve of a slot in milliseconds (0 when idle), as of the last callback.
    pub fn buffer_ms(&self, slot: usize) -> u32 {
        if slot >= MAX_MICS {
            return 0;
        }
        unsafe { kl_desktop_buffer_ms(self.0.as_ptr(), slot as u32) }.max(0) as u32
    }
    /// Frames the output device asked for in its last callback (0 before the first one).
    pub fn callback_frames(&self) -> u32 {
        unsafe { kl_desktop_callback_frames(self.0.as_ptr()) }
    }
    // Only the network worker calls push.
    pub fn push(&self, slot: usize, bytes: &[u8]) -> bool {
        unsafe { kl_desktop_push(self.0.as_ptr(), slot as u32, bytes.as_ptr(), bytes.len()) }
    }
    /// Only the audio callback calls render. Stereo bus: mono channels centered, stereo music
    /// L/R; a mono device gets (L+R)/2, devices with more than two channels get L/R on the
    /// first pair and (L+R)/2 on the rest.
    pub fn render(&self, output: &mut [f32], channels: usize) {
        unsafe {
            kl_desktop_render(
                self.0.as_ptr(),
                output.as_mut_ptr(),
                output.len() / channels,
                channels,
            )
        }
    }
}
impl Drop for Mixer {
    fn drop(&mut self) {
        unsafe { kl_desktop_free(self.0.as_ptr()) }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn packet(id: u32, seq: u32) -> [u8; 504] {
        let mut b = [0u8; 504];
        b[..4].copy_from_slice(b"KLA1");
        b[4..8].copy_from_slice(&id.to_be_bytes());
        b[8..12].copy_from_slice(&seq.to_be_bytes());
        b[12..16].copy_from_slice(&seq.wrapping_mul(240).to_be_bytes());
        b[16..20].copy_from_slice(&48000u32.to_be_bytes());
        b[20..24].copy_from_slice(&[0, 240, 1, 1]);
        for pcm in b[24..].as_chunks_mut::<2>().0 {
            pcm.copy_from_slice(&8192i16.to_be_bytes());
        }
        b
    }
    #[test]
    fn android_pcm_plays_and_disconnect_silences() {
        let m = Mixer::new().unwrap();
        m.peer(0, 42);
        for seq in 0..12 {
            assert!(m.push(0, &packet(42, seq)));
        }
        let mut output = [0f32; 480];
        m.render(&mut output, 2);
        assert!(output.iter().any(|x| *x > 0.1));
        assert!(output
            .as_chunks::<2>()
            .0
            .iter()
            .all(|frame| frame[0] == frame[1]));
        m.peer(0, 0);
        m.render(&mut output, 2);
        assert!(output.iter().all(|x| *x == 0.0));
    }
    #[test]
    fn invalid_packets_and_foreign_sessions_are_rejected() {
        let m = Mixer::new().unwrap();
        m.peer(0, 42);
        assert!(!m.push(0, &packet(43, 0)));
        assert!(!m.push(MAX_MICS, &packet(42, 0)));
        let mut b = packet(42, 0);
        b[23] = 2;
        assert!(!m.push(0, &b));
        assert!(!m.push(0, &b[..503]));
        assert!(!m.push(0, &[0u8; 505]));
    }
    #[test]
    fn reconnect_does_not_play_previous_session_queue() {
        let m = Mixer::new().unwrap();
        m.peer(0, 1);
        for seq in 0..12 {
            m.push(0, &packet(1, seq));
        }
        m.peer(0, 2);
        let mut output = [1f32; 480];
        m.render(&mut output, 2);
        assert!(output.iter().all(|x| *x == 0.0));
    }
    #[test]
    fn two_microphones_mix_and_disconnect_independently() {
        let m = Mixer::new().unwrap();
        m.peer(0, 1);
        m.peer(1, 2);
        // 8 blocks (40 ms) cover the three renders below without exceeding the low-latency
        // backlog limit (target + 6 blocks), which would trim the queue by design.
        for seq in 0..8 {
            assert!(m.push(0, &packet(1, seq)));
            assert!(m.push(1, &packet(2, seq)));
        }
        let mut output = [0f32; 960];
        m.render(&mut output, 2);
        assert!((output[959] - 0.5).abs() < 0.01);
        m.gain(2.0);
        m.render(&mut output, 2);
        assert!((output[959] - 1.0).abs() < 0.01);
        assert!(output.iter().all(|x| (-1.0..=1.0).contains(x)));
        m.peer(0, 0);
        m.gain(1.0);
        m.render(&mut output, 2);
        assert!((output[959] - 0.25).abs() < 0.01);
        m.gain(0.0);
        m.render(&mut output, 2);
        assert!(output.iter().all(|x| *x == 0.0));
    }
    #[test]
    fn all_eight_microphone_slots_mix() {
        let m = Mixer::new().unwrap();
        for slot in 0..MAX_MICS {
            m.peer(slot, slot as u32 + 1);
            for seq in 0..12 {
                assert!(m.push(slot, &packet(slot as u32 + 1, seq)));
            }
        }
        m.peer(MAX_MICS, 99);
        assert!(!m.push(MAX_MICS, &packet(99, 0)));
        let mut output = [0f32; 960];
        m.gain(0.125);
        m.render(&mut output, 2);
        assert!((output[959] - 0.25).abs() < 0.01);
    }
    #[test]
    fn low_latency_toggle_changes_the_reported_slot_buffer() {
        let m = Mixer::new().unwrap();
        assert_eq!(m.callback_frames(), 0);
        m.peer(0, 7);
        let mut output = [0f32; 480];
        m.render(&mut output, 2);
        // Default: low latency, 240-frame callback -> 2 blocks + 1 spare = 15 ms.
        assert_eq!(m.callback_frames(), 240);
        assert_eq!(m.buffer_ms(0), 15);
        assert_eq!(m.buffer_ms(1), 0);
        assert_eq!(m.buffer_ms(MAX_MICS), 0);
        m.low_latency(false);
        m.render(&mut output, 2);
        assert_eq!(m.buffer_ms(0), 30);
        m.low_latency(true);
        m.render(&mut output, 2);
        assert_eq!(m.buffer_ms(0), 15);
        let mut large = [0f32; 1920];
        m.render(&mut large, 2);
        assert_eq!(m.callback_frames(), 960);
        assert!(m.buffer_ms(0) >= 25);
        m.peer(0, 0);
        m.render(&mut output, 2);
        assert_eq!(m.buffer_ms(0), 0);
    }
    #[test]
    fn stable_mode_still_plays_audio() {
        let m = Mixer::new().unwrap();
        m.low_latency(false);
        m.peer(0, 5);
        for seq in 0..12 {
            assert!(m.push(0, &packet(5, seq)));
        }
        let mut output = [0f32; 480];
        m.render(&mut output, 2);
        assert!(output.iter().any(|x| *x > 0.1));
        assert_eq!(m.buffer_ms(0), 30);
    }
    /// Like `packet`, but every sample is `value`, so the output shows which block plays.
    fn tagged(id: u32, seq: u32, value: i16) -> [u8; 504] {
        let mut b = packet(id, seq);
        for pcm in b[24..].as_chunks_mut::<2>().0 {
            pcm.copy_from_slice(&value.to_be_bytes());
        }
        b
    }
    #[test]
    fn master_mute_silences_without_building_a_backlog() {
        // Same input into a muted and a reference mixer: while muted the output is silent,
        // and after unmuting both play the very same block (no queued backlog was kept).
        let muted = Mixer::new().unwrap();
        let reference = Mixer::new().unwrap();
        muted.mute(true);
        let mut seq = 0;
        let mut feed = |count: u32| {
            for _ in 0..count {
                let value = 1000 + (seq as i16 % 20) * 500;
                assert!(muted.push(0, &tagged(3, seq, value)));
                assert!(reference.push(0, &tagged(3, seq, value)));
                seq += 1;
            }
        };
        muted.peer(0, 3);
        reference.peer(0, 3);
        let mut quiet = [1f32; 480];
        let mut loud = [0f32; 480];
        for _ in 0..12 {
            feed(2);
            muted.render(&mut quiet, 2);
            reference.render(&mut loud, 2);
            assert!(quiet.iter().all(|x| *x == 0.0));
        }
        assert!(loud.iter().any(|x| *x > 0.01));
        assert_eq!(muted.buffer_ms(0), reference.buffer_ms(0));
        muted.mute(false);
        for _ in 0..4 {
            feed(2);
            muted.render(&mut quiet, 2);
            reference.render(&mut loud, 2);
            assert!(quiet.iter().any(|x| *x > 0.01));
            assert_eq!(quiet, loud);
        }
        // Mute survives gain changes and gain survives mute.
        muted.gain(0.5);
        reference.gain(0.5);
        muted.mute(true);
        feed(2);
        muted.render(&mut quiet, 2);
        reference.render(&mut loud, 2);
        assert!(quiet.iter().all(|x| *x == 0.0));
        muted.mute(false);
        feed(2);
        muted.render(&mut quiet, 2);
        reference.render(&mut loud, 2);
        assert_eq!(quiet, loud);
    }
    #[test]
    fn channel_gain_and_mute_apply_per_slot() {
        let m = Mixer::new().unwrap();
        m.peer(0, 1);
        m.peer(1, 2);
        assert_eq!(m.channel_gain(0), 1.0);
        assert!(!m.channel_muted(0));
        // Ramp (5 ms per unit of gain) completes within the first 960-frame render.
        m.set_channel_gain(0, 0.5);
        m.set_channel_muted(1, true);
        for seq in 0..8 {
            assert!(m.push(0, &packet(1, seq)));
            assert!(m.push(1, &packet(2, seq)));
        }
        let mut output = [0f32; 960];
        m.render(&mut output, 2);
        // Slot 0: 0.25 * 0.5; slot 1 muted.
        assert!((output[959] - 0.125).abs() < 0.001);
        assert_eq!(m.channel_gain(0), 0.5);
        assert!(m.channel_muted(1));
        m.set_channel_muted(1, false);
        m.set_channel_gain(0, 9.0);
        m.render(&mut output, 2);
        assert_eq!(m.channel_gain(0), 2.0);
        assert!((output[959] - 0.75).abs() < 0.001);
        m.set_channel_gain(0, f32::NAN);
        assert_eq!(m.channel_gain(0), 2.0);
        // Out-of-range slots are ignored.
        m.set_channel_gain(MAX_MICS, 0.0);
        m.set_channel_muted(MAX_MICS, true);
        assert_eq!(m.channel_gain(MAX_MICS), 1.0);
        assert!(!m.channel_muted(MAX_MICS));
    }
    #[test]
    fn new_session_in_a_slot_resets_its_gain_and_mute() {
        let m = Mixer::new().unwrap();
        m.peer(0, 1);
        m.set_channel_gain(0, 0.2);
        m.set_channel_muted(0, true);
        // The same session again (every worker loop) keeps the settings.
        m.peer(0, 1);
        assert_eq!(m.channel_gain(0), 0.2);
        assert!(m.channel_muted(0));
        let mut output = [0f32; 480];
        m.render(&mut output, 2);
        m.peer(0, 2);
        assert_eq!(m.channel_gain(0), 1.0);
        assert!(!m.channel_muted(0));
        for seq in 0..8 {
            assert!(m.push(0, &packet(2, seq)));
        }
        // Full level from the first sample: no ramp up from the previous session's mute.
        m.render(&mut output, 2);
        // (A ramp from 0 would still be below 0.11 at frame 100.)
        assert!(output[120..200].iter().all(|x| (*x - 0.25).abs() < 0.001));
    }
    /// Stereo music packet: every left sample `left`, every right sample `right`.
    fn stereo(id: u32, seq: u32, left: i16, right: i16) -> [u8; 984] {
        let mut b = [0u8; 984];
        b[..24].copy_from_slice(&packet(id, seq)[..24]);
        b[22] = 2;
        for frame in b[24..].as_chunks_mut::<4>().0 {
            frame[..2].copy_from_slice(&left.to_be_bytes());
            frame[2..].copy_from_slice(&right.to_be_bytes());
        }
        b
    }
    #[test]
    fn stereo_packets_only_reach_stereo_sessions() {
        let m = Mixer::new().unwrap();
        m.peer(0, 1);
        m.session(1, 2, true);
        assert!(m.push(0, &packet(1, 0)));
        assert!(!m.push(0, &stereo(1, 1, 100, 100)));
        assert!(m.push(1, &stereo(2, 0, 100, 100)));
        assert!(!m.push(1, &packet(2, 1)));
        // A stereo header with a mono length (and the reverse) is malformed.
        let mut truncated = stereo(2, 2, 1, 1).to_vec();
        truncated.truncate(504);
        assert!(!m.push(1, &truncated));
        let mut padded = packet(1, 3).to_vec();
        padded.resize(984, 0);
        assert!(!m.push(0, &padded));
        assert!(!m.push(1, &stereo(2, 3, 1, 1)[..983]));
        // The slot's next session decides the layout again.
        m.session(1, 3, false);
        assert!(m.push(1, &packet(3, 0)));
        assert!(!m.push(1, &stereo(3, 1, 1, 1)));
    }
    #[test]
    fn stereo_bus_centers_mono_and_keeps_stereo_sides() {
        let m = Mixer::new().unwrap();
        m.peer(0, 1); // microphone: 8192 = 0.25 on both sides
        m.session(1, 2, true); // music: L 0.5, R -0.125
        for seq in 0..8 {
            assert!(m.push(0, &packet(1, seq)));
            assert!(m.push(1, &stereo(2, seq, 16384, -4096)));
        }
        let mut output = [0f32; 960];
        m.render(&mut output, 2);
        let [left, right] = output.as_chunks::<2>().0[479];
        assert!((left - 0.75).abs() < 0.001, "{left}");
        assert!((right - 0.125).abs() < 0.001, "{right}");
        // Muting the music leaves the centered microphone, equal on both sides (0.5.0 level).
        m.set_channel_muted(1, true);
        for seq in 8..12 {
            m.push(0, &packet(1, seq));
            m.push(1, &stereo(2, seq, 16384, -4096));
        }
        m.render(&mut output, 2);
        let [left, right] = output.as_chunks::<2>().0[479];
        assert!((left - 0.25).abs() < 0.001 && (right - 0.25).abs() < 0.001);
        // Per-channel gain scales both sides of a stereo channel.
        m.set_channel_muted(1, false);
        m.set_channel_gain(1, 2.0);
        m.set_channel_muted(0, true);
        for seq in 12..16 {
            m.push(0, &packet(1, seq));
            m.push(1, &stereo(2, seq, 16384, -4096));
        }
        m.render(&mut output, 2);
        let [left, right] = output.as_chunks::<2>().0[479];
        assert!((left - 1.0).abs() < 0.001 && (right + 0.25).abs() < 0.001);
    }
    #[test]
    fn mono_and_multichannel_devices_get_a_sensible_layout() {
        let feed = |m: &Mixer, from: u32| {
            for seq in from..from + 8 {
                m.push(0, &stereo(2, seq, 16384, -8192));
            }
        };
        // Mono device: (L+R)/2.
        let m = Mixer::new().unwrap();
        m.session(0, 2, true);
        feed(&m, 0);
        let mut mono = [0f32; 480];
        m.render(&mut mono, 1);
        assert!((mono[479] - 0.125).abs() < 0.001, "{}", mono[479]);
        // Four channels: L/R on the first pair, the centered mix on the rest.
        let m = Mixer::new().unwrap();
        m.session(0, 2, true);
        feed(&m, 0);
        let mut quad = [0f32; 960];
        m.render(&mut quad, 4);
        let frame = quad.as_chunks::<4>().0[239];
        assert!((frame[0] - 0.5).abs() < 0.001 && (frame[1] + 0.25).abs() < 0.001);
        assert!((frame[2] - 0.125).abs() < 0.001 && frame[2] == frame[3]);
        // A microphone alone stays identical on every channel of every device, as in 0.5.0.
        let m = Mixer::new().unwrap();
        m.peer(0, 1);
        for seq in 0..8 {
            m.push(0, &packet(1, seq));
        }
        let mut quad = [0f32; 960];
        m.render(&mut quad, 4);
        assert!(quad
            .as_chunks::<4>()
            .0
            .iter()
            .all(|f| f[0] == f[1] && f[1] == f[2] && f[2] == f[3]));
        assert!((quad[959] - 0.25).abs() < 0.001);
    }
    #[test]
    fn network_queue_is_bounded() {
        let m = Mixer::new().unwrap();
        m.peer(0, 1);
        for seq in 0..256 {
            assert!(m.push(0, &packet(1, seq)));
        }
        assert!(!m.push(0, &packet(1, 256)));
    }
}
