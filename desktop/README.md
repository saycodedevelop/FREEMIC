# KaraokeLink PC Host (Tauri 2)

Windows host for Android and browser microphones. Android remains in `../app/` and builds with Gradle. This folder builds independently with Tauri; building the APK does not require Node or Rust.

## Build on Windows

Install [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/): Rust stable with the MSVC toolchain, Visual Studio C++ Build Tools (Desktop development with C++ and Windows SDK), Microsoft Edge WebView2, and Node.js LTS.

```powershell
cd desktop
npm ci
npm run dev       # development build (Vite dev server on 127.0.0.1:1420 + Tauri)
npm test          # protocol and native audio bridge tests
npm run test:ui   # TypeScript check + Vitest: i18n, changelog parser, dashboard/mixer behavior
npm run test:browser  # builds dist/ and checks the dashboard in installed Edge
npm run build     # release EXE plus NSIS setup EXE
# or: npm run build:exe  # application EXE only
```

Application: `src-tauri/target/release/karaokelink-desktop.exe`.
Installer: `src-tauri/target/release/bundle/nsis/*-setup.exe`.
The application EXE needs WebView2 installed; the installer handles that prerequisite.

The **KaraokeLink Release** workflow runs on PRs, pushes to main, or manual dispatch. It calls the reusable Windows workflow and builds Android and Windows in parallel with one selected release version. After both builds and all checks pass on main, the same GitHub Release contains the APK, `KaraokeLink-<version>-windows-x64.exe`, `KaraokeLink-<version>-windows-x64-setup.exe`, and one `SHA256SUMS.txt` covering all three files, plus the updater signature `KaraokeLink-<version>-windows-x64-setup.exe.sig` and the update manifest `latest.json`. Download the installer from [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest). PRs validate and build without publishing. Windows outputs are also retained as the **KaraokeLink-Windows-<version>-x64** Actions artifact. CI overrides the Tauri release version without changing the committed development version or dependency lockfiles.

### In-app updates

The installed app updates itself with the official Tauri v2 updater (`tauri-plugin-updater`, configured under `plugins.updater` in `tauri.conf.json`). Rust commands in `src-tauri/src/update.rs` do the work; the dashboard gets no updater or process permissions of its own:

- `check_update` reads the static manifest `https://github.com/saycodedevelop/FREEMIC/releases/latest/download/latest.json` and returns the newer version, its short notes and whether this copy is portable. The dashboard checks 5 seconds after launch and then every 24 hours; failed automatic checks stay silent. **Check for updates** in About & help checks on demand and shows errors with a retry.
- A found update shows a compact notice in the footer status bar (the dashboard layout keeps its size). **Update** opens a dialog with the notes and a warning that Host stops briefly; **Update and restart** calls `install_update`, which downloads the setup EXE with progress over a Tauri channel, verifies its minisign signature against the embedded public key, stops Host and runs the NSIS installer in passive mode. The updater exits the app and the installer restarts it; senders reconnect on their own.
- Portable detection: the NSIS installer writes `uninstall.exe` next to the installed application EXE. Without it the copy is portable (for example `KaraokeLink-<version>-windows-x64.exe` run from Downloads), which cannot be replaced in place, so the notice opens the latest release page (allowlisted `open_link` key `latestRelease`) instead of installing.
- The first version with the updater has to be installed manually once; later releases update in place. Local and PR builds contain the public key but no updater artifacts. See `docs/RELEASING.md` for the signing secrets and `latest.json`.

From the repository root, `powershell -File scripts/build.ps1` builds both the debug APK and Windows installer. Use `-Target Android` or `-Target Desktop` for one platform.

## Use

1. Connect the PC and Android microphone phones to the same trusted Wi-Fi/LAN.
2. Choose a language in the dashboard (System, Thai, English, Simplified Chinese, Vietnamese, Indonesian) and select the **Output speaker**. Both choices are remembered. Output devices must support mono/stereo 48 kHz float audio; unsupported devices are marked. Use **Refresh devices** after connecting a USB speaker.
3. Launch KaraokeLink Desktop. It loads the speaker list and starts Host automatically once, using the remembered supported speaker or the Windows default output. If the remembered speaker is unavailable, it falls back to the default and displays a notice. Allow the app through Windows Firewall on your private network when Windows prompts. Discovery/control/audio use inbound UDP 40101/40100/40102, browser microphone pairing uses TCP 40103, and mDNS uses UDP 5353.
4. Update both the PC host and Android APK. In microphone mode, select **KaraokeLink PC**. The phone uses mDNS and broadcast plus a bounded Wi-Fi subnet unicast fallback, so allow about six seconds for a PC that does not answer broadcast. Confirmed players are re-probed every 1.5 seconds to stay in the list. Up to 8 microphones can connect (Android and browser combined); the cap keeps Wi-Fi from congesting and adding delay. Manual IP remains available.
5. Play music from any app or browser on the PC (YouTube, Spotify and so on). Windows mixes it with the microphone output; the dashboard has no music window of its own.
6. Turn the **Receive audio** switch Off to stop Host and release audio, sockets, discovery and sender sessions. With the tray option enabled (the default), minimizing or closing hides the dashboard and keeps Host running. Click the tray icon or choose Show to restore; choose Quit to exit. Disable the option to make Close exit the app. A manual Off remains stopped while that dashboard stays open; turn the switch On to resume. Startup errors remain visible and can be retried manually; polling never repeatedly restarts a failed or stopped host.
7. The **Mixer** shows one strip per channel (up to 8 senders: Android microphones, Android *Music & instruments* senders on Android 10+, and browser microphones): channel name (the custom name given on this PC, else the name the sender announced, else "Channel N"), kind, Android/Browser transport icon, stereo, address, pre-fader level meter, PC buffer, the last measured latency, a 0–200% channel volume (`set_channel_gain`), a channel mute (`set_channel_muted`) and a settings button. A new sender in a slot starts at the defaults (100%, unmuted, flat, dry); when it identifies itself, the settings this PC remembers for that device are applied (the mute is never remembered). **Master volume** (`set_gain`) scales the whole mix; the **All sound** switch (`set_mic_muted`) silences every channel without disconnecting anyone and shows an **All muted** badge. The mixer keeps draining every queue while muted, so unmuting plays live audio without a backlog. The master mute is kept across Host restarts and speaker changes, but it is not saved: sound is on after every app launch.

8. **Channel settings** (the slider button on a channel strip) open a dialog with:
   - **Channel name**: up to 32 characters (`set_channel_name`); **Use phone name** (or saving an empty name) goes back to the name the sender announced.
   - **Bass** and **Treble** (−12..+12 dB, shelving at 120 Hz / 6 kHz, `set_channel_eq`) and **Reverb** send (0–100 %, `set_channel_reverb`). Slider drags are debounced (80 ms, one command per control) and shown immediately; a rejected change rolls back to the PC's state and shows a translated error.
   - **Vocal removal** (`set_channel_vocal_removal`), only on stereo music channels: removes centre-panned vocals and keeps the bass, for karaoke from ordinary songs.
   - **Measure latency** (microphone channels, `measure_latency`): the speaker plays a short test sound for about 3 s and the dashboard polls `host_status().latency`. The result (≈N ms, with the time) shows in the dialog and as a small timer value on the strip until another sender takes the slot. Failures are explained: test sound not heard (move the phone closer / unmute it), channel disconnected, or timeout. Only one measurement runs at a time.
   - **Reset channel** (`reset_channel`: defaults and the device is forgotten, mute untouched) and **Forget this device** (`forget_device`, with a confirmation; only for senders that identified themselves).
   **Remembered devices** in Desktop settings lists the remembered senders (`remembered_devices`, up to 64) with a Forget button each.

Change the microphone speaker in the dashboard while Host runs; its network sockets and session table are retained while the audio stream is replaced. There may be a brief audio pause. An unavailable selection leaves the previous stream running; a failed start attempts to restore it. Language changes update the dashboard immediately without restarting Host. Music played by other apps uses their own (normally the Windows default) output, independently of the microphone selector. After an output device error or network change, choose an available device and restart Host. The PC does not create a hotspot; use your router or Windows Mobile Hotspot. No microphone permission is needed on the PC because it only receives audio. Microphone input gain and voice effects remain in the sender app; bass/treble, reverb send and vocal removal per channel are applied on this PC (channel settings).

## Architecture and validation

The dashboard (`frontend/`, React + TypeScript + Tailwind CSS v4 + shadcn/ui, dark zinc theme from `docs/MIXER.md`) is built by Vite into `dist/` (Tauri `frontendDist`; `beforeBuildCommand` runs `npm run build:ui`, so `npm run build` always ships a fresh bundle). Everything is bundled offline under the strict CSP in `tauri.conf.json`: no remote scripts, styles or fonts. Libraries that inject `<style>` at runtime reuse the nonce Tauri stamps on the empty `<style>` in `frontend/index.html` (`frontend/src/csp.ts`). It calls narrowly scoped Rust commands through `window.__TAURI__.core.invoke`. Debug Rust builds (`cargo test`/`clippy`) use `devUrl` and do not need `dist/`. Rust owns UDP discovery/control, an 8-slot session table (`MAX_MICS`), mDNS advertisement, lifecycle and CPAL output. The app has a single window (the dashboard). No UDP or PCM is handled in JavaScript.

`native/mixer.cpp` compiles the existing `app/src/main/cpp/AudioCore.h` and `PlayoutBuffer.h`: packet validation, big-endian PCM, bounded SPSC queues, duplicate/reorder handling, adaptive buffering, drift correction and summing. It does not compile Android JNI/Oboe. Both builds use the same headers. The network worker is the sole queue producer and the CPAL callback is the sole consumer. Callbacks allocate no memory, take no locks and perform no network I/O.

Rust tests cover Android-compatible handshake retries, full/timeout/BYE, spoofed control source and audio source/session validation. Tests cross the C ABI and verify PCM output, stereo duplication, malformed packets and stale queued audio on reconnection, and that master mute outputs silence without building a backlog. Existing C++ playout tests continue in Android CI. Real phone-to-PC audio, firewall/mDNS discovery and output-device behavior need manual hardware validation using the steps above. Packet counters are not mouth-to-speaker latency measurements. The existing unencrypted LAN protocol requires a trusted network.

## App icon

`docs/brand/logo.svg` (monochrome microphone) is the source of truth. `npm run icons` copies it to `src-tauri/icons/icon.svg` and `frontend/public/favicon.svg` and uses the Tauri CLI to generate the Windows ICO and 256 px PNG. The dashboard header and About page draw the same logo. Development and release build commands regenerate the icons automatically. Generated intermediate platform icons stay in the ignored `.desktop-tools/desktop-icons/` folder.

## Discovery fallback

PC responds to `KL1 DISCOVER` on both UDP 40101 and 40100, always returning `KL1 HOST KaraokeLink PC` to the microphone's ephemeral source port. mDNS address advertisement follows the current interfaces. Android's fallback probes only IPv4 peers on its connected Wi-Fi, at most the local /24 per interface (smaller prefixes are respected); it excludes its own address and network/broadcast addresses, spaces probes 15 ms apart, and runs less often once players are known. No Internet service or manual IP is used for this path. A player is listed only after its actual reply, and stale confirmed addresses expire after five seconds.

Automated checks include five-locale key/placeholder coverage, language changes with connected microphones, live output IPC, failed/missing-device selection, Rust route identity, and real UDP probes to both PC channels. Android regressions simulate a PC with broadcast and discovery-port replies unavailable, discover it through the control port, and confirm that it continues replying before the list expiry. Physical phone-to-PC discovery and actual Windows speaker switching still require hardware validation.

## Dashboard startup

`frontend/public/boot-error.js` is a classic script loaded before the bundle: until React mounts it writes a plain bilingual startup error (for example when the bundle fails to load), afterwards it forwards script errors to the dashboard, which shows the translated message. A React error boundary covers render failures. Vitest tests (`frontend/tests`, jsdom with a mocked Tauri bridge) cover automatic startup, reuse of a running host, saved-speaker fallback, startup failures, manual switch-On recovery, switch-Off persistence, tray/low-latency persistence, the master mute, every mixer command, the 0.6 channel settings (name fallback, debounced EQ/reverb, vocal removal only for stereo, rename/reset/forget with confirmation, latency measuring/done/failed with localized reasons, rollback on errors, remembered devices) and the update states (checking, up to date, available, downloading, installing, errors with retry, portable).

## Browser microphones and fixed dashboard

Scan the dashboard QR with a phone camera, open the HTTPS page, tap Start microphone and grant microphone access. No mobile app or login is required. Keep phone and PC on the same router and the page in the foreground; screen locking or background suspension can interrupt capture. Start, mute, stop, input gain, level meter and five languages are available. Browser and Android microphones share the same 8 slots. Use **About & help** in the dashboard header for About, the user manual and version history.

The desktop starts Host once automatically and shows a QR with its LAN addresses, TCP port 40103 and a per-run random key. Browsers that can reach the LAN pairing server (Chrome on Android) post their SDP offer to it directly. iPhone/Safari pair through the public ntfy.sh relay instead: `src/relay.rs` keeps a subscription to a topic derived from the QR key and exchanges AES-256-GCM encrypted offer/answer messages (see `web-mic/README.md`); the relay never sees PCM, keys or readable SDP, and if it is unreachable the LAN path keeps working and the dashboard shows a soft note. Native WebRTC receives unordered, unretransmitted encrypted data-channel packets directly in the LAN, without STUN/TURN. Allow the app through Windows Firewall on a private network; WebRTC uses dynamic UDP ports. Guest Wi-Fi/client isolation may block direct audio. Established audio can continue during a brief signaling outage. Each Host start generates a new QR key, so phones must scan again after a restart.

The dashboard disables resizing/maximizing. It adapts once to the monitor, between 900×600 and 1100×720 logical pixels. The main-device panel (Receive audio switch and output speaker) sits above the mixer: eight channel strips in a 4×2 grid, the All sound switch, muted badge and master volume. QR/pairing, tray settings, network addresses, uptime and counters have separate areas. Very small screens or high Windows scaling may require lower scaling. Click the tray icon to restore or select Quit to exit.

Browser PCM is resampled to mono 48 kHz in an AudioWorklet and encoded as existing KLA1 240-sample packets. A bounded event bridge routes browser and Android packets through the single host worker before the shared C++ mixer, preserving the single-producer queue contract.

Run `npm run test:browser` for installed Edge tests (BROWSER_PATH overrides the executable). It builds `dist/`, serves it with the Tauri CSP and a mocked bridge with 8 channels (microphone and music, Android and browser), and covers twenty language/layout cases (each language at both sizes, normal and muted, with the update notice visible) without overflow or clipped labels, the channel settings dialog (microphone with a measured latency, stereo music with vocal removal, unnamed sender) and the remembered devices dialog in every language at both sizes without scrolling or clipping, the latency measurement flow, the About/manual/history and update dialogs, update download progress, the Host, All sound and channel controls (mouse and keyboard), CSP violations and the startup-error fallback. Screenshots go to `.desktop-tools/desktop-*.png`. The web microphone has its own browser test in `web-mic/tests`. Native tests exercise actual DTLS/SCTP audio into the mixer, shared capacity and session ownership. Web tests cover 44.1/48/96 kHz resampling, version-history parsing and relay encryption vectors shared with Rust. Physical phone interoperability, Windows tray behavior and audible latency still require hardware testing.

The HTTPS source is in [web-mic/](../web-mic/README.md). It builds independently of APK and EXE; desktop builds include web-mic/origin.txt.
