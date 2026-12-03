//! Main window and tray. The window has no system frame (`decorations: false`): the dashboard
//! draws its own title bar with Minimize, Hide to tray, Maximize/Restore and Close. Minimize goes
//! to the taskbar, Hide to tray keeps receiving with the window hidden (the tray icon brings it
//! back), and Close quits the app: when senders are connected or a recording runs the dashboard
//! asks first (`close-requested` event), also for Alt+F4 and the taskbar's "Close window".
use crate::{host, AppState};
use std::sync::Mutex;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, WindowEvent,
};

/// Height of the dashboard's own title bar in logical pixels (frontend `--title-bar`).
/// The window is this much taller than the dashboard area it used to have under the system frame.
pub const TITLE_BAR: f64 = 32.0;
/// Event sent to the dashboard when a close request needs the user's confirmation.
pub const CLOSE_REQUESTED: &str = "close-requested";

type Items = (MenuItem<tauri::Wry>, MenuItem<tauri::Wry>);
#[derive(Default)]
pub struct TrayState {
    items: Mutex<Option<Items>>,
}
pub fn show(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}
/// Releases audio, sockets and the built-in Wi-Fi, then exits (tray Quit, Close, Alt+F4).
pub fn quit(app: &tauri::AppHandle) {
    *app.state::<AppState>().runtime.lock().unwrap() = None;
    crate::shutdown_hotspot(app);
    app.exit(0);
}
/// What a close request does: quit at once, or let the dashboard ask first because quitting
/// would disconnect senders or end a recording.
#[derive(Debug, PartialEq, Eq)]
pub enum CloseAction {
    Quit,
    Confirm,
}
pub fn close_action(senders: usize, recording: bool) -> CloseAction {
    if senders > 0 || recording {
        CloseAction::Confirm
    } else {
        CloseAction::Quit
    }
}
/// Connected senders and whether a take is being recorded (peers of a stopped host are stale).
fn activity(status: &host::Status) -> (usize, bool) {
    let senders = if status.running {
        status.peers.len()
    } else {
        0
    };
    (senders, status.recording.state == "recording")
}
/// Labels of the tray menu in the dashboard's language.
pub fn set_language(app: &tauri::AppHandle, language: &str) -> Result<(), String> {
    let state = app.state::<AppState>();
    let (open, quit) = match language {
        "th" => ("แสดง KaraokeLink", "ออกจากโปรแกรม"),
        "zh-CN" => ("显示 KaraokeLink", "退出"),
        "vi" => ("Hiện KaraokeLink", "Thoát"),
        "id" => ("Tampilkan KaraokeLink", "Keluar"),
        "ru" => ("Показать KaraokeLink", "Выход"),
        "ja" => ("KaraokeLink を表示", "終了"),
        "ko" => ("KaraokeLink 표시", "끝내기"),
        "es" => ("Mostrar KaraokeLink", "Salir"),
        "pt-BR" => ("Mostrar KaraokeLink", "Sair"),
        "fr" => ("Afficher KaraokeLink", "Quitter"),
        "de" => ("KaraokeLink anzeigen", "Beenden"),
        "hi" => ("KaraokeLink दिखाएँ", "बाहर निकलें"),
        "ar" => ("إظهار KaraokeLink", "خروج"),
        _ => ("Show KaraokeLink", "Quit"),
    };
    if let Some((show, exit)) = state.tray.items.lock().unwrap().as_ref() {
        show.set_text(open).map_err(|e| e.to_string())?;
        exit.set_text(quit).map_err(|e| e.to_string())?;
    }
    Ok(())
}
/// Window size for a monitor work area of `available` logical pixels: the dashboard area stays
/// between 900×600 and 1100×720, plus the title bar.
fn initial_size(available: (f64, f64)) -> (f64, f64) {
    let width = 1100.0f64.min((available.0 - 32.0).max(900.0));
    let height = 720.0f64.min((available.1 - 96.0).max(600.0)) + TITLE_BAR;
    (width, height)
}
pub fn setup(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let open = MenuItem::with_id(app, "show", "Show KaraokeLink", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit_item])?;
    let mut tray = TrayIconBuilder::with_id("karaokelink-main")
        .tooltip("KaraokeLink PC Host")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show(app),
            "quit" => quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if matches!(
                event,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                }
            ) {
                show(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    *app.state::<AppState>().tray.items.lock().unwrap() = Some((open, quit_item));
    if let Some(window) = app.get_webview_window("main") {
        if let Ok(Some(monitor)) = window.current_monitor() {
            let size = monitor.size().to_logical::<f64>(monitor.scale_factor());
            let (width, height) = initial_size((size.width, size.height));
            window.set_size(tauri::LogicalSize::new(width, height))?;
            window.center()?;
        }
    }
    Ok(())
}
/// Close (×, Alt+F4, taskbar "Close window"): quits when nothing would be interrupted, else
/// shows the window and lets the dashboard confirm (Quit / Hide to tray / Cancel).
pub fn window_event(window: &tauri::Window, event: &WindowEvent) {
    if window.label() != "main" {
        return;
    }
    if let WindowEvent::CloseRequested { api, .. } = event {
        api.prevent_close();
        let app = window.app_handle();
        let (senders, recording) = activity(&window.state::<AppState>().status.lock().unwrap());
        match close_action(senders, recording) {
            CloseAction::Quit => quit(app),
            CloseAction::Confirm => {
                show(app);
                let _ = window.emit_to("main", CLOSE_REQUESTED, ());
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn close_quits_at_once_when_nothing_would_be_interrupted() {
        assert_eq!(close_action(0, false), CloseAction::Quit);
        let mut status = host::Status::default();
        assert_eq!(activity(&status), (0, false));
        status.running = true;
        assert_eq!(activity(&status), (0, false));
        // A failed take is over: nothing is being recorded.
        status.recording.state = "error";
        assert_eq!(activity(&status), (0, false));
    }
    #[test]
    fn close_asks_first_while_senders_are_connected_or_a_recording_runs() {
        assert_eq!(close_action(1, false), CloseAction::Confirm);
        assert_eq!(close_action(8, false), CloseAction::Confirm);
        assert_eq!(close_action(0, true), CloseAction::Confirm);
        assert_eq!(close_action(3, true), CloseAction::Confirm);
        let mut status = host::Status {
            running: true,
            ..host::Status::default()
        };
        status.recording.state = "recording";
        assert_eq!(activity(&status), (0, true));
    }
    #[test]
    fn the_window_keeps_the_old_dashboard_area_plus_the_title_bar() {
        assert_eq!(initial_size((1920.0, 1040.0)), (1100.0, 720.0 + TITLE_BAR));
        // 1366×768 laptop (work area 728): the dashboard area shrinks as it did under the frame.
        assert_eq!(initial_size((1366.0, 728.0)), (1100.0, 632.0 + TITLE_BAR));
        // Never below the minimum (tauri.conf.json minWidth / minHeight).
        assert_eq!(initial_size((800.0, 500.0)), (900.0, 600.0 + TITLE_BAR));
    }
    #[test]
    fn window_config_matches_the_custom_title_bar() {
        let conf: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let window = &conf["app"]["windows"][0];
        assert_eq!(window["decorations"], false);
        assert_eq!(window["shadow"], true);
        assert_eq!(window["resizable"], true);
        assert_eq!(window["maximizable"], true);
        assert_eq!(window["minWidth"], 900);
        assert_eq!(window["minHeight"], 600 + TITLE_BAR as i64);
        assert_eq!(window["height"], 720 + TITLE_BAR as i64);
        let permissions = &conf["app"]["security"]["capabilities"][0]["permissions"];
        assert_eq!(
            permissions,
            &serde_json::json!(["core:default", "core:window:allow-start-dragging"])
        );
    }
}
