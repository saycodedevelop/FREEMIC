// The root changelog is embedded so the EXE shows the history it was built from.
pub const CHANGELOG: &str = include_str!("../../../CHANGELOG.md");
// Only these fixed pages can be opened in the browser from the dashboard.
const LINKS: [(&str, &str); 7] = [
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
    // Privacy Policy and Terms of Use (web-mic pages built from docs/PRIVACY.md, docs/TERMS.md).
    (
        "privacy",
        "https://saycodedevelop.github.io/FREEMIC/privacy.html",
    ),
    (
        "terms",
        "https://saycodedevelop.github.io/FREEMIC/terms.html",
    ),
];
/// Pages that take the dashboard language as `<key>:<language>` (`privacy:th` opens
/// `privacy.html?lang=th`); only these language codes are accepted.
const LOCALIZED: [&str; 2] = ["privacy", "terms"];
const LANGUAGES: [&str; 14] = [
    "th", "en", "zh-CN", "vi", "id", "ru", "ja", "ko", "es", "pt-BR", "fr", "de", "hi", "ar",
];
pub fn link(key: &str) -> Option<String> {
    let find = |key: &str| {
        LINKS
            .iter()
            .find(|(name, _)| *name == key)
            .map(|(_, url)| *url)
    };
    match key.split_once(':') {
        Some((page, language)) if LOCALIZED.contains(&page) && LANGUAGES.contains(&language) => {
            find(page).map(|url| format!("{url}?lang={language}"))
        }
        Some(_) => None,
        None => find(key).map(str::to_owned),
    }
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
    let mut child = launch(&url).map_err(|e| format!("LINK_FAILED|{e}"))?;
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
            link("releases").as_deref(),
            Some("https://github.com/saycodedevelop/FREEMIC/releases")
        );
        assert_eq!(
            link("webMic").as_deref(),
            Some("https://saycodedevelop.github.io/FREEMIC/")
        );
        assert_eq!(
            link("latestRelease").as_deref(),
            Some("https://github.com/saycodedevelop/FREEMIC/releases/latest")
        );
        assert_eq!(
            link("support").as_deref(),
            Some("https://github.com/saycodedevelop/FREEMIC/blob/main/docs/SUPPORT.md")
        );
        assert_eq!(link("https://example.com"), None);
        assert_eq!(open("evil"), Err("URL_INVALID|".into()));
        assert!(LINKS.iter().all(|(_, url)| url.starts_with("https://")));
    }
    #[test]
    fn privacy_and_terms_open_in_an_allowed_language_only() {
        let pages = "https://saycodedevelop.github.io/FREEMIC/";
        assert_eq!(link("privacy"), Some(format!("{pages}privacy.html")));
        assert_eq!(link("terms"), Some(format!("{pages}terms.html")));
        assert_eq!(
            link("privacy:th"),
            Some(format!("{pages}privacy.html?lang=th"))
        );
        assert_eq!(
            link("terms:pt-BR"),
            Some(format!("{pages}terms.html?lang=pt-BR"))
        );
        for bad in [
            "privacy:",
            "privacy:xx",
            "privacy:th&x=1",
            "terms:en:en",
            "support:th",
            "releases:en",
            ":th",
        ] {
            assert_eq!(link(bad), None, "{bad}");
        }
    }
    #[test]
    fn changelog_is_embedded_with_localized_unreleased_notes() {
        assert!(CHANGELOG.contains("## [Unreleased]"));
        assert!(CHANGELOG.contains("### [en] English"));
    }
}
