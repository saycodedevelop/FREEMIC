use crate::protocol::MAX_MICS;
use serde::{Deserialize, Serialize};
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
    fn kl_desktop_channel_eq(p: *mut c_void, slot: u32, bass: f32, treble: f32);
    fn kl_desktop_channel_reverb(p: *mut c_void, slot: u32, send: f32);
    fn kl_desktop_channel_echo(p: *mut c_void, slot: u32, send: f32);
    fn kl_desktop_channel_duck(p: *mut c_void, slot: u32, role: i32);
    fn kl_desktop_channel_duck_value(p: *mut c_void, slot: u32) -> i32;
    fn kl_desktop_ducking(p: *mut c_void) -> bool;
    fn kl_desktop_talking_over(p: *mut c_void) -> bool;
    fn kl_desktop_channel_format(p: *mut c_void, slot: u32) -> i32;
    fn kl_desktop_channel_missing(p: *mut c_void, slot: u32) -> u32;
    fn kl_desktop_set_resend(p: *mut c_void, slot: u32, on: bool, opus: bool);
    fn kl_desktop_flush(p: *mut c_void, slot: u32) -> bool;
    fn kl_desktop_resend_request(p: *mut c_void, slot: u32, out: *mut u8, capacity: usize)
        -> usize;
    fn kl_desktop_channel_link(p: *mut c_void, slot: u32, out: *mut u32);
    fn kl_desktop_take_peak(p: *mut c_void, slot: u32) -> f32;
    fn kl_desktop_channel_vocal(p: *mut c_void, slot: u32, enabled: bool);
    fn kl_desktop_channel_dsp(p: *mut c_void, slot: u32, out: *mut f32);
    fn kl_desktop_channel_layout(p: *mut c_void, slot: u32) -> u32;
    fn kl_desktop_channel_pitch(p: *mut c_void, slot: u32, semitones: i32);
    fn kl_desktop_channel_pitch_value(p: *mut c_void, slot: u32) -> i32;
    fn kl_desktop_channel_buffer(p: *mut c_void, slot: u32, request: i32);
    fn kl_desktop_channel_pop_filter(p: *mut c_void, slot: u32, enabled: bool);
    fn kl_desktop_channel_pop_filter_value(p: *mut c_void, slot: u32) -> bool;
    fn kl_desktop_channel_feedback(p: *mut c_void, slot: u32, enabled: bool);
    fn kl_desktop_channel_feedback_value(p: *mut c_void, slot: u32) -> bool;
    fn kl_desktop_channel_feedback_active(p: *mut c_void, slot: u32) -> u32;
    fn kl_desktop_channel_autolevel(p: *mut c_void, slot: u32, mode: i32);
    fn kl_desktop_channel_autolevel_value(p: *mut c_void, slot: u32) -> i32;
    #[cfg(test)]
    fn kl_desktop_channel_buffer_value(p: *mut c_void, slot: u32) -> i32;
    fn kl_desktop_record_start(p: *mut c_void);
    fn kl_desktop_record_stop(p: *mut c_void);
    fn kl_desktop_record_read(p: *mut c_void, out: *mut i16, max_frames: usize) -> usize;
    fn kl_desktop_latency_start(p: *mut c_void, slot: u32) -> bool;
    fn kl_desktop_latency_cancel(p: *mut c_void) -> bool;
    fn kl_desktop_latency_analyze(p: *mut c_void, now_ms: i64);
    fn kl_desktop_latency_result(p: *mut c_void, out: *mut f32);
    fn kl_desktop_push(p: *mut c_void, slot: u32, bytes: *const u8, length: usize) -> bool;
    fn kl_desktop_render(p: *mut c_void, output: *mut f32, frames: usize, channels: usize);
}
/// Size of a resend request packet (`KLR1`, kl::ResendBytes in app/src/main/cpp/Resend.h).
pub const RESEND_BYTES: usize = 16;
/// Bass/treble shelves (dB, -12..12, half-gain points 120 Hz / 6 kHz), reverb and echo sends
/// (0..1) and vocal removal of one channel (kl::ChannelStrip in app/src/main/cpp/MixerDsp.h), and its key
/// change (kl::PitchShifter in app/src/main/cpp/PitchShift.h).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ChannelDsp {
    pub bass: f32,
    pub treble: f32,
    pub reverb: f32,
    /// Post-fader send into the shared karaoke echo (0..1).
    pub echo: f32,
    /// Requested flag; the mixer applies it to stereo sessions only.
    pub vocal_removal: bool,
    /// Semitones, -6..6 (0 = bypass). The host only sets it on music channels.
    pub pitch: i32,
}
impl Default for ChannelDsp {
    fn default() -> Self {
        Self {
            bass: 0.0,
            treble: 0.0,
            reverb: 0.0,
            echo: 0.0,
            vocal_removal: false,
            pitch: 0,
        }
    }
}
/// Playout buffer of one channel (docs/MIXER.md "Buffer mode"). `Auto`: a microphone follows
/// the Low latency switch, a music channel is `Stable`. `Low`: 15 ms minimum reserve, fast decay.
/// `Stable`: 80 ms minimum, up to 400 ms after losses (0.8.5), slow decay (no dropouts on weak Wi-Fi).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum BufferMode {
    #[default]
    Auto,
    Low,
    Stable,
}
impl BufferMode {
    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "auto" => Some(Self::Auto),
            "low" => Some(Self::Low),
            "stable" => Some(Self::Stable),
            _ => None,
        }
    }
    /// kl::BufferRequest for the mixer: 0 follow the Low latency switch, 1 low, 2 stable.
    pub fn request(self, music: bool) -> i32 {
        match self {
            Self::Auto if music => 2,
            Self::Auto => 0,
            Self::Low => 1,
            Self::Stable => 2,
        }
    }
}
/// A channel's part in music ducking (kl::DuckRole in app/src/main/cpp/MixerDsp.h): a microphone
/// is a `Voice`; a music channel with "Lower under voices" on is `Lowered` (-10 dB while a voice is
/// heard). 0.8.8 talk-over: the MC's microphone is `Talkover` (a voice that also lowers every
/// music channel by 18 dB), other music is `Music` (lowered only by the MC). A new session starts
/// at `None` until the host sets it.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum DuckRole {
    #[default]
    None,
    Voice,
    Lowered,
    Talkover,
    Music,
}
impl DuckRole {
    fn code(self) -> i32 {
        match self {
            Self::None => 0,
            Self::Voice => 1,
            Self::Lowered => 2,
            Self::Talkover => 3,
            Self::Music => 4,
        }
    }
    fn from_code(code: i32) -> Self {
        match code {
            1 => Self::Voice,
            2 => Self::Lowered,
            3 => Self::Talkover,
            4 => Self::Music,
            _ => Self::None,
        }
    }
}
/// Auto level of a microphone (kl::AutoLevel, docs/MIXER.md "Auto level"): a vocal leveler that
/// brings quiet and loud singers closer. `Light` (the default for microphones) keeps it natural,
/// `Medium` evens out more and lifts quiet singers a little.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AutoLevel {
    Off,
    #[default]
    Light,
    Medium,
}
impl AutoLevel {
    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "off" => Some(Self::Off),
            "light" => Some(Self::Light),
            "medium" => Some(Self::Medium),
            _ => None,
        }
    }
    /// The mixer's mode: 0 off, 1 light, 2 medium.
    fn code(self) -> i32 {
        match self {
            Self::Off => 0,
            Self::Light => 1,
            Self::Medium => 2,
        }
    }
    fn from_code(code: i32) -> Self {
        match code {
            1 => Self::Light,
            2 => Self::Medium,
            _ => Self::Off,
        }
    }
}
pub const MAX_EQ_DB: f32 = 12.0;
/// Largest key change in semitones, up or down.
pub const MAX_PITCH: i32 = 6;
/// Why a latency measurement failed (kl::LatencyProbe, docs/MIXER.md).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum LatencyFailure {
    /// The test sweeps were not heard over a quiet background (speaker too soft, phone too far).
    Quiet,
    /// Loud background sound, or detections that disagree.
    Noisy,
    /// The channel carried digital silence (sender muted, gate closed, no audio).
    Silent,
    /// The channel disconnected (or the slot was empty).
    ChannelGone,
    /// The output stopped calling back.
    Timeout,
}
impl LatencyFailure {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Quiet => "quiet",
            Self::Noisy => "noisy",
            Self::Silent => "silent",
            Self::ChannelGone => "channelGone",
            Self::Timeout => "timeout",
        }
    }
}
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum LatencyPhase {
    Idle,
    /// 5 s countdown: the channel is ducked, nothing plays yet.
    Preparing,
    /// Sweeps playing, or the analysis of the last ones.
    Measuring,
    Done,
    Failed(LatencyFailure),
}
/// State of the mixer's latency probe (kl::LatencyProbe).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Latency {
    pub phase: LatencyPhase,
    /// 0-based slot of the last request (meaningless while idle).
    pub slot: usize,
    /// Round trip in ms (when done).
    pub ms: f32,
    /// Median normalized correlation of the agreeing detections, 0..1.
    pub confidence: f32,
    /// Agreeing detections (done) or detections found (failed), out of 8.
    pub detections: u32,
    /// Preparing: ms until the first sweep.
    pub prepare_left_ms: u32,
    /// Measuring: share done, 0..1.
    pub progress: f32,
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
    /// Bass/treble (dB, clamped to -12..12; non-finite values ignored) of one channel.
    pub fn set_channel_eq(&self, slot: usize, bass: f32, treble: f32) {
        if slot < MAX_MICS {
            unsafe { kl_desktop_channel_eq(self.0.as_ptr(), slot as u32, bass, treble) }
        }
    }
    /// Post-fader send (0..1) of one channel into the shared master reverb.
    pub fn set_channel_reverb(&self, slot: usize, send: f32) {
        if slot < MAX_MICS {
            unsafe { kl_desktop_channel_reverb(self.0.as_ptr(), slot as u32, send) }
        }
    }
    /// Post-fader send (0..1) of one channel into the shared karaoke echo (200 ms repeats).
    pub fn set_channel_echo(&self, slot: usize, send: f32) {
        if slot < MAX_MICS {
            unsafe { kl_desktop_channel_echo(self.0.as_ptr(), slot as u32, send) }
        }
    }
    pub fn set_channel_duck(&self, slot: usize, role: DuckRole) {
        if slot < MAX_MICS {
            unsafe { kl_desktop_channel_duck(self.0.as_ptr(), slot as u32, role.code()) }
        }
    }
    pub fn channel_duck(&self, slot: usize) -> DuckRole {
        if slot >= MAX_MICS {
            return DuckRole::None;
        }
        DuckRole::from_code(unsafe { kl_desktop_channel_duck_value(self.0.as_ptr(), slot as u32) })
    }
    /// Format of the slot's last packet: 1 PCM, 2 Opus (0.8.3), 3 Opus with the previous packet
    /// attached (0.8.7), 0 none yet.
    pub fn channel_format(&self, slot: usize) -> u8 {
        if slot >= MAX_MICS {
            return 0;
        }
        unsafe { kl_desktop_channel_format(self.0.as_ptr(), slot as u32) as u8 }
    }
    /// Peak of the Opus audio decoded for the slot since the previous call (same thread as
    /// [`Mixer::push`]); 0 for PCM sessions, which the caller measures from the packet.
    pub fn take_peak(&self, slot: usize) -> f32 {
        if slot >= MAX_MICS {
            return 0.0;
        }
        unsafe { kl_desktop_take_peak(self.0.as_ptr(), slot as u32) }
    }
    /// Concealed 5 ms blocks of the slot's session so far (dropouts; starts over per session).
    pub fn channel_missing(&self, slot: usize) -> u32 {
        if slot >= MAX_MICS {
            return 0;
        }
        unsafe { kl_desktop_channel_missing(self.0.as_ptr(), slot as u32) }
    }
    /// 0.8.5, host worker (the thread that pushes): the slot's sender announced RESEND
    /// (`KL1 CODECS ... RESEND`), so its missing PCM packets are asked for again; `opus` (0.8.7,
    /// it also announced RED): its Opus packets too, and a music channel's Opus gaps wait a little
    /// for them. A new session starts without it.
    pub fn set_resend(&self, slot: usize, on: bool, opus: bool) {
        if slot < MAX_MICS {
            unsafe { kl_desktop_set_resend(self.0.as_ptr(), slot as u32, on, opus) }
        }
    }
    /// 0.8.7, host worker, every loop: Opus packets that waited long enough for a resent one are
    /// decoded (with concealment). True when audio was queued.
    pub fn flush(&self, slot: usize) -> bool {
        slot < MAX_MICS && unsafe { kl_desktop_flush(self.0.as_ptr(), slot as u32) }
    }
    /// Host worker: the next resend request due for the slot (`KLR1`, docs/PROTOCOL.md "Resend"),
    /// for the caller to send to where the slot's audio comes from; `None` when nothing is due.
    /// Retries fall due every 20 ms, also without new packets.
    pub fn resend_request(&self, slot: usize) -> Option<[u8; RESEND_BYTES]> {
        if slot >= MAX_MICS {
            return None;
        }
        let mut request = [0u8; RESEND_BYTES];
        let length = unsafe {
            kl_desktop_resend_request(
                self.0.as_ptr(),
                slot as u32,
                request.as_mut_ptr(),
                request.len(),
            )
        };
        (length == RESEND_BYTES).then_some(request)
    }
    /// The slot's session so far: packets lost on the way, recovered (resent or reordered), and
    /// arrived too late to play (0.8.5, the signal light's cause).
    pub fn channel_link(&self, slot: usize) -> (u32, u32, u32) {
        if slot >= MAX_MICS {
            return (0, 0, 0);
        }
        let mut out = [0u32; 3];
        unsafe { kl_desktop_channel_link(self.0.as_ptr(), slot as u32, out.as_mut_ptr()) };
        (out[0], out[1], out[2])
    }
    /// The lowered music channels are turned down right now (a microphone is heard).
    /// 0.8.8: every music channel is turned down right now under the MC's microphone (talk-over).
    pub fn talking_over(&self) -> bool {
        unsafe { kl_desktop_talking_over(self.0.as_ptr()) }
    }
    pub fn ducking(&self) -> bool {
        unsafe { kl_desktop_ducking(self.0.as_ptr()) }
    }
    /// Vocal removal (centre cancel above 150 Hz, bass kept); only stereo sessions use it.
    pub fn set_channel_vocal_removal(&self, slot: usize, enabled: bool) {
        if slot < MAX_MICS {
            unsafe { kl_desktop_channel_vocal(self.0.as_ptr(), slot as u32, enabled) }
        }
    }
    /// Key change of one channel in semitones (clamped to -6..6; 0 = bit-exact bypass). Changes
    /// crossfade over 8 ms; a shifted channel plays 12..35 ms later than unshifted.
    pub fn set_channel_pitch(&self, slot: usize, semitones: i32) {
        if slot < MAX_MICS {
            unsafe { kl_desktop_channel_pitch(self.0.as_ptr(), slot as u32, semitones) }
        }
    }
    /// Buffer mode of one channel; `music` resolves `Auto` (music: stable). The audio callback
    /// retargets the playout buffer without a gap (larger: fills by playing up to 0.4 % slower;
    /// smaller: the surplus is dropped once, crossfaded). A new session starts at `Auto` as a mic.
    pub fn set_channel_buffer(&self, slot: usize, mode: BufferMode, music: bool) {
        if slot < MAX_MICS {
            unsafe { kl_desktop_channel_buffer(self.0.as_ptr(), slot as u32, mode.request(music)) }
        }
    }
    /// The kl::BufferRequest the slot's playout follows (0 follow the switch, 1 low, 2 stable).
    #[cfg(test)]
    pub fn channel_buffer_request(&self, slot: usize) -> i32 {
        if slot >= MAX_MICS {
            return 0;
        }
        unsafe { kl_desktop_channel_buffer_value(self.0.as_ptr(), slot as u32) }
    }
    /// Pop & wind filter of one channel (kl::PopFilter in app/src/main/cpp/PopFilter.h: 90 Hz
    /// high-pass, plosive suppressor below 180 Hz, soft clip above -3 dBFS). Mono sessions only;
    /// a new session starts off and the host enables it for microphones. Crossfades over 10 ms.
    pub fn set_channel_pop_filter(&self, slot: usize, enabled: bool) {
        if slot < MAX_MICS {
            unsafe { kl_desktop_channel_pop_filter(self.0.as_ptr(), slot as u32, enabled) }
        }
    }
    pub fn channel_pop_filter(&self, slot: usize) -> bool {
        slot < MAX_MICS
            && unsafe { kl_desktop_channel_pop_filter_value(self.0.as_ptr(), slot as u32) }
    }
    /// Feedback suppression of one channel (kl::FeedbackSuppressor in
    /// app/src/main/cpp/FeedbackSuppressor.h: a howl detector that puts narrow notches on the
    /// ringing frequencies). Mono sessions only; a new session starts off and the host enables it
    /// for microphones. Turning it off fades the notches out over 20 ms.
    pub fn set_channel_feedback(&self, slot: usize, enabled: bool) {
        if slot < MAX_MICS {
            unsafe { kl_desktop_channel_feedback(self.0.as_ptr(), slot as u32, enabled) }
        }
    }
    pub fn channel_feedback(&self, slot: usize) -> bool {
        slot < MAX_MICS
            && unsafe { kl_desktop_channel_feedback_value(self.0.as_ptr(), slot as u32) }
    }
    /// Notches in use on the channel (0..8, engaged or still releasing; 0 while off).
    pub fn channel_feedback_active(&self, slot: usize) -> u32 {
        if slot >= MAX_MICS {
            return 0;
        }
        unsafe { kl_desktop_channel_feedback_active(self.0.as_ptr(), slot as u32) }
    }
    /// Auto level of one channel (kl::AutoLevel in app/src/main/cpp/AutoLevel.h). Mono sessions
    /// only; a new session starts off and the host sets the mode for microphones. Switching on or
    /// off crossfades over 50 ms.
    pub fn set_channel_auto_level(&self, slot: usize, mode: AutoLevel) {
        if slot < MAX_MICS {
            unsafe { kl_desktop_channel_autolevel(self.0.as_ptr(), slot as u32, mode.code()) }
        }
    }
    pub fn channel_auto_level(&self, slot: usize) -> AutoLevel {
        if slot >= MAX_MICS {
            return AutoLevel::Off;
        }
        AutoLevel::from_code(unsafe {
            kl_desktop_channel_autolevel_value(self.0.as_ptr(), slot as u32)
        })
    }
    pub fn set_channel_dsp(&self, slot: usize, dsp: ChannelDsp) {
        self.set_channel_eq(slot, dsp.bass, dsp.treble);
        self.set_channel_reverb(slot, dsp.reverb);
        self.set_channel_echo(slot, dsp.echo);
        self.set_channel_vocal_removal(slot, dsp.vocal_removal);
        self.set_channel_pitch(slot, dsp.pitch);
    }
    /// True when the slot holds a session that negotiated stereo (vocal removal applies).
    pub fn channel_stereo(&self, slot: usize) -> bool {
        slot < MAX_MICS && unsafe { kl_desktop_channel_layout(self.0.as_ptr(), slot as u32) } == 2
    }
    /// True when the slot holds a session.
    pub fn channel_live(&self, slot: usize) -> bool {
        slot < MAX_MICS && unsafe { kl_desktop_channel_layout(self.0.as_ptr(), slot as u32) } != 0
    }
    pub fn channel_dsp(&self, slot: usize) -> ChannelDsp {
        if slot >= MAX_MICS {
            return ChannelDsp::default();
        }
        let mut out = [0f32; 5];
        unsafe { kl_desktop_channel_dsp(self.0.as_ptr(), slot as u32, out.as_mut_ptr()) };
        ChannelDsp {
            bass: out[0],
            treble: out[1],
            reverb: out[2],
            echo: out[4],
            vocal_removal: out[3] != 0.0,
            pitch: unsafe { kl_desktop_channel_pitch_value(self.0.as_ptr(), slot as u32) },
        }
    }
    /// Arms the recording tap: from the next audio callback every output frame is copied into a
    /// 5.5 s lock-free ring (1 MB, allocated on the first call). Only the recorder thread calls
    /// `record_start`, `record_read` and `record_stop`. Anything unread is discarded.
    pub fn record_start(&self) {
        unsafe { kl_desktop_record_start(self.0.as_ptr()) }
    }
    /// Stops copying; frames already copied stay readable.
    pub fn record_stop(&self) {
        unsafe { kl_desktop_record_stop(self.0.as_ptr()) }
    }
    /// Copies waiting frames (interleaved L/R PCM16 at 48 kHz) and returns how many.
    pub fn record_read(&self, out: &mut [i16]) -> usize {
        unsafe { kl_desktop_record_read(self.0.as_ptr(), out.as_mut_ptr(), out.len() / 2) }
    }
    /// Starts measuring the round-trip latency of a channel (0-based slot). False while a
    /// measurement is running (or for an invalid slot). Results: [`Mixer::latency`].
    pub fn start_latency(&self, slot: usize) -> bool {
        slot < MAX_MICS && unsafe { kl_desktop_latency_start(self.0.as_ptr(), slot as u32) }
    }
    /// Stops a running measurement (back to idle; the channel fades back in). False when none
    /// runs.
    pub fn cancel_latency(&self) -> bool {
        unsafe { kl_desktop_latency_cancel(self.0.as_ptr()) }
    }
    /// Only the host worker calls this, every loop: analyses finished test signals (at most two
    /// 65536-point FFTs per call) and applies the timeouts. `now_ms` is any monotonic clock.
    pub fn analyze_latency(&self, now_ms: i64) {
        unsafe { kl_desktop_latency_analyze(self.0.as_ptr(), now_ms) }
    }
    pub fn latency(&self) -> Latency {
        let mut out = [0f32; 7];
        unsafe { kl_desktop_latency_result(self.0.as_ptr(), out.as_mut_ptr()) };
        let phase = match out[0] as i32 {
            1 | 2 | 11 => LatencyPhase::Preparing,
            3 | 4 => LatencyPhase::Measuring,
            5 => LatencyPhase::Done,
            6 => LatencyPhase::Failed(LatencyFailure::Quiet),
            7 => LatencyPhase::Failed(LatencyFailure::Noisy),
            8 => LatencyPhase::Failed(LatencyFailure::Silent),
            9 => LatencyPhase::Failed(LatencyFailure::ChannelGone),
            10 => LatencyPhase::Failed(LatencyFailure::Timeout),
            _ => LatencyPhase::Idle,
        };
        Latency {
            phase,
            slot: out[1].max(0.0) as usize,
            ms: out[2],
            confidence: out[3],
            detections: out[4] as u32,
            prepare_left_ms: out[5].max(0.0) as u32,
            progress: out[6].clamp(0.0, 1.0),
        }
    }
    /// Low-latency playout (15 ms minimum reserve) or the normal profile (30 ms) for the
    /// channels whose buffer mode follows the switch (microphones in `Auto`).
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
    fn missing_pcm_packets_are_asked_for_again_when_the_sender_can_resend() {
        let m = Mixer::new().unwrap();
        m.peer(0, 42);
        for seq in [0, 1, 2, 4, 5, 8] {
            assert!(m.push(0, &packet(42, seq)));
        }
        // Counted always; asked for only once the sender announced RESEND.
        assert_eq!(m.channel_link(0), (3, 0, 0));
        assert_eq!(m.resend_request(0), None);
        m.set_resend(0, true, false);
        let request = m.resend_request(0).expect("a request for 3, 6 and 7");
        assert_eq!(&request[..4], b"KLR1");
        assert_eq!(u32::from_be_bytes(request[4..8].try_into().unwrap()), 42);
        assert_eq!(u32::from_be_bytes(request[8..12].try_into().unwrap()), 3);
        assert_eq!(
            u32::from_be_bytes(request[12..16].try_into().unwrap()),
            0b1100
        ); // 6 and 7
        assert_eq!(m.resend_request(0), None); // retried after 20 ms
                                               // The resent packet fills the gap: recovered.
        assert!(m.push(0, &packet(42, 3)));
        assert_eq!(m.channel_link(0), (3, 1, 0));
        // A new session starts over, without resend.
        m.peer(0, 43);
        assert!(m.push(0, &packet(43, 0)));
        assert!(m.push(0, &packet(43, 2)));
        assert_eq!(m.channel_link(0), (1, 0, 0));
        assert_eq!(m.resend_request(0), None);
        assert_eq!(m.resend_request(MAX_MICS), None);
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
    fn buffer_mode_overrides_the_switch_per_channel() {
        let m = Mixer::new().unwrap();
        m.peer(0, 7);
        m.peer(1, 8);
        m.peer(2, 9);
        let mut output = [0f32; 480];
        m.render(&mut output, 2);
        assert_eq!(
            [m.buffer_ms(0), m.buffer_ms(1), m.buffer_ms(2)],
            [15, 15, 15]
        );
        m.set_channel_buffer(1, BufferMode::Stable, false);
        m.set_channel_buffer(2, BufferMode::Auto, true); // a music channel in auto
        assert_eq!(m.channel_buffer_request(1), 2);
        m.render(&mut output, 2);
        assert_eq!(
            [m.buffer_ms(0), m.buffer_ms(1), m.buffer_ms(2)],
            [15, 80, 80]
        );
        m.low_latency(false);
        m.set_channel_buffer(2, BufferMode::Low, true);
        m.render(&mut output, 2);
        assert_eq!(
            [m.buffer_ms(0), m.buffer_ms(1), m.buffer_ms(2)],
            [30, 80, 15]
        );
        // Out of range slots are ignored; a new session follows the switch again.
        m.set_channel_buffer(MAX_MICS, BufferMode::Stable, false);
        assert_eq!(m.channel_buffer_request(MAX_MICS), 0);
        m.peer(1, 10);
        assert_eq!(m.channel_buffer_request(1), 0);
        m.render(&mut output, 2);
        assert_eq!(m.buffer_ms(1), 30);
        assert_eq!(BufferMode::parse("stable"), Some(BufferMode::Stable));
        assert_eq!(BufferMode::parse("fast"), None);
        assert_eq!(serde_json::to_value(BufferMode::Low).unwrap(), "low");
    }
    #[test]
    fn switching_a_playing_channel_to_stable_keeps_the_audio_going() {
        let m = Mixer::new().unwrap();
        m.peer(0, 5);
        let mut seq = 0;
        let mut output = [0f32; 480];
        let mut silent = 0;
        for callback in 0..2000 {
            if callback == 200 {
                m.set_channel_buffer(0, BufferMode::Stable, false);
            }
            if callback == 1400 {
                m.set_channel_buffer(0, BufferMode::Low, false);
            }
            // 240 frames per callback = one packet; a burst of 3 at the start primes 15 ms.
            for _ in 0..if callback == 0 { 3 } else { 1 } {
                assert!(m.push(0, &packet(5, seq)));
                seq += 1;
            }
            m.render(&mut output, 2);
            if callback > 2 {
                silent += output.iter().filter(|x| x.abs() < 0.01).count();
            }
        }
        assert_eq!(silent, 0);
        assert_eq!(m.buffer_ms(0), 15);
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
    #[test]
    fn pop_filter_is_per_mono_channel_and_off_for_a_new_session() {
        // The packets carry a constant (DC) signal: the filter's 90 Hz high-pass removes it,
        // while a channel without the filter plays it unchanged (bit-exact bypass).
        let on = Mixer::new().unwrap();
        let off = Mixer::new().unwrap();
        on.peer(0, 5);
        off.peer(0, 5);
        assert!(!on.channel_pop_filter(0));
        on.set_channel_pop_filter(0, true);
        assert!(on.channel_pop_filter(0) && !on.channel_pop_filter(1));
        on.set_channel_pop_filter(MAX_MICS, true); // ignored
        assert!(!on.channel_pop_filter(MAX_MICS));
        let mut a = [0f32; 480];
        let mut b = [0f32; 480];
        for seq in 0..400 {
            for _ in 0..if seq == 0 { 3 } else { 1 } {
                assert!(on.push(0, &packet(5, seq)));
                assert!(off.push(0, &packet(5, seq)));
            }
            on.render(&mut a, 2);
            off.render(&mut b, 2);
        }
        assert!(
            b.iter().all(|x| *x == 0.25),
            "bypass plays the samples exactly"
        );
        assert!(
            a.iter().all(|x| x.abs() < 0.01),
            "the high-pass removed the DC"
        );
        // A new session in the slot starts with the filter off again.
        on.peer(0, 6);
        assert!(!on.channel_pop_filter(0));
    }
    #[test]
    fn feedback_and_auto_level_are_per_channel_and_off_for_a_new_session() {
        let m = Mixer::new().unwrap();
        m.peer(0, 5);
        m.peer(1, 6);
        // A new session starts with both off (the host turns them on for a microphone).
        assert!(!m.channel_feedback(0) && m.channel_auto_level(0) == AutoLevel::Off);
        m.set_channel_feedback(0, true);
        m.set_channel_auto_level(0, AutoLevel::Medium);
        assert!(m.channel_feedback(0) && !m.channel_feedback(1));
        assert_eq!(m.channel_auto_level(0), AutoLevel::Medium);
        assert_eq!(m.channel_auto_level(1), AutoLevel::Off);
        m.set_channel_auto_level(1, AutoLevel::Light);
        assert_eq!(m.channel_auto_level(1), AutoLevel::Light);
        // Out of range: ignored, reads as off.
        m.set_channel_feedback(MAX_MICS, true);
        m.set_channel_auto_level(MAX_MICS, AutoLevel::Medium);
        assert!(!m.channel_feedback(MAX_MICS));
        assert_eq!(m.channel_auto_level(MAX_MICS), AutoLevel::Off);
        assert_eq!(m.channel_feedback_active(MAX_MICS), 0);
        // The live notch count is readable: no howl was played, so none is in use.
        let mut out = [0f32; 480];
        for seq in 0..50 {
            for _ in 0..if seq == 0 { 3 } else { 1 } {
                assert!(m.push(0, &packet(5, seq)));
            }
            m.render(&mut out, 2);
        }
        assert_eq!(m.channel_feedback_active(0), 0);
        assert_eq!(m.channel_feedback_active(1), 0);
        // A new session in the slot starts with both off again.
        m.peer(0, 7);
        assert!(!m.channel_feedback(0));
        assert_eq!(m.channel_auto_level(0), AutoLevel::Off);
    }
    #[test]
    fn auto_level_parses_and_serializes_lowercase() {
        assert_eq!(AutoLevel::parse("light"), Some(AutoLevel::Light));
        assert_eq!(AutoLevel::parse("medium"), Some(AutoLevel::Medium));
        assert_eq!(AutoLevel::parse("off"), Some(AutoLevel::Off));
        assert_eq!(AutoLevel::parse("Light"), None);
        assert_eq!(AutoLevel::default(), AutoLevel::Light);
        assert_eq!(serde_json::to_value(AutoLevel::Medium).unwrap(), "medium");
        for mode in [AutoLevel::Off, AutoLevel::Light, AutoLevel::Medium] {
            assert_eq!(AutoLevel::from_code(mode.code()), mode);
        }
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
    fn channel_dsp_is_clamped_reported_and_reset_for_a_new_session() {
        let m = Mixer::new().unwrap();
        m.peer(0, 1);
        assert_eq!(m.channel_dsp(0), ChannelDsp::default());
        assert!(m.channel_live(0) && !m.channel_stereo(0));
        assert!(!m.channel_live(1) && !m.channel_live(MAX_MICS));
        m.session(1, 5, true);
        assert!(m.channel_stereo(1));
        m.set_channel_eq(0, 6.0, -20.0);

        m.set_channel_reverb(0, 1.5);
        m.set_channel_echo(0, -0.5);
        m.set_channel_vocal_removal(0, true);
        assert_eq!(
            m.channel_dsp(0),
            ChannelDsp {
                bass: 6.0,
                treble: -12.0,
                reverb: 1.0,
                echo: 0.0,
                vocal_removal: true,
                pitch: 0
            }
        );
        m.set_channel_echo(0, 0.4);
        assert_eq!(m.channel_dsp(0).echo, 0.4);
        m.set_channel_echo(0, f32::NAN);
        assert_eq!(m.channel_dsp(0).echo, 0.4);
        m.set_channel_pitch(0, 4);
        assert_eq!(m.channel_dsp(0).pitch, 4);
        m.set_channel_pitch(0, -9);
        assert_eq!(m.channel_dsp(0).pitch, -MAX_PITCH);
        m.set_channel_eq(0, f32::NAN, f32::INFINITY);
        m.set_channel_reverb(0, f32::NAN);
        assert_eq!(m.channel_dsp(0).bass, 6.0);
        assert_eq!(m.channel_dsp(0).reverb, 1.0);
        // The same session keeps them; the slot's next session starts flat and dry.
        m.peer(0, 1);
        assert_eq!(m.channel_dsp(0).treble, -12.0);
        m.peer(0, 2);
        assert_eq!(m.channel_dsp(0), ChannelDsp::default());
        // Out-of-range slots are ignored.
        m.set_channel_dsp(
            MAX_MICS,
            ChannelDsp {
                bass: 3.0,
                ..ChannelDsp::default()
            },
        );
        assert_eq!(m.channel_dsp(MAX_MICS), ChannelDsp::default());
    }
    /// Centred 1 kHz in a stereo music channel (both sides equal) and in a microphone.
    fn centred_tone(m: &Mixer, from: u32, count: u32) {
        for seq in from..from + count {
            let mut music = stereo(2, seq, 0, 0);
            let mut mic = packet(1, seq);
            for i in 0..240usize {
                let n = (seq as usize * 240 + i) as f32;
                let v = ((n * 2.0 * std::f32::consts::PI * 1000.0 / 48000.0).sin() * 8000.0) as i16;
                music[24 + i * 4..26 + i * 4].copy_from_slice(&v.to_be_bytes());
                music[26 + i * 4..28 + i * 4].copy_from_slice(&v.to_be_bytes());
                mic[24 + i * 2..26 + i * 2].copy_from_slice(&v.to_be_bytes());
            }
            m.push(1, &music);
            m.push(0, &mic);
        }
    }
    #[test]
    fn vocal_removal_cancels_the_centre_of_stereo_music_only() {
        let rms = |output: &[f32]| {
            (output.iter().map(|x| x * x).sum::<f32>() / output.len() as f32).sqrt()
        };
        let m = Mixer::new().unwrap();
        m.peer(0, 1);
        m.session(1, 2, true);
        m.set_channel_muted(0, true);
        let mut output = [0f32; 480];
        let mut seq = 0;
        for _ in 0..20 {
            centred_tone(&m, seq, 1);
            seq += 1;
            m.render(&mut output, 2);
        }
        let music = rms(&output);
        assert!(music > 0.1, "{music}");
        m.set_channel_vocal_removal(1, true);
        for _ in 0..20 {
            centred_tone(&m, seq, 1);
            seq += 1;
            m.render(&mut output, 2);
        }
        assert!(rms(&output) < music * 0.03, "{}", rms(&output));
        // A microphone with the flag set is untouched (mono channels ignore it).
        m.set_channel_vocal_removal(0, true);
        m.set_channel_muted(0, false);
        m.set_channel_muted(1, true);
        for _ in 0..20 {
            centred_tone(&m, seq, 1);
            seq += 1;
            m.render(&mut output, 2);
        }
        assert!(
            (rms(&output) - music).abs() < music * 0.02,
            "{}",
            rms(&output)
        );
    }
    #[test]
    fn lowered_music_goes_down_while_a_microphone_is_heard() {
        let m = Mixer::new().unwrap();
        m.peer(0, 1); // microphone
        m.session(1, 2, false); // music
        m.set_channel_duck(0, DuckRole::Voice);
        assert_eq!(m.channel_duck(1), DuckRole::None);
        assert!(!m.ducking());
        let mut output = [0f32; 480];
        // Music alone: never ducked, even with ducking on.
        m.set_channel_duck(1, DuckRole::Lowered);
        for seq in 0..20 {
            m.push(1, &packet(2, seq));
            m.render(&mut output, 2);
        }
        assert!(!m.ducking());
        // The microphone is heard: the music goes down.
        for seq in 20..60 {
            m.push(0, &packet(1, seq));
            m.push(1, &packet(2, seq));
            m.render(&mut output, 2);
        }
        assert!(m.ducking());
        // A plain microphone never lowers music without "Lower under voices".
        assert!(!m.talking_over());
        // Out-of-range values and slots are ignored; a new session starts at None.
        m.set_channel_duck(MAX_MICS, DuckRole::Lowered);
        assert_eq!(m.channel_duck(MAX_MICS), DuckRole::None);
        m.peer(1, 9);
        assert_eq!(m.channel_duck(1), DuckRole::None);
    }
    #[test]
    fn the_mcs_microphone_lowers_every_music_channel() {
        let m = Mixer::new().unwrap();
        m.peer(0, 1); // the MC
        m.peer(1, 2); // a singer
        m.session(2, 3, false); // music without "Lower under voices"
        m.set_channel_duck(0, DuckRole::Talkover);
        m.set_channel_duck(1, DuckRole::Voice);
        m.set_channel_duck(2, DuckRole::Music);
        assert_eq!(m.channel_duck(0), DuckRole::Talkover);
        assert_eq!(m.channel_duck(2), DuckRole::Music);
        let rms = |output: &[f32]| {
            (output.iter().map(|x| x * x).sum::<f32>() / output.len() as f32).sqrt()
        };
        let mut output = [0f32; 480];
        // Music and a singer: the music stays up.
        for seq in 0..40 {
            m.push(1, &packet(2, seq));
            m.push(2, &packet(3, seq));
            m.render(&mut output, 2);
        }
        assert!(!m.talking_over());
        // The MC talks: talk-over (and the voices' ducking, for Lowered music).
        for seq in 40..80 {
            m.push(0, &packet(1, seq));
            m.push(2, &packet(3, seq));
            m.render(&mut output, 2);
        }
        assert!(m.talking_over() && m.ducking());
        // Music alone (MC role only lowers music; the measurement does not count): back up later.
        let level = |m: &Mixer, output: &mut [f32; 480], from: u32| -> f32 {
            let mut sum = 0.0;
            for seq in from..from + 20 {
                m.push(2, &packet(3, seq));
                m.render(output, 2);
                sum += rms(&output[..]);
            }
            sum / 20.0
        };
        // The MC's last buffered blocks play out first (still held down meanwhile).
        for seq in 80..100 {
            m.push(2, &packet(3, seq));
            m.render(&mut output, 2);
        }
        assert!(m.talking_over());
        let down = level(&m, &mut output, 100);
        // A loud MC (-12 dBFS) takes the detector ~1 s to release, then 600 ms hold and 1.2 s rise.
        for seq in 120..900 {
            m.push(2, &packet(3, seq));
            m.render(&mut output, 2);
        }
        assert!(!m.talking_over());
        let up = level(&m, &mut output, 900);
        assert!(down < up * 0.2, "{down} vs {up}"); // about -18 dB while the MC talks
    }
    /// A KLA1 Opus packet (format 2) carrying the smallest valid CELT frame: a 5 ms fullband
    /// mono TOC byte (config 29) with no frame data, which the decoder plays as silence.
    fn opus_packet(id: u32, seq: u32, channels: u8) -> Vec<u8> {
        let mut b = vec![0u8; 25];
        b[..4].copy_from_slice(b"KLA1");
        b[4..8].copy_from_slice(&id.to_be_bytes());
        b[8..12].copy_from_slice(&seq.to_be_bytes());
        b[12..16].copy_from_slice(&seq.wrapping_mul(240).to_be_bytes());
        b[16..20].copy_from_slice(&48000u32.to_be_bytes());
        b[20..22].copy_from_slice(&240u16.to_be_bytes());
        b[22] = channels;
        b[23] = 2;
        b[24] = (29 << 3) | if channels == 2 { 4 } else { 0 };
        b
    }
    /// Format 3 (0.8.7): the same 5 ms silent frame, with the previous packet's (another one)
    /// attached unless `previous` is false.
    fn opus_red_packet(id: u32, seq: u32, previous: bool) -> Vec<u8> {
        let mut b = opus_packet(id, seq, 1);
        let toc = b[24];
        b[23] = 3;
        b.truncate(24);
        b.extend_from_slice(&[0, 1, toc]);
        if previous {
            b.push(toc);
        }
        b
    }
    #[test]
    fn opus_gaps_are_filled_from_the_next_packet_or_wait_for_resent_ones() {
        let m = Mixer::new().unwrap();
        m.peer(0, 1);
        m.set_channel_buffer(0, BufferMode::Auto, true); // music: the stable buffer (80 ms)
        let mut output = [0f32; 96];
        m.render(&mut output, 2);
        m.set_resend(0, true, true);
        assert!(m.push(0, &opus_red_packet(1, 0, false)));
        assert_eq!(m.channel_format(0), 3);
        // Block 1 lost: block 2 carries it.
        assert!(m.push(0, &opus_red_packet(1, 2, true)));
        assert_eq!(m.channel_link(0), (1, 1, 0));
        assert_eq!(m.resend_request(0), None);
        // Blocks 3 and 4 lost: 5 carries 4 and waits for 3, which is asked for.
        assert!(m.push(0, &opus_red_packet(1, 5, true)));
        let request = m.resend_request(0).expect("a request for 3");
        assert_eq!(u32::from_be_bytes(request[8..12].try_into().unwrap()), 3);
        assert_eq!(u32::from_be_bytes(request[12..16].try_into().unwrap()), 0);
        // Still waiting; then 3 comes again: 3, 4 and 5 play in order.
        assert!(!m.flush(0));
        assert!(m.push(0, &opus_red_packet(1, 3, true)));
        assert_eq!(m.channel_link(0), (3, 3, 0));
        // Blocks 6 and 7 lost and never resent: 8 waits (80 - 30 ms), then goes on.
        assert!(m.push(0, &opus_red_packet(1, 8, true)));
        assert!(!m.flush(0));
        std::thread::sleep(std::time::Duration::from_millis(70));
        assert!(m.flush(0));
        assert!(!m.flush(0));
        // Older senders (no RED): their Opus gaps are never asked for nor waited for.
        m.peer(0, 2);
        m.set_channel_buffer(0, BufferMode::Auto, true);
        m.set_resend(0, true, false);
        assert!(m.push(0, &opus_packet(2, 0, 1)));
        assert!(m.push(0, &opus_packet(2, 3, 1)));
        assert_eq!(m.resend_request(0), None);
        assert!(!m.flush(0));
        assert_eq!(m.channel_link(0), (2, 0, 0));
        m.render(&mut output, 2);
        assert!(output.iter().all(|x| x.is_finite()));
    }
    #[test]
    fn opus_packets_are_decoded_into_the_channel_and_reported() {
        let m = Mixer::new().unwrap();
        m.peer(0, 1);
        assert_eq!(m.channel_format(0), 0);
        assert!(m.push(0, &packet(1, 0)));
        assert_eq!(m.channel_format(0), 1);
        for seq in 1..5 {
            assert!(m.push(0, &opus_packet(1, seq, 1)));
        }
        assert_eq!(m.channel_format(0), 2);
        assert_eq!(m.take_peak(0), 0.0); // silence
                                         // Another session's packets, the wrong channel count or a repeated block: not queued.
        assert!(!m.push(0, &opus_packet(2, 5, 1)));
        assert!(!m.push(0, &opus_packet(1, 5, 2)));
        assert!(!m.push(0, &opus_packet(1, 3, 1)));
        let mut output = [0f32; 480];
        m.render(&mut output, 2);
        assert!(output.iter().all(|x| x.is_finite()));
        assert_eq!(m.channel_missing(0), 0);
        // A new session starts with no format.
        m.peer(0, 3);
        assert_eq!(m.channel_format(0), 0);
    }
    #[test]
    fn echo_send_repeats_after_the_input_ends() {
        // 20 ms of sound, then silence; 200-400 ms later only the echo is left.
        let late = |send: f32| {
            let m = Mixer::new().unwrap();
            m.peer(0, 1);
            m.set_channel_echo(0, send);
            let mut output = [0f32; 480];
            for seq in 0..4 {
                assert!(m.push(0, &packet(1, seq)));
                m.render(&mut output, 2);
            }
            let mut late = 0f32;
            for i in 0..80 {
                m.render(&mut output, 2);
                assert!(output.iter().all(|x| x.is_finite() && x.abs() <= 1.0));
                if i >= 40 {
                    late = late.max(output.iter().fold(0f32, |a, x| a.max(x.abs())));
                }
            }
            late
        };
        let (dry, wet) = (late(0.0), late(1.0));
        assert!(wet > 1e-3 && wet > 10.0 * dry, "{dry} {wet}");
    }
    #[test]
    fn reverb_send_leaves_a_tail_and_eq_changes_the_level() {
        let m = Mixer::new().unwrap();
        m.peer(0, 1);
        m.set_channel_reverb(0, 1.0);
        let mut output = [0f32; 480];
        for seq in 0..4 {
            assert!(m.push(0, &packet(1, seq)));
            m.render(&mut output, 2);
        }
        // Input ends; the playout conceals then fades, the reverb keeps ringing.
        let mut tail = 0f32;
        for _ in 0..40 {
            m.render(&mut output, 2);
        }
        for _ in 0..10 {
            m.render(&mut output, 2);
            tail = tail.max(output.iter().fold(0f32, |a, x| a.max(x.abs())));
        }
        assert!(tail > 1e-4, "{tail}");
        assert!(output.iter().all(|x| x.is_finite() && x.abs() <= 1.0));
        // Bass boost on a DC-like block raises its level (low shelf).
        let m = Mixer::new().unwrap();
        m.peer(0, 1);
        m.set_channel_eq(0, 12.0, 0.0);
        for seq in 0..20 {
            m.push(0, &packet(1, seq));
            m.render(&mut output, 2);
        }
        assert!(output[479] > 0.9, "{}", output[479]);
    }
    /// The PC renders, the "phone" hears the speaker `delay` frames later and sends it back as
    /// slot 0's microphone: the probe must find delay + this channel's playout reserve.
    #[test]
    fn latency_probe_measures_a_simulated_acoustic_loop_through_the_mixer() {
        let m = Mixer::new().unwrap();
        m.peer(0, 9);
        assert_eq!(m.latency().phase, LatencyPhase::Idle);
        assert!(!m.start_latency(MAX_MICS));
        assert!(m.start_latency(0));
        assert!(!m.start_latency(0));
        assert_eq!(m.latency().phase, LatencyPhase::Preparing);
        assert_eq!(m.latency().prepare_left_ms, 5000);
        let delay = 2400; // 50 ms of speaker + air + phone + network
        let mut air = std::collections::VecDeque::from(vec![0f32; delay]);
        let mut output = [0f32; 480];
        let mut seq = 0u32;
        let mut now = 0i64;
        // Prime the playout buffer with silence so the loop runs at its steady reserve.
        for _ in 0..4 {
            m.push(0, &tagged(9, seq, 0));
            seq += 1;
        }
        let mut reserve = 0;
        let mut countdown = u32::MAX;
        let mut progress = 0f32;
        let mut measured = false;
        for _ in 0..4000 {
            m.render(&mut output, 2);
            for frame in output.as_chunks::<2>().0 {
                air.push_back(frame[0]);
            }
            let mut back = packet(9, seq);
            for i in 0..240 {
                let v = (air.pop_front().unwrap() * 0.3 * 32767.0) as i16;
                back[24 + i * 2..26 + i * 2].copy_from_slice(&v.to_be_bytes());
            }
            assert!(m.push(0, &back));
            seq += 1;
            reserve = m.buffer_ms(0);
            now += 5;
            m.analyze_latency(now);
            let state = m.latency();
            match state.phase {
                LatencyPhase::Preparing => {
                    assert!(state.prepare_left_ms <= countdown, "{state:?}");
                    countdown = state.prepare_left_ms;
                }
                LatencyPhase::Measuring => {
                    assert!(state.progress >= progress, "{state:?}");
                    progress = state.progress;
                    measured = true;
                }
                _ => {}
            }
            if matches!(
                m.latency().phase,
                LatencyPhase::Done | LatencyPhase::Failed(_)
            ) {
                break;
            }
        }
        let result = m.latency();
        assert_eq!(result.phase, LatencyPhase::Done, "{result:?}");
        assert_eq!(result.slot, 0);
        assert!(measured && countdown < 100 && progress > 0.99);
        assert_eq!(result.detections, 8);
        assert!(result.confidence > 0.5, "{result:?}");
        // delay + the 5 ms packet just rendered + what waits in this slot's playout buffer,
        // which never exceeds its reserve target (the exact loop is simulated in
        // tests/latency_probe_test.cpp).
        let least = delay as f32 / 48.0 + 5.0;
        let most = least + reserve as f32;
        assert!(
            result.ms >= least - 1.0 && result.ms <= most + 1.0,
            "{result:?} expected {least}..{most}"
        );
        // Done: another measurement may start; an empty slot fails at once.
        assert!(m.start_latency(3));
        m.render(&mut output, 2);
        assert_eq!(
            m.latency().phase,
            LatencyPhase::Failed(LatencyFailure::ChannelGone)
        );
    }
    #[test]
    fn latency_cancel_returns_to_idle_and_allows_a_new_measurement() {
        let m = Mixer::new().unwrap();
        m.peer(0, 9);
        assert!(!m.cancel_latency());
        let mut output = [0f32; 480];
        assert!(m.start_latency(0));
        for _ in 0..10 {
            m.render(&mut output, 2);
        }
        assert_eq!(m.latency().phase, LatencyPhase::Preparing);
        assert!(m.latency().prepare_left_ms < 5000);
        assert!(m.cancel_latency());
        assert_eq!(m.latency().phase, LatencyPhase::Idle);
        assert!(!m.cancel_latency());
        m.render(&mut output, 2);
        assert!(m.start_latency(0));
        assert_eq!(m.latency().phase, LatencyPhase::Preparing);
    }
    /// Stereo 440 Hz music shifted +6 semitones comes out at ~622 Hz on both sides; back at 0
    /// it plays in the original key.
    #[test]
    fn pitch_shift_changes_the_key_of_a_music_channel() {
        let m = Mixer::new().unwrap();
        m.session(0, 2, true);
        m.set_channel_pitch(0, 6);
        let tone = |seq: u32| {
            let mut b = stereo(2, seq, 0, 0);
            for i in 0..240usize {
                let n = (seq as usize * 240 + i) as f32;
                let v = ((n * 2.0 * std::f32::consts::PI * 440.0 / 48000.0).sin() * 8000.0) as i16;
                b[24 + i * 4..26 + i * 4].copy_from_slice(&v.to_be_bytes());
                b[26 + i * 4..28 + i * 4].copy_from_slice(&v.to_be_bytes());
            }
            b
        };
        let mut output = [0f32; 480];
        let mut left = Vec::new();
        for seq in 0..400u32 {
            assert!(m.push(0, &tone(seq)));
            m.render(&mut output, 2);
            if seq >= 100 {
                for frame in output.as_chunks::<2>().0 {
                    assert_eq!(frame[0], frame[1]);
                    left.push(frame[0]);
                }
            }
        }
        let frequency = |x: &[f32]| {
            let crossings: Vec<f64> = x
                .windows(2)
                .enumerate()
                .filter(|(_, w)| w[0] < 0.0 && w[1] >= 0.0)
                .map(|(i, w)| i as f64 + f64::from(w[0] / (w[0] - w[1])))
                .collect();
            (crossings.len() - 1) as f64 * 48000.0 / (crossings.last().unwrap() - crossings[0])
        };
        let hz = frequency(&left);
        assert!((hz / (440.0 * 2f64.sqrt()) - 1.0).abs() < 0.01, "{hz} Hz");
        assert_eq!(m.channel_dsp(0).pitch, 6);
        // Back to 0 (crossfade, then bypass): the original key.
        m.set_channel_pitch(0, 0);
        left.clear();
        for seq in 400..600u32 {
            m.push(0, &tone(seq));
            m.render(&mut output, 2);
            if seq >= 420 {
                left.extend(output.as_chunks::<2>().0.iter().map(|f| f[0]));
            }
        }
        let hz = frequency(&left);
        assert!((hz / 440.0 - 1.0).abs() < 0.005, "{hz} Hz");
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
