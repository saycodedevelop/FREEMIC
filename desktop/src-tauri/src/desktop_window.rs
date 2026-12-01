use crate::AppState;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager, WindowEvent,
};

type Items = (MenuItem<tauri::Wry>, MenuItem<tauri::Wry>);
pub struct TrayState {
    pub enabled: AtomicBool,
    items: Mutex<Option<Items>>,
}
impl Default for TrayState {
    fn default() -> Self {
        Self {
            enabled: AtomicBool::new(true),
            items: Mutex::new(None),
        }
    }
}
pub fn show(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}
pub fn configure(app: &tauri::AppHandle, enabled: bool, language: &str) -> Result<(), String> {
    let state = app.state::<AppState>();
    state.tray.enabled.store(enabled, Ordering::Release);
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
        _ => ("Show KaraokeLink", "Quit"),
    };
    if let Some((show, exit)) = state.tray.items.lock().unwrap().as_ref() {
        show.set_text(open).map_err(|e| e.to_string())?;
        exit.set_text(quit).map_err(|e| e.to_string())?;
    }
    Ok(())
}
pub fn setup(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let open = MenuItem::with_id(app, "show", "Show KaraokeLink", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit])?;
    let mut tray = TrayIconBuilder::with_id("karaokelink-main")
        .tooltip("KaraokeLink PC Host")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show(app),
            "quit" => {
                *app.state::<AppState>().runtime.lock().unwrap() = None;
                crate::shutdown_hotspot(app);
                app.exit(0);
            }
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
    *app.state::<AppState>().tray.items.lock().unwrap() = Some((open, quit));
    if let Some(window) = app.get_webview_window("main") {
        if let Ok(Some(monitor)) = window.current_monitor() {
            let size = monitor.size().to_logical::<f64>(monitor.scale_factor());
            let width = 1100.0f64.min((size.width - 32.0).max(900.0));
            let height = 720.0f64.min((size.height - 96.0).max(600.0));
            window.set_size(tauri::LogicalSize::new(width, height))?;
            window.center()?;
        }
    }
    Ok(())
}
pub fn window_event(window: &tauri::Window, event: &WindowEvent) {
    if window.label() != "main" {
        return;
    }
    let state = window.state::<AppState>();
    if !state.tray.enabled.load(Ordering::Acquire) {
        return;
    }
    match event {
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            let _ = window.hide();
        }
        WindowEvent::Resized(_) if window.is_minimized().unwrap_or(false) => {
            let _ = window.hide();
        }
        _ => {}
    }
}
