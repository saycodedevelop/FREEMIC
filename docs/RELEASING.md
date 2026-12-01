# Release process

Published builds use semantic versions: release title **KaraokeLink v0.7.1**, tag `v0.7.1`, assets such as `KaraokeLink-0.7.1.apk`.
A release contains the signed Android APK, Windows x64 application EXE, Windows x64 setup EXE, SHA-256 checksums, and release notes in English, Thai, Simplified Chinese, Vietnamese, and Indonesian.

## Automatic publishing

A push to `main` or a manual run on `main` runs `.github/workflows/android.yml`: the Android build, lint and
Robolectric unit tests, the portable C++ audio tests with sanitizers (including the jitter/clock simulations),
and the release-script tests. The same workflow calls `desktop.yml` (dashboard Vitest and Edge tests, `cargo fmt`,
Clippy, `cargo test`, the web microphone build and tests, and the Windows Tauri build) in parallel with Android. See [TESTING.md](TESTING.md#ci). Both builds receive the same version selected by the version job. Only after Android, Windows, and all checks pass does GitHub publish a normal release and mark it latest.
Pull requests run validation without signing secrets or publishing.

`scripts/release_version.py` reads `appVersion` from `gradle.properties` as the minimum version.
It ignores old `preview-*` tags, increments the latest official patch version, and reuses a version
already tagged on the same commit for reruns. Increase `appVersion` to request a new minor/major version.
The Android versionCode is `major * 1,000,000 + minor * 1,000 + patch` and increases with the version.
Published release assets are immutable; reruns only repair unpublished drafts.

Update the Unreleased section in `CHANGELOG.md` before pushing. Keep all five translation blocks, in this order: `### [en]`, `### [th]`, `### [zh-CN]`, `### [vi]`, and `### [id]`. Each block must contain the same changes in its own language. Historical release sections remain unchanged.

When a release ships, move its Unreleased notes under a new version heading directly below `## [Unreleased]` (which stays at the top, without a date). The heading carries the GitHub publish time in Asia/Bangkok time:

```text
## [0.7.8] - 2026-12-02 02:02:20 +07:00
```

Read the publish time with `gh release view v0.7.8 --json publishedAt --jq .publishedAt` (UTC, e.g. `2026-12-01T19:02:20Z`) and convert it, for example in Git Bash: `TZ=ICT-7 date -d "$(gh release view v0.7.8 --json publishedAt --jq .publishedAt)" '+%Y-%m-%d %H:%M:%S %:z'` (`ICT-7` is the fixed UTC+7 offset of Asia/Bangkok, which has no daylight saving time; it also works where no time zone database is installed). Sections that group several releases use a range, `## [0.5.x] - <first publish time> – <last publish time>`, and a suffix such as `— Preview` follows the time. Do not date `## [Unreleased]`.

The version history in the Android app, PC app and web microphone parses these headings and shows each date and time in the UI language, converted to the viewer's time zone (a range as "start – end"), newest first in file order. The running version (the Unreleased notes) shows its build time instead: the commit time of the build (`git log -1 --format=%cI`), so rebuilding a commit gives the same value. Android reads it from `BuildConfig.BUILD_TIME` (Gradle property `-PbuildTime`, passed by the release workflow; otherwise the commit time of HEAD), the PC app from `__BUILD_TIME__` set in `desktop/vite.config.mts` (override with `KARAOKELINK_BUILD_TIME`), and the web microphone from `time` in `version.json` written by `web-mic/scripts/build.mjs` (override with `BUILD_TIME`).

The generator combines those changes with the per-language templates in `docs/release-notes/` (what changed, download and install, good to know). Each language is rendered in a collapsible section below a shared download table, and changes after the first group fold under "Earlier changes". Missing, empty, duplicate, or unknown translation blocks fail generation. Review all five translations whenever release content changes; generation does not translate new prose automatically.

Preview all languages with `python scripts/release_notes.py 0.4.1 --output release-notes-preview.md`. Use `--language en` (or `th`, `zh-CN`, `vi`, `id`) for a single-language preview. The workflow uses `--output` to write UTF-8 Markdown and publishes all five languages in one release with language navigation links.

README translations are `README.md` (English, shown first on GitHub), `README.th.md`, `README.zh-CN.md`, `README.vi.md`, and `README.id.md`. Keep their setup, device requirements, and limitations aligned. Developer documents in `docs/` are in English; `USER_GUIDE.md`, `ROADMAP.md` and `DEVICE_TEST_CHECKLIST.md` are in Thai.

## Signing

GitHub Actions requires these repository secrets:

- `ANDROID_KEYSTORE_BASE64`: base64-encoded PKCS12 keystore
- `ANDROID_KEYSTORE_PASSWORD`: keystore password
- `ANDROID_KEY_ALIAS`: signing alias
- `ANDROID_KEY_PASSWORD`: signing key password

The workflow decodes the key only inside the signed-build step, deletes the temporary keystore
when the step exits, and verifies the resulting APK signature before publishing. No debug-key fallback.
Actions are pinned to verified commit SHAs.

The initial permanent key is backed up locally in `.signing/karaokelink-release.p12`, excluded from Git.
Its credential is in `.signing/signing-credential.xml`, encrypted for the current Windows user.
That encrypted credential cannot simply be restored under another Windows account: back up the key
and retain its password securely before replacing the development machine. Never commit either file.

### Windows updater signing

The PC app updates itself with the Tauri v2 updater, which only installs a setup EXE whose minisign
signature matches the public key embedded in `desktop/src-tauri/tauri.conf.json` (`plugins.updater.pubkey`).
Two more repository secrets hold the matching private key:

- `TAURI_SIGNING_PRIVATE_KEY`: contents of the Tauri updater private key
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: its password

`android.yml` passes them explicitly to the reusable `desktop.yml`, which hands them to the Tauri build
only for pushes/manual runs on `main`. There the generated release config also sets
`bundle.createUpdaterArtifacts`, so `tauri build` writes `<installer>-setup.exe.sig` next to the NSIS
installer; staging checks that the signature names that installer and renames it to
`KaraokeLink-<version>-windows-x64-setup.exe.sig`. A release build without the key fails instead of
publishing an unsigned update. Pull requests build without secrets and without updater artifacts.

The key pair is backed up locally in `.signing/tauri-updater.key` (password in `.signing/tauri-updater.password`)
and `.signing/tauri-updater.key.pub`, excluded from Git. Losing the private key means installed apps can no
longer update in place: a new key requires users to install the next release manually once.

Local signed builds use `KARAOKELINK_KEYSTORE_PATH`, `KARAOKELINK_KEYSTORE_PASSWORD`,
`KARAOKELINK_KEY_ALIAS`, and `KARAOKELINK_KEY_PASSWORD` environment variables with `:app:assembleRelease`.

## Device verification

An upgrade from an old preview requires one uninstall because preview debug keys differ from the
permanent release certificate. Later official releases can upgrade in place.

Automated tests do not prove Bluetooth quality or OEM battery-policy behavior. Before broad distribution, run the
device checks in [TESTING.md](TESTING.md#device-checks) (screen off, notification Stop, several senders including
Music & instruments, disconnection, wired/USB/Bluetooth outputs, long sessions).
## Windows release assets

Each new push to main publishes all of these together after successful validation:

- `KaraokeLink-<version>.apk`
- `KaraokeLink-<version>-windows-x64.exe`
- `KaraokeLink-<version>-windows-x64-setup.exe`
- `SHA256SUMS.txt` (all three binaries)
- `KaraokeLink-<version>-windows-x64-setup.exe.sig` (updater signature of the setup EXE)
- `latest.json` (update manifest for the PC app)

The publish job writes `latest.json` with `scripts/updater_manifest.py` after verifying the assets: the
Tauri v2 static manifest with `version`, short plain-text `notes` (the first group of the English Unreleased
changes plus a link to the release), `pub_date`, and `platforms["windows-x86_64"]` with the contents of the
`.sig` and the download URL of `KaraokeLink-<version>-windows-x64-setup.exe` in this release. Installed apps
read it from `releases/latest/download/latest.json`, so it must stay attached to the release marked latest.
The signature and manifest are not listed in `SHA256SUMS.txt`; the updater verifies the installer signature itself.
The first release that contains the updater has to be installed manually once; the release after it is the
first in-app update.

Windows CI overrides the Tauri version using a generated config file, then stages explicitly versioned filenames. Its manifest is verified alongside the Android manifest by `scripts/release_assets.py`; missing, empty, corrupt, duplicate, or wrong-version assets stop publication. PRs run both platform builds and never publish. Existing public releases remain immutable; the next push creates a new release rather than adding files to older releases.
