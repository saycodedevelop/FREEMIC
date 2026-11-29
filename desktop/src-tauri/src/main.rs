#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod host;
mod mixer;
mod protocol;
use std::sync::{Arc, Mutex};
use tauri::Manager;
#[derive(Default)]
struct AppState {
    runtime: Mutex<Option<host::Runtime>>,
    status: Arc<Mutex<host::Status>>,
    gain: Mutex<f32>,
}
fn dashboard(window: &tauri::WebviewWindow) -> Result<(), String> {
    if window.label() == "main" {
        Ok(())
    } else {
        Err("Only the local dashboard can control the host".into())
    }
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
) -> Result<(), String> {
    dashboard(&window)?;
    let mut runtime = state.runtime.lock().unwrap();
    if state.status.lock().unwrap().running {
        return Ok(());
    }
    *runtime = None;
    let gain = *state.gain.lock().unwrap();
    *runtime = Some(host::start(state.status.clone(), gain)?);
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
#[tauri::command]
async fn open_music(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    url: String,
) -> Result<(), String> {
    dashboard(&window)?;
    let url: tauri::Url = url.parse().map_err(|_| "Invalid HTTPS URL")?;
    if url.scheme() != "https" || url.host_str().is_none() {
        return Err("Use an HTTPS music URL".into());
    }
    if let Some(previous) = app.get_webview_window("music") {
        previous.navigate(url).map_err(|e| e.to_string())?;
        previous.set_focus().map_err(|e| e.to_string())?;
        return Ok(());
    }
    tauri::WebviewWindowBuilder::new(&app, "music", tauri::WebviewUrl::External(url))
        .title("KaraokeLink · Music")
        .inner_size(1100.0, 740.0)
        .on_navigation(|url| url.scheme() == "https")
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}
fn main() {
    tauri::Builder::default()
        .manage(AppState {
            gain: Mutex::new(1.0),
            ..AppState::default()
        })
        .invoke_handler(tauri::generate_handler![
            host_status,
            start_host,
            stop_host,
            set_gain,
            open_music
        ])
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                let state = window.state::<AppState>();
                *state.runtime.lock().unwrap() = None;
                window.app_handle().exit(0);
            }
        })
        .run(tauri::generate_context!())
        .expect("Unable to start KaraokeLink Desktop");
}
