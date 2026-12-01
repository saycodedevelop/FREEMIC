// The root changelog is embedded so the EXE shows the history it was built from.
pub const CHANGELOG: &str = include_str!("../../../CHANGELOG.md");
// Only these fixed pages can be opened in the browser from the dashboard.
const LINKS: [(&str, &str); 5] = [
    ("project", "https://github.com/saycodedevelop/FREEMIC"),
    (
        "releases",
        "https://github.com/saycodedevelop/FREEMIC/releases",
    ),
    ("webMic", "https://saycodedevelop.github.io/FREEMIC/"),
    // The portable EXE cannot update itself: its update notice opens the newest release.
    (
        "latestRelease",
        "https://github.com/saycodedevelop/FREEMIC/releases/latest",
    ),
    (
        "support",
        "https://github.com/saycodedevelop/FREEMIC/blob/main/docs/SUPPORT.md",
    ),
];
pub fn link(key: &str) -> Option<&'static str> {
    LINKS
        .iter()
        .find(|(name, _)| *name == key)
        .map(|(_, url)| *url)
}
#[cfg(windows)]
fn launch(url: &str) -> std::io::Result<std::process::Child> {
    // Explorer hands an https URL to the user's default browser.
    std::process::Command::new("explorer.exe").arg(url).spawn()
}
#[cfg(not(windows))]
fn launch(url: &str) -> std::io::Result<std::process::Child> {
    std::process::Command::new("xdg-open").arg(url).spawn()
}
pub fn open(key: &str) -> Result<(), String> {
    let url = link(key).ok_or("URL_INVALID|")?;
    let mut child = launch(url).map_err(|e| format!("LINK_FAILED|{e}"))?;
    // Explorer exits with a non-zero code even on success, so only reap the process.
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_allowlisted_links_resolve() {
        assert_eq!(
            link("releases"),
            Some("https://github.com/saycodedevelop/FREEMIC/releases")
        );
        assert_eq!(
            link("webMic"),
            Some("https://saycodedevelop.github.io/FREEMIC/")
        );
        assert_eq!(
            link("latestRelease"),
            Some("https://github.com/saycodedevelop/FREEMIC/releases/latest")
        );
        assert_eq!(
            link("support"),
            Some("https://github.com/saycodedevelop/FREEMIC/blob/main/docs/SUPPORT.md")
        );
        assert_eq!(link("https://example.com"), None);
        assert_eq!(open("evil"), Err("URL_INVALID|".into()));
        assert!(LINKS.iter().all(|(_, url)| url.starts_with("https://")));
    }
    #[test]
    fn changelog_is_embedded_with_localized_unreleased_notes() {
        assert!(CHANGELOG.contains("## [Unreleased]"));
        assert!(CHANGELOG.contains("### [en] English"));
    }
}
