#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod about;
mod audio;
mod browser_audio;
mod codec;
mod desktop_window;
mod devices;
mod discovery;
mod host;
mod hotspot;
mod link;
mod mixer;
mod protocol;
mod recording;
mod relay;
mod secure;
mod sync;
mod update;
mod web_mic;
use std::sync::{Arc, Mutex};
use tauri::Manager;
#[derive(Default)]
struct AppState {
    runtime: Mutex<Option<host::Runtime>>,
    status: Arc<Mutex<host::Status>>,
    gain: Mutex<f32>,
    low_latency: Mutex<bool>,
    /// Audio transport (Auto / Lowest latency / Save Wi-Fi) and music quality, shared with the host worker.
    transport: Arc<Mutex<codec::TransportSettings>>,
    muted: Mutex<bool>,
    /// Per-device memory (devices.json in the app data directory), loaded in `setup`.
    devices: Arc<Mutex<devices::DeviceMemory>>,
    /// Devices refused for a while after "Disconnect > Block N s": in memory only, kept across
    /// host restarts (docs/MIXER.md "Disconnect and ban").
    cooldowns: Arc<Mutex<protocol::Cooldowns>>,
    tray: desktop_window::TrayState,
    update: update::UpdateState,
    /// Built-in Wi-Fi actor (docs/HOTSPOT.md), started in `setup`.
    hotspot: std::sync::OnceLock<hotspot::Handle>,
}
fn dashboard(window: &tauri::WebviewWindow) -> Result<(), String> {
    if window.label() == "main" {
        Ok(())
    } else {
        Err("Only the local dashboard can control the host".into())
    }
}
#[tauri::command]
fn desktop_info(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    state: tauri::State<AppState>,
) -> Result<serde_json::Value, String> {
    dashboard(&window)?;
    Ok(serde_json::json!({
        "version": app.package_info().version.to_string(),
        "maxMicrophones": protocol::MAX_MICS,
        // Not saved between launches: microphones are audible after restarting the app,
        // but a reloaded dashboard shows the mute that is still applied.
        "micMuted": *state.muted.lock().unwrap(),
    }))
}
#[tauri::command]
fn changelog(window: tauri::WebviewWindow) -> Result<&'static str, String> {
    dashboard(&window)?;
    Ok(about::CHANGELOG)
}
#[tauri::command]
fn open_link(window: tauri::WebviewWindow, key: String) -> Result<(), String> {
    dashboard(&window)?;
    about::open(&key)
}
/// Tray menu labels in the dashboard's language.
#[tauri::command]
fn configure_tray(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    language: String,
) -> Result<(), String> {
    dashboard(&window)?;
    desktop_window::set_language(&app, &language)
}
/// Title bar "–": minimizes to the taskbar.
#[tauri::command]
fn minimize_window(window: tauri::WebviewWindow) -> Result<(), String> {
    dashboard(&window)?;
    window.minimize().map_err(|e| e.to_string())
}
/// Title bar maximize/restore; returns whether the window is maximized now.
#[tauri::command]
fn toggle_maximize(window: tauri::WebviewWindow) -> Result<bool, String> {
    dashboard(&window)?;
    let maximized = window.is_maximized().map_err(|e| e.to_string())?;
    if maximized {
        window.unmaximize()
    } else {
        window.maximize()
    }
    .map_err(|e| e.to_string())?;
    Ok(!maximized)
}
#[tauri::command]
fn window_maximized(window: tauri::WebviewWindow) -> Result<bool, String> {
    dashboard(&window)?;
    window.is_maximized().map_err(|e| e.to_string())
}
/// Title bar "Hide to tray": the window hides and receiving keeps running; the tray icon
/// (or opening KaraokeLink again) shows it.
#[tauri::command]
fn hide_to_tray(window: tauri::WebviewWindow) -> Result<(), String> {
    dashboard(&window)?;
    window.hide().map_err(|e| e.to_string())
}
/// Title bar "×" (after the dashboard's confirmation when needed): quits the app.
#[tauri::command]
fn quit_app(window: tauri::WebviewWindow, app: tauri::AppHandle) -> Result<(), String> {
    dashboard(&window)?;
    desktop_window::quit(&app);
    Ok(())
}
#[tauri::command]
fn host_status(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
) -> Result<host::Status, String> {
    dashboard(&window)?;
    let mut status = state.status.lock().unwrap().clone();
    status.cooldowns = state
        .cooldowns
        .lock()
        .unwrap()
        .list(std::time::Instant::now());
    Ok(status)
}
#[tauri::command]
async fn start_host(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, AppState>,
    output_id: Option<String>,
) -> Result<(), String> {
    dashboard(&window)?;
    let mut runtime = state.runtime.lock().unwrap();
    if state.status.lock().unwrap().running {
        return Ok(());
    }
    *runtime = None;
    let gain = *state.gain.lock().unwrap();
    let low_latency = *state.low_latency.lock().unwrap();
    let muted = *state.muted.lock().unwrap();
    *runtime = Some(host::start(
        state.status.clone(),
        gain,
        low_latency,
        muted,
        output_id.unwrap_or_default(),
        state.devices.clone(),
        state.cooldowns.clone(),
        state.transport.clone(),
    )?);
    Ok(())
}
#[tauri::command]
async fn stop_host(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    dashboard(&window)?;
    *state.runtime.lock().unwrap() = None;
    Ok(())
}
#[tauri::command]
async fn list_outputs(window: tauri::WebviewWindow) -> Result<Vec<audio::DeviceOption>, String> {
    dashboard(&window)?;
    audio::list_outputs()
}
#[tauri::command]
async fn select_output(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, AppState>,
    output_id: String,
) -> Result<(), String> {
    dashboard(&window)?;
    let runtime = state.runtime.lock().unwrap();
    runtime
        .as_ref()
        .ok_or("HOST_STOPPED|")?
        .select_output(output_id)
}
#[tauri::command]
fn set_gain(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    gain: f32,
) -> Result<(), String> {
    dashboard(&window)?;
    if !gain.is_finite() || !(0.0..=2.0).contains(&gain) {
        return Err("Gain must be between 0 and 2".into());
    }
    *state.gain.lock().unwrap() = gain;
    if let Some(runtime) = state.runtime.lock().unwrap().as_ref() {
        runtime.mixer.gain(gain);
    }
    Ok(())
}
/// Low-latency playout (default) or the stable 30 ms profile if audio crackles.
/// Applied live; remembered for later Host starts and kept across output changes.
#[tauri::command]
fn set_low_latency(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    enabled: bool,
) -> Result<(), String> {
    dashboard(&window)?;
    *state.low_latency.lock().unwrap() = enabled;
    if let Some(runtime) = state.runtime.lock().unwrap().as_ref() {
        runtime.mixer.low_latency(enabled);
    }
    Ok(())
}
/// Audio transport (0.8.3, docs/PROTOCOL.md "CODECS / CODEC"): `mode` "auto" (PCM; a channel
/// with frequent dropouts switches to Opus), "low" (PCM for everyone) or "save" (Opus 10 ms for
/// every sender that can), and `quality` "standard" or "high" (Opus bitrate of music). Applied
/// live by the host worker; the dashboard remembers it and sends it at startup.
#[tauri::command]
fn set_transport(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    mode: String,
    quality: String,
) -> Result<(), String> {
    dashboard(&window)?;
    let mode = codec::TransportMode::parse(&mode).ok_or("Transport must be auto, low or save")?;
    let quality = codec::MusicQuality::parse(&quality).ok_or("Quality must be standard or high")?;
    *state.transport.lock().unwrap() = codec::TransportSettings { mode, quality };
    Ok(())
}
/// Master mute of every microphone on the PC output; nobody is disconnected.
/// Applied live and kept across Host restarts and output changes for this app session.
#[tauri::command]
fn set_mic_muted(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    muted: bool,
) -> Result<(), String> {
    dashboard(&window)?;
    *state.muted.lock().unwrap() = muted;
    if let Some(runtime) = state.runtime.lock().unwrap().as_ref() {
        runtime.mixer.mute(muted);
    }
    Ok(())
}
/// Checks a 1-based mixer slot from the dashboard and returns the 0-based index.
fn channel_index(slot: usize) -> Result<usize, String> {
    if (1..=protocol::MAX_MICS).contains(&slot) {
        Ok(slot - 1)
    } else {
        Err(format!("Slot must be between 1 and {}", protocol::MAX_MICS))
    }
}
/// Runs `apply` on the live host for a checked 1-based slot, then remembers the channel's
/// settings for its device (when it sent HELLO).
fn with_channel(
    state: &AppState,
    slot: usize,
    apply: impl FnOnce(&host::Runtime, usize) -> Result<(), String>,
) -> Result<(), String> {
    let index = channel_index(slot)?;
    let runtime = state.runtime.lock().unwrap();
    let runtime = runtime.as_ref().ok_or("HOST_STOPPED|")?;
    apply(runtime, index)?;
    runtime.remember(index);
    Ok(())
}
fn check_gain(gain: f32) -> Result<(), String> {
    if !gain.is_finite() || !(0.0..=2.0).contains(&gain) {
        return Err("Gain must be between 0 and 2".into());
    }
    Ok(())
}
fn check_eq(bass: f32, treble: f32) -> Result<(), String> {
    let range = -mixer::MAX_EQ_DB..=mixer::MAX_EQ_DB;
    if !bass.is_finite()
        || !treble.is_finite()
        || !range.contains(&bass)
        || !range.contains(&treble)
    {
        return Err("Bass and treble must be between -12 and 12 dB".into());
    }
    Ok(())
}
fn check_send(send: f32) -> Result<(), String> {
    if !send.is_finite() || !(0.0..=1.0).contains(&send) {
        return Err("Reverb send must be between 0 and 1".into());
    }
    Ok(())
}
fn check_pitch(semitones: i32) -> Result<(), String> {
    if !(-mixer::MAX_PITCH..=mixer::MAX_PITCH).contains(&semitones) {
        return Err("Pitch must be between -6 and 6 semitones".into());
    }
    Ok(())
}
/// Longest `set_channel_name` argument accepted before cleaning (the result keeps 32 chars).
const MAX_NAME_INPUT: usize = 256;
fn check_name(name: Option<&str>) -> Result<(), String> {
    if name.is_some_and(|n| n.len() > MAX_NAME_INPUT) {
        return Err("Name is too long".into());
    }
    Ok(())
}
/// Fader of one channel (1-based `slot` from `host_status().peers`), 0..2. Applied live;
/// resets to 1 when the slot is taken by a new session, unless that device is remembered.
#[tauri::command]
fn set_channel_gain(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
    gain: f32,
) -> Result<(), String> {
    dashboard(&window)?;
    check_gain(gain)?;
    with_channel(&state, slot, |runtime, index| {
        runtime.mixer.set_channel_gain(index, gain);
        Ok(())
    })
}
/// Bass and treble shelves of one channel in dB (-12..12, 0 = flat; half-gain points 120 Hz
/// and 6 kHz). Smoothed live; remembered for the device.
#[tauri::command]
fn set_channel_eq(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
    bass: f32,
    treble: f32,
) -> Result<(), String> {
    dashboard(&window)?;
    check_eq(bass, treble)?;
    with_channel(&state, slot, |runtime, index| {
        runtime.mixer.set_channel_eq(index, bass, treble);
        Ok(())
    })
}
/// Send of one channel (0..1) into the shared master reverb; remembered for the device.
#[tauri::command]
fn set_channel_reverb(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
    send: f32,
) -> Result<(), String> {
    dashboard(&window)?;
    check_send(send)?;
    with_channel(&state, slot, |runtime, index| {
        runtime.mixer.set_channel_reverb(index, send);
        Ok(())
    })
}
/// Send of a microphone channel (0..1) into the shared karaoke echo; remembered for the device.
/// "NOT_MIC|" for a music channel or an empty slot (echo is for voices).
#[tauri::command]
fn set_channel_echo(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
    send: f32,
) -> Result<(), String> {
    dashboard(&window)?;
    check_send(send)?;
    with_channel(&state, slot, |runtime, index| {
        host::require_mic(&runtime.mixer, &runtime.channels.lock().unwrap(), index)?;
        runtime.mixer.set_channel_echo(index, send);
        Ok(())
    })
}
/// Karaoke vocal removal of a stereo music channel ("NOT_STEREO|" for mono channels and
/// empty slots when enabling; disabling always succeeds). Remembered for the device.
#[tauri::command]
fn set_channel_vocal_removal(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
    enabled: bool,
) -> Result<(), String> {
    dashboard(&window)?;
    with_channel(&state, slot, |runtime, index| {
        if enabled && !runtime.mixer.channel_stereo(index) {
            return Err("NOT_STEREO|".into());
        }
        runtime.mixer.set_channel_vocal_removal(index, enabled);
        Ok(())
    })
}
/// Key change of a music channel in semitones (-6..6, 0 = original key; tempo unchanged). A
/// shifted channel plays 12..35 ms later. "NOT_MUSIC|" for microphones and empty slots (except
/// 0, which always succeeds). Remembered for the device.
#[tauri::command]
fn set_channel_pitch(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
    semitones: i32,
) -> Result<(), String> {
    dashboard(&window)?;
    check_pitch(semitones)?;
    with_channel(&state, slot, |runtime, index| {
        let music =
            runtime.mixer.channel_live(index) && runtime.channels.lock().unwrap().is_music(index);
        if semitones != 0 && !music {
            return Err("NOT_MUSIC|".into());
        }
        runtime.mixer.set_channel_pitch(index, semitones);
        Ok(())
    })
}
/// Playout buffer mode of one channel: "auto" (microphones follow the Low latency switch, music
/// is stable), "low" (15 ms minimum) or "stable" (80 ms minimum, no dropouts on weak Wi-Fi).
/// Applied live without a gap; remembered for the device (as a microphone and as a music sender).
#[tauri::command]
fn set_channel_buffer(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
    mode: String,
) -> Result<(), String> {
    dashboard(&window)?;
    let mode = check_buffer_mode(&mode)?;
    with_channel(&state, slot, |runtime, index| {
        runtime
            .channels
            .lock()
            .unwrap()
            .set_buffer_mode(index, mode, &runtime.mixer);
        Ok(())
    })
}
/// Pop & wind filter of a microphone channel (90 Hz high-pass, plosive suppressor, soft clip;
/// on by default). "NOT_MIC|" for a music channel or an empty slot. Remembered for the device
/// as a microphone.
#[tauri::command]
fn set_channel_pop_filter(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
    enabled: bool,
) -> Result<(), String> {
    dashboard(&window)?;
    with_channel(&state, slot, |runtime, index| {
        host::require_mic(&runtime.mixer, &runtime.channels.lock().unwrap(), index)?;
        runtime.mixer.set_channel_pop_filter(index, enabled);
        Ok(())
    })
}
/// "Lower under voices" of a music channel (0.8): turned down by 10 dB while a microphone is
/// heard. "NOT_MUSIC|" for a microphone or an empty slot. Remembered for the device as music.
#[tauri::command]
fn set_channel_duck(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
    enabled: bool,
) -> Result<(), String> {
    dashboard(&window)?;
    with_channel(&state, slot, |runtime, index| {
        host::require_music(&runtime.mixer, &runtime.channels.lock().unwrap(), index)?;
        runtime.mixer.set_channel_duck(
            index,
            if enabled {
                mixer::DuckRole::Lowered
            } else {
                mixer::DuckRole::Music
            },
        );
        Ok(())
    })
}
/// The MC's microphone (talk-over, 0.8.8): while it talks, every music channel goes down by
/// 18 dB. "NOT_MIC|" for a music channel or an empty slot. Remembered for the device as a
/// microphone; `host_status` reports `talkingOver` while the music is down.
#[tauri::command]
fn set_channel_talkover(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
    enabled: bool,
) -> Result<(), String> {
    dashboard(&window)?;
    with_channel(&state, slot, |runtime, index| {
        host::require_mic(&runtime.mixer, &runtime.channels.lock().unwrap(), index)?;
        runtime.mixer.set_channel_duck(
            index,
            if enabled {
                mixer::DuckRole::Talkover
            } else {
                mixer::DuckRole::Voice
            },
        );
        Ok(())
    })
}
/// Feedback suppression of a microphone channel (finds a howl and puts narrow notches on its
/// frequency; on by default). "NOT_MIC|" for a music channel or an empty slot. Remembered for the
/// device as a microphone. `host_status` reports the notches in use as `feedbackActive`.
#[tauri::command]
fn set_channel_feedback(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
    enabled: bool,
) -> Result<(), String> {
    dashboard(&window)?;
    with_channel(&state, slot, |runtime, index| {
        host::require_mic(&runtime.mixer, &runtime.channels.lock().unwrap(), index)?;
        runtime.mixer.set_channel_feedback(index, enabled);
        Ok(())
    })
}
/// Auto level of a microphone channel: "off", "light" (default) or "medium". "NOT_MIC|" for a
/// music channel or an empty slot. Remembered for the device as a microphone.
#[tauri::command]
fn set_channel_autolevel(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
    mode: String,
) -> Result<(), String> {
    dashboard(&window)?;
    let mode = check_auto_level(&mode)?;
    with_channel(&state, slot, |runtime, index| {
        host::require_mic(&runtime.mixer, &runtime.channels.lock().unwrap(), index)?;
        runtime.mixer.set_channel_auto_level(index, mode);
        Ok(())
    })
}
fn check_auto_level(mode: &str) -> Result<mixer::AutoLevel, String> {
    mixer::AutoLevel::parse(mode).ok_or_else(|| "Auto level must be off, light or medium".into())
}
fn check_buffer_mode(mode: &str) -> Result<mixer::BufferMode, String> {
    mixer::BufferMode::parse(mode).ok_or_else(|| "Buffer mode must be auto, low or stable".into())
}
/// `<Music>\KaraokeLink`: the user's Music known folder (normally %USERPROFILE%\Music).
fn recordings_folder(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    let music = app
        .path()
        .audio_dir()
        .ok()
        .or_else(|| {
            std::env::var_os("USERPROFILE").map(|home| std::path::Path::new(&home).join("Music"))
        })
        .ok_or("RECORDING_FAILED|No Music folder")?;
    Ok(recording::folder(&music))
}
/// Starts recording the final mix (what the speaker plays) to
/// `<Music>\KaraokeLink\KaraokeLink-YYYYMMDD-HHMMSS.m4a` and returns the file name (the running
/// take's name when already recording). Progress in `host_status().recording`. Errors:
/// "HOST_STOPPED|", "DISK_FULL|", "RECORDING_FAILED|<reason>".
#[tauri::command]
async fn start_recording(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<String, String> {
    dashboard(&window)?;
    let folder = recordings_folder(&app)?;
    let runtime = state.runtime.lock().unwrap();
    let runtime = runtime.as_ref().ok_or("HOST_STOPPED|")?;
    let mut recorder = runtime.recorder.lock().unwrap();
    let result = recorder.start(
        runtime.mixer.clone(),
        &folder,
        recording::local_time(),
        recording::platform_sink(),
    );
    state.status.lock().unwrap().recording = recorder.info();
    result
}
/// Ends the current take and finalizes its file (nothing happens when not recording).
#[tauri::command]
async fn stop_recording(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, AppState>,
) -> Result<(), String> {
    dashboard(&window)?;
    let runtime = state.runtime.lock().unwrap();
    if let Some(runtime) = runtime.as_ref() {
        let mut recorder = runtime.recorder.lock().unwrap();
        recorder.stop();
        state.status.lock().unwrap().recording = recorder.info();
    }
    Ok(())
}
/// Opens the recordings folder in Explorer (created when missing).
#[tauri::command]
fn open_recordings_folder(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
) -> Result<(), String> {
    dashboard(&window)?;
    let folder = recordings_folder(&app)?;
    std::fs::create_dir_all(&folder).map_err(|e| format!("RECORDING_FAILED|{e}"))?;
    let program = if cfg!(windows) {
        "explorer.exe"
    } else {
        "xdg-open"
    };
    let mut child = std::process::Command::new(program)
        .arg(&folder)
        .spawn()
        .map_err(|e| format!("LINK_FAILED|{e}"))?;
    // Explorer exits with a non-zero code even on success, so only reap the process.
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}
/// Custom channel name (cleaned, at most 32 characters); `null` or blank restores the name
/// the sender announced. Remembered for the device.
#[tauri::command]
fn set_channel_name(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
    name: Option<String>,
) -> Result<(), String> {
    dashboard(&window)?;
    check_name(name.as_deref())?;
    with_channel(&state, slot, |runtime, index| {
        runtime
            .channels
            .lock()
            .unwrap()
            .set_custom_name(index, name.as_deref());
        Ok(())
    })
}
/// Channel back to the defaults (fader 1, flat EQ, no reverb or echo, vocals kept, original key, auto
/// buffer, pop filter and feedback suppression on and auto level light for a microphone, sender's
/// name; mute unchanged) and its device forgotten.
#[tauri::command]
fn reset_channel(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
) -> Result<(), String> {
    dashboard(&window)?;
    let index = channel_index(slot)?;
    let runtime = state.runtime.lock().unwrap();
    let runtime = runtime.as_ref().ok_or("HOST_STOPPED|")?;
    let mut table = runtime.channels.lock().unwrap();
    table.reset(index, &runtime.mixer, &mut runtime.devices.lock().unwrap());
    Ok(())
}
/// Forgets a remembered device (`deviceId` from `peers[]` or `remembered_devices`). A
/// connected channel keeps its current settings for this session.
#[tauri::command]
fn forget_device(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    device_id: String,
) -> Result<bool, String> {
    dashboard(&window)?;
    Ok(state.devices.lock().unwrap().forget(&device_id))
}
/// Remembered devices, most recently used first (at most 64).
#[tauri::command]
fn remembered_devices(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
) -> Result<Vec<devices::RememberedDevice>, String> {
    dashboard(&window)?;
    Ok(state.devices.lock().unwrap().list())
}
/// Starts a round-trip latency measurement of one channel: a 5 s preparation countdown (the
/// channel is muted, the user brings the phone to the speaker), then about 9.5 s of test
/// sweeps; progress and result in `host_status().latency`. "CHANNEL_EMPTY|" for an empty slot,
/// "LATENCY_BUSY|" while one runs.
#[tauri::command]
fn measure_latency(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
) -> Result<(), String> {
    dashboard(&window)?;
    let index = channel_index(slot)?;
    let runtime = state.runtime.lock().unwrap();
    let runtime = runtime.as_ref().ok_or("HOST_STOPPED|")?;
    if !runtime.mixer.channel_live(index) {
        return Err("CHANNEL_EMPTY|".into());
    }
    if !runtime.mixer.start_latency(index) {
        return Err("LATENCY_BUSY|".into());
    }
    // Visible to the next host_status poll without waiting for the worker's refresh.
    state.status.lock().unwrap().latency = host::latency_info(&runtime.mixer);
    Ok(())
}
/// Stops a running latency measurement (`host_status().latency` becomes null and the channel
/// fades back in). Nothing happens when none runs.
#[tauri::command]
fn cancel_latency(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
) -> Result<(), String> {
    dashboard(&window)?;
    let runtime = state.runtime.lock().unwrap();
    let runtime = runtime.as_ref().ok_or("HOST_STOPPED|")?;
    runtime.mixer.cancel_latency();
    state.status.lock().unwrap().latency = host::latency_info(&runtime.mixer);
    Ok(())
}
/// Mute of one channel (1-based `slot`); the sender stays connected. Resets to unmuted
/// when the slot is taken by a new session. Independent of the master mute. Shared with a
/// sender that supports it (docs/PROTOCOL.md "MUTE / MUTED"): muting here mutes the phone too.
#[tauri::command]
fn set_channel_muted(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
    muted: bool,
) -> Result<(), String> {
    dashboard(&window)?;
    let index = channel_index(slot)?;
    let runtime = state.runtime.lock().unwrap();
    runtime
        .as_ref()
        .ok_or("HOST_STOPPED|")?
        .set_channel_muted(index, muted);
    Ok(())
}
/// Disconnects a channel (1-based `slot`): the sender is removed at once and its slot freed; for
/// `seconds` (0..3600; 0 = may rejoin at once) the device is refused (by device key and IPv4).
/// "CHANNEL_EMPTY|" for an empty slot.
#[tauri::command]
fn disconnect_channel(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
    seconds: u32,
) -> Result<(), String> {
    dashboard(&window)?;
    check_block(seconds)?;
    let index = channel_index(slot)?;
    let runtime = state.runtime.lock().unwrap();
    runtime
        .as_ref()
        .ok_or("HOST_STOPPED|")?
        .disconnect(index, seconds)
}
fn check_block(seconds: u32) -> Result<(), String> {
    if seconds > protocol::MAX_BLOCK_SECONDS {
        return Err("Block must be between 0 and 3600 seconds".into());
    }
    Ok(())
}
/// "Allow back now": ends a cooldown (`host_status().cooldowns[].id`) early. False when it had
/// already ended. Works while the host is stopped too.
#[tauri::command]
fn allow_back(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    id: u32,
) -> Result<bool, String> {
    dashboard(&window)?;
    Ok(state.cooldowns.lock().unwrap().cancel(id))
}
/// Bans or unbans a device (`deviceId` from `peers[]` or `remembered_devices`): a banned device
/// may connect but is never played and its requests are ignored. Remembered in devices.json;
/// applied to a connected channel at once. "NO_DEVICE|" for a malformed key.
#[tauri::command]
fn set_device_banned(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    device_id: String,
    banned: bool,
) -> Result<(), String> {
    dashboard(&window)?;
    check_device_key(&device_id)?;
    let mut memory = state.devices.lock().unwrap();
    memory.set_banned(&device_id, banned);
    // Written at once: a ban must survive a crash right after it.
    memory.flush()
}
fn check_device_key(key: &str) -> Result<(), String> {
    if key.len() == devices::KEY_CHARS && key.bytes().all(|b| b.is_ascii_hexdigit()) {
        Ok(())
    } else {
        Err("NO_DEVICE|".into())
    }
}
fn hotspot_handle(state: &AppState) -> Result<&hotspot::Handle, String> {
    state
        .hotspot
        .get()
        .ok_or_else(|| "HOTSPOT_FAILED|not ready".to_owned())
}
/// Stops the built-in Wi-Fi when the app exits (tray Quit, closed window).
fn shutdown_hotspot(app: &tauri::AppHandle) {
    if let Some(handle) = app.state::<AppState>().hotspot.get() {
        handle.shutdown();
    }
}
/// Built-in Wi-Fi: state, remembered settings, clients, address and the Wi-Fi QR.
#[tauri::command]
fn hotspot_status(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
) -> Result<hotspot::Status, String> {
    dashboard(&window)?;
    Ok(hotspot_handle(&state)?.status())
}
/// Remembers the settings and starts the PC's own Wi-Fi: the Windows Mobile hotspot when this
/// PC's internet connection can be shared, else Wi-Fi Direct without internet; `mode` forces one
/// (the dialog's fallback buttons). Errors: "HOTSPOT_INVALID|ssid|password",
/// "HOTSPOT_UNSUPPORTED|<reason>" (also "HOTSPOT_UNSUPPORTED|wifi-direct"),
/// "NO_INTERNET_PROFILE|", "WIFI_OFF|", "HOTSPOT_FAILED|<detail>".
#[tauri::command]
async fn hotspot_start(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    ssid: String,
    password: String,
    band: Option<hotspot::Band>,
    mode: Option<hotspot::Mode>,
) -> Result<(), String> {
    dashboard(&window)?;
    tauri::async_runtime::spawn_blocking(move || {
        hotspot_handle(&app.state::<AppState>())?.start(
            mode,
            &ssid,
            &password,
            band.unwrap_or_default(),
        )
    })
    .await
    .map_err(|e| format!("HOTSPOT_FAILED|{e}"))?
}
#[tauri::command]
async fn hotspot_stop(window: tauri::WebviewWindow, app: tauri::AppHandle) -> Result<(), String> {
    dashboard(&window)?;
    tauri::async_runtime::spawn_blocking(move || {
        hotspot_handle(&app.state::<AppState>()).map(hotspot::Handle::stop)
    })
    .await
    .map_err(|e| format!("HOTSPOT_FAILED|{e}"))?
}
/// Opens the Windows firewall "Allowed apps" page (to allow KaraokeLink on Public networks).
#[tauri::command]
fn hotspot_open_firewall(window: tauri::WebviewWindow) -> Result<(), String> {
    dashboard(&window)?;
    hotspot::open_firewall_settings()
}
/// Checks the signed release manifest for a newer version (see src/update.rs).
#[tauri::command]
async fn check_update(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<update::UpdateInfo, String> {
    dashboard(&window)?;
    let handle = app.clone();
    update::check(&app, &state.update, move || {
        // The installer replaces the running EXE: release audio devices and ports first.
        // Senders reconnect to the restarted host on their own.
        *handle.state::<AppState>().runtime.lock().unwrap() = None;
        if let Some(hotspot) = handle.state::<AppState>().hotspot.get() {
            hotspot.stop();
        }
    })
    .await
}
/// Downloads, verifies and installs the update found by `check_update`, reporting progress.
#[tauri::command]
async fn install_update(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    on_event: tauri::ipc::Channel<update::UpdateEvent>,
) -> Result<(), String> {
    dashboard(&window)?;
    update::install(&app, &state.update, on_event).await
}
fn main() {
    tauri::Builder::default()
        // Must be the first plugin: a second launch focuses the running window
        // (including one hidden in the tray) instead of starting another host.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            desktop_window::show(app);
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(AppState {
            gain: Mutex::new(1.0),
            low_latency: Mutex::new(true),
            transport: Arc::default(),
            ..AppState::default()
        })
        .setup(|app| {
            if let Ok(directory) = app.path().app_data_dir() {
                let memory = devices::DeviceMemory::load(directory.join("devices.json"));
                *app.state::<AppState>().devices.lock().unwrap() = memory;
            }
            // Stops a Mobile hotspot a crashed launch left running (no automatic restart).
            let path = app
                .path()
                .app_data_dir()
                .ok()
                .map(|directory| directory.join("hotspot.json"));
            let _ = app
                .state::<AppState>()
                .hotspot
                .set(hotspot::spawn(path, hotspot::platform));
            desktop_window::setup(app)
        })
        .invoke_handler(tauri::generate_handler![
            host_status,
            desktop_info,
            changelog,
            open_link,
            configure_tray,
            minimize_window,
            toggle_maximize,
            window_maximized,
            hide_to_tray,
            quit_app,
            list_outputs,
            select_output,
            start_host,
            stop_host,
            set_gain,
            set_low_latency,
            set_transport,
            set_mic_muted,
            set_channel_gain,
            set_channel_muted,
            set_channel_eq,
            set_channel_reverb,
            set_channel_echo,
            set_channel_duck,
            set_channel_talkover,
            set_channel_vocal_removal,
            set_channel_pitch,
            set_channel_buffer,
            set_channel_pop_filter,
            set_channel_feedback,
            set_channel_autolevel,
            set_channel_name,
            reset_channel,
            forget_device,
            remembered_devices,
            disconnect_channel,
            allow_back,
            set_device_banned,
            measure_latency,
            cancel_latency,
            start_recording,
            stop_recording,
            open_recordings_folder,
            check_update,
            install_update,
            hotspot_status,
            hotspot_start,
            hotspot_stop,
            hotspot_open_firewall
        ])
        .on_window_event(|window, event| {
            desktop_window::window_event(window, event);
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                let state = window.state::<AppState>();
                *state.runtime.lock().unwrap() = None;
                shutdown_hotspot(window.app_handle());
                window.app_handle().exit(0);
            }
        })
        .run(tauri::generate_context!())
        .expect("Unable to start KaraokeLink Desktop");
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn channel_slots_are_one_based_and_bounded() {
        assert_eq!(channel_index(1), Ok(0));
        assert_eq!(
            channel_index(protocol::MAX_MICS),
            Ok(protocol::MAX_MICS - 1)
        );
        assert!(channel_index(0).is_err());
        assert!(channel_index(protocol::MAX_MICS + 1).is_err());
    }
    #[test]
    fn channel_command_values_are_validated() {
        assert!(check_gain(0.0).is_ok() && check_gain(2.0).is_ok());
        for gain in [-0.1, 2.1, f32::NAN, f32::INFINITY] {
            assert!(check_gain(gain).is_err());
        }
        assert!(check_eq(-12.0, 12.0).is_ok() && check_eq(0.0, 0.0).is_ok());
        for (bass, treble) in [
            (-12.5, 0.0),
            (0.0, 12.1),
            (f32::NAN, 0.0),
            (0.0, f32::NEG_INFINITY),
        ] {
            assert!(check_eq(bass, treble).is_err(), "{bass} {treble}");
        }
        assert!(check_send(0.0).is_ok() && check_send(1.0).is_ok());
        for send in [-0.01, 1.01, f32::NAN] {
            assert!(check_send(send).is_err());
        }
        assert!(check_pitch(-6).is_ok() && check_pitch(0).is_ok() && check_pitch(6).is_ok());
        assert!(check_pitch(7).is_err() && check_pitch(-7).is_err());
        assert_eq!(check_buffer_mode("stable"), Ok(mixer::BufferMode::Stable));
        assert_eq!(check_buffer_mode("auto"), Ok(mixer::BufferMode::Auto));
        assert!(check_buffer_mode("Stable").is_err() && check_buffer_mode("").is_err());
        assert_eq!(check_auto_level("off"), Ok(mixer::AutoLevel::Off));
        assert_eq!(check_auto_level("light"), Ok(mixer::AutoLevel::Light));
        assert_eq!(check_auto_level("medium"), Ok(mixer::AutoLevel::Medium));
        for mode in ["Medium", "", "high", "1"] {
            assert!(check_auto_level(mode).is_err(), "{mode}");
        }
        assert!(check_name(None).is_ok() && check_name(Some("ก".repeat(85).as_str())).is_ok());
        assert!(check_name(Some("x".repeat(257).as_str())).is_err());
        assert!(check_block(0).is_ok() && check_block(60).is_ok() && check_block(3600).is_ok());
        assert!(check_block(3601).is_err());
        assert!(check_device_key("3eb1bd439947").is_ok());
        for key in [
            "",
            "3eb1bd43994",
            "3eb1bd4399470",
            "3eb1bd43994g",
            "../devices.js",
        ] {
            assert_eq!(check_device_key(key), Err("NO_DEVICE|".into()), "{key}");
        }
    }
    #[test]
    fn channel_commands_need_a_running_host_and_a_valid_slot() {
        let state = AppState::default();
        let ok = |_: &host::Runtime, _: usize| Ok(());
        assert_eq!(with_channel(&state, 1, ok), Err("HOST_STOPPED|".into()));
        assert!(with_channel(&state, 0, ok)
            .unwrap_err()
            .starts_with("Slot must be"));
        assert!(with_channel(&state, protocol::MAX_MICS + 1, ok)
            .unwrap_err()
            .starts_with("Slot must be"));
    }
}
