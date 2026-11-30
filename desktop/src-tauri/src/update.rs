// In-app updates of the installed (NSIS) version through tauri-plugin-updater.
// The signed manifest (latest.json) and the setup EXE come from the latest GitHub release;
// the updater verifies the installer against the public key in tauri.conf.json.
// The portable EXE cannot replace itself: the dashboard links to the release page instead.
use serde::Serialize;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::ipc::Channel;
use tauri::{AppHandle, Runtime};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Longest release note shown in the dashboard (characters).
pub const NOTES_LIMIT: usize = 1500;
/// Download progress is reported at most once per this many bytes (and at the end).
const PROGRESS_STEP: u64 = 256 * 1024;

#[derive(Default)]
pub struct UpdateState {
    pending: Mutex<Option<Update>>,
    installing: AtomicBool,
}

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub available: bool,
    pub current_version: String,
    pub version: String,
    pub notes: String,
    pub date: String,
    /// Portable EXE (not installed by the setup EXE): show the release page instead of installing.
    pub portable: bool,
}

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase", tag = "event")]
pub enum UpdateEvent {
    Progress { downloaded: u64, total: Option<u64> },
    Installing,
}

/// The NSIS installer writes uninstall.exe next to the installed application EXE.
/// A portable copy run from any other folder has no uninstaller beside it.
pub fn installed_in(dir: &Path) -> bool {
    dir.join("uninstall.exe").is_file()
}

pub fn portable() -> bool {
    !std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(installed_in))
        .unwrap_or(false)
}

/// Plain-text release notes, normalized and capped for the dashboard.
pub fn short_notes(body: &str) -> String {
    let text = body.replace("\r\n", "\n").trim().to_string();
    if text.chars().count() <= NOTES_LIMIT {
        return text;
    }
    let cut: String = text.chars().take(NOTES_LIMIT).collect();
    format!("{}…", cut.trim_end())
}

/// Throttles download progress so the dashboard gets a few hundred events, not one per chunk.
#[derive(Default)]
pub struct Progress {
    downloaded: u64,
    reported: u64,
}

impl Progress {
    pub fn chunk(&mut self, length: usize, total: Option<u64>) -> Option<UpdateEvent> {
        self.downloaded += length as u64;
        let finished = total.is_some_and(|total| self.downloaded >= total);
        if self.downloaded - self.reported < PROGRESS_STEP && !finished {
            return None;
        }
        self.reported = self.downloaded;
        Some(UpdateEvent::Progress {
            downloaded: self.downloaded,
            total,
        })
    }
}

fn info(current: String, update: Option<&Update>, portable: bool) -> UpdateInfo {
    UpdateInfo {
        available: update.is_some(),
        current_version: current,
        version: update.map(|u| u.version.clone()).unwrap_or_default(),
        notes: update
            .and_then(|u| u.body.as_deref())
            .map(short_notes)
            .unwrap_or_default(),
        date: update
            .and_then(|u| u.date)
            .map(|date| date.date().to_string())
            .unwrap_or_default(),
        portable,
    }
}

/// Asks the release manifest for a newer version and remembers it for `install`.
/// `before_exit` runs right before Windows starts the installer and this process exits.
pub async fn check<R: Runtime>(
    app: &AppHandle<R>,
    state: &UpdateState,
    before_exit: impl Fn() + Send + Sync + 'static,
) -> Result<UpdateInfo, String> {
    let current = app.package_info().version.to_string();
    let update = app
        .updater_builder()
        .on_before_exit(before_exit)
        .build()
        .map_err(|e| format!("UPDATE_CHECK|{e}"))?
        .check()
        .await
        .map_err(|e| format!("UPDATE_CHECK|{e}"))?;
    let result = info(current, update.as_ref(), portable());
    *state.pending.lock().unwrap() = update;
    Ok(result)
}

/// Downloads and verifies the announced installer, then runs it in passive mode. On Windows
/// the updater exits this process and the installer restarts the app when it is done.
pub async fn install<R: Runtime>(
    app: &AppHandle<R>,
    state: &UpdateState,
    events: Channel<UpdateEvent>,
) -> Result<(), String> {
    if portable() {
        return Err("UPDATE_PORTABLE|".into());
    }
    let update = state
        .pending
        .lock()
        .unwrap()
        .clone()
        .ok_or("UPDATE_INSTALL|no update was found")?;
    if state.installing.swap(true, Ordering::SeqCst) {
        return Err("UPDATE_BUSY|".into());
    }
    let mut progress = Progress::default();
    let result = update
        .download_and_install(
            |length, total| {
                if let Some(event) = progress.chunk(length, total) {
                    let _ = events.send(event);
                }
            },
            || {
                let _ = events.send(UpdateEvent::Installing);
            },
        )
        .await;
    state.installing.store(false, Ordering::SeqCst);
    result.map_err(|e| format!("UPDATE_INSTALL|{e}"))?;
    // Only reached where the installer does not exit the process itself.
    app.restart()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn installed_copies_have_the_nsis_uninstaller_beside_them() {
        let dir = std::env::temp_dir().join(format!("karaokelink-update-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        assert!(!installed_in(&dir));
        std::fs::write(dir.join("uninstall.exe"), b"MZ").unwrap();
        assert!(installed_in(&dir));
        std::fs::remove_dir_all(&dir).unwrap();
        // cargo test runs from target/, never next to an uninstaller.
        assert!(portable());
    }

    #[test]
    fn notes_are_trimmed_normalized_and_capped() {
        assert_eq!(short_notes("  - a\r\n- b \n"), "- a\n- b");
        let long = "ก".repeat(NOTES_LIMIT + 10);
        let notes = short_notes(&long);
        assert_eq!(notes.chars().count(), NOTES_LIMIT + 1);
        assert!(notes.ends_with('…'));
        let none = info("0.5.1".into(), None, false);
        assert!(!none.available);
        assert_eq!(none.current_version, "0.5.1");
    }

    #[test]
    fn progress_is_throttled_and_always_reports_the_end() {
        let mut progress = Progress::default();
        let total = Some(PROGRESS_STEP * 2 + 10);
        assert_eq!(progress.chunk(1024, total), None);
        let first = progress.chunk(PROGRESS_STEP as usize, total);
        assert_eq!(
            first,
            Some(UpdateEvent::Progress {
                downloaded: PROGRESS_STEP + 1024,
                total
            })
        );
        assert_eq!(progress.chunk(1024, total), None);
        let last = progress.chunk(PROGRESS_STEP as usize - 2038, total);
        assert_eq!(
            last,
            Some(UpdateEvent::Progress {
                downloaded: PROGRESS_STEP * 2 + 10,
                total
            })
        );
        let unknown = Progress::default().chunk(PROGRESS_STEP as usize, None);
        assert!(matches!(
            unknown,
            Some(UpdateEvent::Progress { total: None, .. })
        ));
        assert_eq!(
            serde_json::to_value(UpdateEvent::Installing).unwrap(),
            serde_json::json!({ "event": "installing" })
        );
    }
}
