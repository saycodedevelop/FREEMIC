use crate::protocol::MAX_MICS;
use std::ffi::c_void;
use std::ptr::NonNull;
extern "C" {
    fn kl_desktop_capacity() -> u32;
    fn kl_desktop_new() -> *mut c_void;
    fn kl_desktop_free(p: *mut c_void);
    fn kl_desktop_peer(p: *mut c_void, slot: u32, id: u32);
    fn kl_desktop_gain(p: *mut c_void, gain: f32);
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
    pub fn peer(&self, slot: usize, id: u32) {
        unsafe { kl_desktop_peer(self.0.as_ptr(), slot as u32, id) }
    }
    pub fn gain(&self, gain: f32) {
        unsafe { kl_desktop_gain(self.0.as_ptr(), gain) }
    }
    // Only the network worker calls push.
    pub fn push(&self, slot: usize, bytes: &[u8]) -> bool {
        unsafe { kl_desktop_push(self.0.as_ptr(), slot as u32, bytes.as_ptr(), bytes.len()) }
    }
    // Only the audio callback calls render.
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
        for seq in 0..12 {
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
    fn network_queue_is_bounded() {
        let m = Mixer::new().unwrap();
        m.peer(0, 1);
        for seq in 0..256 {
            assert!(m.push(0, &packet(1, seq)));
        }
        assert!(!m.push(0, &packet(1, 256)));
    }
}
