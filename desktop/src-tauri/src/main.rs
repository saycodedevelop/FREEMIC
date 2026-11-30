#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod about;
mod audio;
mod browser_audio;
mod desktop_window;
mod discovery;
mod host;
mod mixer;
mod protocol;
mod relay;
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
    muted: Mutex<bool>,
    tray: desktop_window::TrayState,
    update: update::UpdateState,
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
#[tauri::command]
fn configure_tray(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    enabled: bool,
    language: String,
) -> Result<(), String> {
    dashboard(&window)?;
    desktop_window::configure(&app, enabled, &language)
}
#[tauri::command]
fn host_status(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
) -> Result<host::Status, String> {
    dashboard(&window)?;
    let status = state.status.lock().unwrap().clone();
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
/// Fader of one channel (1-based `slot` from `host_status().peers`), 0..2. Applied live;
/// resets to 1 when the slot is taken by a new session. Not kept across Host restarts.
#[tauri::command]
fn set_channel_gain(
    window: tauri::WebviewWindow,
    state: tauri::State<AppState>,
    slot: usize,
    gain: f32,
) -> Result<(), String> {
    dashboard(&window)?;
    let index = channel_index(slot)?;
    if !gain.is_finite() || !(0.0..=2.0).contains(&gain) {
        return Err("Gain must be between 0 and 2".into());
    }
    let runtime = state.runtime.lock().unwrap();
    runtime
        .as_ref()
        .ok_or("HOST_STOPPED|")?
        .mixer
        .set_channel_gain(index, gain);
    Ok(())
}
/// Mute of one channel (1-based `slot`); the sender stays connected. Resets to unmuted
/// when the slot is taken by a new session. Independent of the master mute.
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
        .mixer
        .set_channel_muted(index, muted);
    Ok(())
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
            ..AppState::default()
        })
        .setup(desktop_window::setup)
        .invoke_handler(tauri::generate_handler![
            host_status,
            desktop_info,
            changelog,
            open_link,
            configure_tray,
            list_outputs,
            select_output,
            start_host,
            stop_host,
            set_gain,
            set_low_latency,
            set_mic_muted,
            set_channel_gain,
            set_channel_muted,
            check_update,
            install_update
        ])
        .on_window_event(|window, event| {
            desktop_window::window_event(window, event);
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                let state = window.state::<AppState>();
                *state.runtime.lock().unwrap() = None;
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
}
