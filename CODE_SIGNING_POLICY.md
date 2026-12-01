# Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

This policy covers the Windows files that KaraokeLink publishes in [GitHub Releases](https://github.com/saycodedevelop/FREEMIC/releases): the installer `KaraokeLink-<version>-windows-x64-setup.exe` and the portable `KaraokeLink-<version>-windows-x64.exe`.

## What gets signed

- Only files built by the GitHub Actions release workflow (`.github/workflows/android.yml` → `.github/workflows/desktop.yml`) from this public repository's `main` branch.
- No files built on a developer machine, and nothing from outside this repository, are submitted for signing.
- Third-party components are open source and come from their official package registries (crates.io, npm) at the versions pinned in `desktop/src-tauri/Cargo.lock` and `desktop/package-lock.json`.

## Team roles

| Role | Members |
|---|---|
| Committers and reviewers | [saycodedevelop](https://github.com/saycodedevelop) |
| Approvers (approve each signing request) | [saycodedevelop](https://github.com/saycodedevelop) |

All members use multi-factor authentication for GitHub and SignPath.

## Privacy

KaraokeLink sends no data to the developers. The apps make network connections only for these purposes:

- **Local network**: discovery and audio between your own devices on the same Wi-Fi/LAN.
- **Update checks**: the Windows app and the Android app ask GitHub Releases (`github.com`, `api.github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`) whether a newer version exists and download it when you choose to update.
- **Web microphone pairing on iPhone/Safari**: a short, end-to-end encrypted pairing message passes through the public relay `ntfy.sh`. The relay cannot read it. Audio never leaves the local network.
- **Web microphone page**: served by GitHub Pages (`saycodedevelop.github.io`).

No accounts, analytics, advertising or tracking are used.

The full [Privacy Policy](docs/PRIVACY.md) (web page: [saycodedevelop.github.io/FREEMIC/privacy.html](https://saycodedevelop.github.io/FREEMIC/privacy.html), in 13 languages) also explains what is stored on your devices, the Windows Mobile hotspot and why each Android permission is needed. See also the [Terms of Use](docs/TERMS.md).

## License

KaraokeLink is released under the [MIT License](LICENSE).
