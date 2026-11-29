# KaraokeLink PC Host (Tauri 2)

Windows host for the existing Android microphone app. Android remains in `../app/` and builds with Gradle. This folder builds independently with Tauri; building the APK does not require Node or Rust.

## Build on Windows

Install [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/): Rust stable with the MSVC toolchain, Visual Studio C++ Build Tools (Desktop development with C++ and Windows SDK), Microsoft Edge WebView2, and Node.js LTS.

```powershell
cd desktop
npm ci
npm run dev       # development build
npm test          # protocol and native audio bridge tests
npm run build     # release EXE plus NSIS setup EXE
# or: npm run build:exe  # application EXE only
```

Application: `src-tauri/target/release/karaokelink-desktop.exe`.
Installer: `src-tauri/target/release/bundle/nsis/*-setup.exe`.
The application EXE needs WebView2 installed; the installer handles that prerequisite.

The **KaraokeLink Release** workflow runs on PRs, pushes to main, or manual dispatch. It calls the reusable Windows workflow and builds Android and Windows in parallel with one selected release version. After both builds and all checks pass on main, the same GitHub Release contains the APK, `KaraokeLink-<version>-windows-x64.exe`, `KaraokeLink-<version>-windows-x64-setup.exe`, and one `SHA256SUMS.txt` covering all three files. Download the installer from [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest). PRs validate and build without publishing. Windows outputs are also retained as the **KaraokeLink-Windows-<version>-x64** Actions artifact. CI overrides the Tauri release version without changing the committed development version or dependency lockfiles.

From the repository root, `powershell -File scripts/build.ps1` builds both the debug APK and Windows installer. Use `-Target Android` or `-Target Desktop` for one platform.

## Use

1. Connect the PC and Android microphone phones to the same trusted Wi-Fi/LAN.
2. Select the desired speaker in Windows before starting. This first desktop version requires a mono/stereo output supporting 48 kHz float audio. Wired/USB speakers are preferable for live singing.
3. Start KaraokeLink Desktop, press **เปิด Host**, and allow the app through Windows Firewall on your private network when Windows prompts. Discovery/control/audio use inbound UDP 40101/40100/40102; mDNS uses UDP 5353.
4. In the Android app choose microphone mode and **KaraokeLink PC**. Up to two microphones can connect. If discovery fails, enter an IPv4 address shown in the PC dashboard using Android's Connect by IP.
5. Open an HTTPS music page using the dashboard. Music has a separate window and site volume; Windows mixes it with native microphone output. Browser/site/DRM policies still apply; another browser can also play music through the same output.
6. Stop Host or close the dashboard to release audio, sockets, discovery, and microphone sessions. Closing only the music window keeps microphones running.

After changing Windows audio output, unplugging a device, or switching networks, stop and restart Host. The PC does not create a hotspot; use your router or Windows Mobile Hotspot. No microphone permission is needed on the PC because it only receives audio. Microphone gain/effects remain in the Android app; the desktop slider controls the combined microphone bus.

## Architecture and validation

The static local dashboard calls narrowly scoped Rust commands. Rust owns UDP discovery/control, a two-peer session table, mDNS advertisement, lifecycle and CPAL output. HTTPS music pages run in a separate window without dashboard capabilities. No UDP or PCM is handled in JavaScript.

`native/mixer.cpp` compiles the existing `app/src/main/cpp/AudioCore.h` and `PlayoutBuffer.h`: packet validation, big-endian PCM, bounded SPSC queues, duplicate/reorder handling, adaptive buffering, drift correction and summing. It does not compile Android JNI/Oboe. Both builds use the same headers. The network worker is the sole queue producer and the CPAL callback is the sole consumer. Callbacks allocate no memory, take no locks and perform no network I/O.

Rust tests cover Android-compatible handshake retries, full/timeout/BYE, spoofed control source and audio source/session validation. Tests cross the C ABI and verify PCM output, stereo duplication, malformed packets and stale queued audio on reconnection. Existing C++ playout tests continue in Android CI. Real phone-to-PC audio, firewall/mDNS discovery, WebView music and output-device behavior need manual hardware validation using the steps above. Packet counters are not mouth-to-speaker latency measurements. The existing unencrypted LAN protocol requires a trusted network.

## App icon

The Android launcher at `app/src/main/res/drawable/ic_launcher.xml` is the source of truth. `npm run icons` converts its exact paths and colors to SVG and uses the Tauri CLI to generate the Windows ICO and 256 px PNG. The dashboard and favicon use the same SVG. Development and release build commands regenerate the icons automatically. Generated intermediate platform icons stay in the ignored `.desktop-tools/desktop-icons/` folder.
