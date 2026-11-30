# KaraokeLink

🌐 [ไทย](README.md) · **[English](README.en.md)** · [简体中文](README.zh-CN.md) · [Tiếng Việt](README.vi.md) · [Bahasa Indonesia](README.id.md)

[![Build](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml/badge.svg)](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml)
[![Release](https://img.shields.io/github/v/release/saycodedevelop/FREEMIC)](https://github.com/saycodedevelop/FREEMIC/releases/latest)

Turn phones into wireless karaoke microphones for a party at home.
One Android phone or a Windows PC plays the music through the speaker, and up to **8 phones** sing at once over the same Wi-Fi.
No account and no server of our own: the microphone audio stays on your local network.

Developed by **saycode development**

**[Download the latest release](https://github.com/saycodedevelop/FREEMIC/releases/latest)** · [Version history](CHANGELOG.md)

| Use on | Download / open |
|---|---|
| 📱 Android 9+ phone (player and microphones) | `KaraokeLink-<version>.apk` from [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 💻 Windows x64 PC (player) | Installer `…-windows-x64-setup.exe` or portable `…-windows-x64.exe` from [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 🎤 Web microphone for iPhone or Android (no install, works with the PC) | [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/) · open it by scanning the QR code in the PC app |

## Screenshots

<table><tr>
<td><img src="docs/screenshots/home.png" width="185" alt="Choose player or microphone"></td>
<td><img src="docs/screenshots/microphone.png" width="185" alt="Microphone screen while connected"></td>
<td><img src="docs/screenshots/mixer.png" width="185" alt="Audio mixer"></td>
<td><img src="docs/screenshots/getting-started.png" width="185" alt="Three-step getting started guide"></td>
</tr></table>

Android app screens rendered with sample data and the Thai interface.

## Get started

**1. Android phone as the player + Android phones as microphones**

1. Install the same APK on every phone and connect them all to the same Wi-Fi.
2. On the phone connected to the speaker, tap **Start music player**, search for a song (or paste an HTTPS link) and press play on the video.
3. On each singer's phone, tap **Use this phone as a mic**, allow microphone and notifications, choose the player and wait for **Microphone ready**.

**2. Windows PC as the player + phones as microphones**

1. Install and open KaraokeLink on the PC. Host starts by itself. When Windows Firewall asks, allow it on Private networks.
2. Android phones with the app: tap **Use this phone as a mic** and choose **KaraokeLink PC**.
3. Phones without the app (iPhone or Android): scan the QR code on the PC screen to open the web microphone.
4. Play music on the PC from any app or browser (YouTube, Spotify and so on). Windows mixes it with the microphones.

**3. Web microphone on iPhone or Android (needs the PC app)**

1. Connect the phone to the same Wi-Fi as the PC and scan the PC's QR code (Camera on iPhone, Chrome on Android).
2. Tap **Start microphone** and allow the microphone (on Android Chrome, also allow Local Network access).
3. Keep the page open and in front while you sing.

On Android, a 3-step guide appears the first time. Skip it, or reopen it any time with the **?** button at the top.

---

_Tap a topic below to expand it._

<details>
<summary><b>Finding the player and connecting by IP</b></summary>

Microphone phones find players and the PC on the same Wi-Fi automatically (mDNS, UDP broadcast and, if those get no answer, a short unicast scan of the local Wi-Fi subnet). The list shows each player's maker, model and IP. Finding a PC this way can take a few seconds.

If the player does not appear:

1. Check the player is open and both devices use the same Wi-Fi, then tap **Search again**.
2. On an Android player, tap its status box to see its IP address. On the PC, the IP is listed under **Connect by IP**.
3. On the microphone phone, open **Connect by IP** and type that address.

Guest Wi-Fi, AP/client isolation, some phone hotspots and VPNs stop devices from talking to each other.

</details>

<details>
<summary><b>Web microphone (iPhone and Android)</b></summary>

The web microphone is a page at [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/). It works with the **Windows PC app only** (not with an Android player). Open it by scanning the QR code in the PC app: the code carries the PC's local addresses and a one-time key. It has Start, Mute, Stop, a gain slider, a level meter and five languages.

- **Android (Chrome):** the page connects straight to the PC on your LAN. Chrome asks for **Local Network** access the first time; allow it together with the microphone.
- **iPhone (Safari):** Safari does not let the page reach the PC on the LAN directly, so pairing goes through the public [ntfy.sh](https://ntfy.sh) relay instead. Pairing messages are end-to-end encrypted (AES-256-GCM) with the key in the QR code, so the relay only sees unreadable data. Both the phone and the PC need internet for those few seconds. iPhone support is new.
- **Either way**, internet is only needed to open the page and to pair. The audio itself goes directly from the phone to the PC over your local network (WebRTC, encrypted), with no STUN/TURN servers.
- ntfy.sh limits anonymous use per public IP (currently about 250 messages a day). One iPhone pairing uses 3 messages, so a home on one internet connection gets roughly 80 iPhone pairings per day. Android direct pairing uses none.
- Keep the page in front while singing; locking the screen or switching apps can stop the browser's microphone. The page asks the browser to keep the screen on while it is live.
- Each new Host start creates a new QR code. If the PC was restarted, scan again.

</details>

<details>
<summary><b>Windows PC host</b></summary>

- **Requirements:** Windows x64. The installer (`…-windows-x64-setup.exe`) takes care of Microsoft Edge WebView2; the portable `…-windows-x64.exe` needs WebView2 already installed.
- **Firewall:** allow KaraokeLink on **Private** networks when Windows asks, and make sure your Wi-Fi is set as a Private network. It uses UDP 40100 (control), 40101 (discovery), 40102 (Android audio), TCP 40103 (web microphone pairing) and UDP 5353 (mDNS). Web microphone audio uses WebRTC on dynamic UDP ports.
- **Host** starts automatically when the app opens. Turn the **Run Host** switch Off to free the speaker and the network; it stays off until you turn it On again.
- **Microphone speaker:** choose the speaker for the microphones (it is remembered). **Refresh devices** after plugging in a USB speaker. The speaker must support 48 kHz audio. You can switch while Host is running; there may be a short gap.
- **Combined microphone volume** (0–200%) sets the level of all microphones together. Each singer adjusts their own volume and effects on their phone.
- **Microphone sound switch:** turn it Off to silence every microphone on the PC at once without disconnecting anyone (a **Muted on PC** badge shows). Microphones are always audible again after the app restarts.
- **Music:** play music from any app or browser on the PC. Windows mixes music and microphones.
- **System tray:** with **Close / minimize to system tray** on (the default), closing or minimizing hides the window and Host keeps running. Click the tray icon or choose **Show KaraokeLink** to bring it back, and **Quit** to exit.
- **One copy at a time:** opening KaraokeLink again brings the running window to the front (also when it is hidden in the tray) instead of starting a second copy.
- The PC does not create a Wi-Fi hotspot; use your router or Windows Mobile Hotspot. The PC does not need microphone permission because it only receives audio.

More detail: [desktop/README.md](desktop/README.md).

</details>

<details>
<summary><b>Up to 8 microphones, and why the limit</b></summary>

One player (Android phone or PC) takes up to **8 microphones** at the same time. On the PC, Android and web microphones share those 8 places. The player shows how many are connected (for example **3/8**). A 9th microphone is told the player is full. Each microphone connects and stops on its own.

Why 8: each microphone sends 200 packets per second of 504 bytes (5 ms of 48 kHz mono audio each), about 0.8 Mbps of audio and roughly 1 Mbps on Wi-Fi with overhead, all the time. Eight microphones add up to about 8 Mbps of steady, delay-sensitive traffic. More than that makes crackling and delay more likely on ordinary home Wi-Fi. With many singers, stay close to the router, use 5 GHz if you can, and avoid busy guest networks.

</details>

<details>
<summary><b>Screen off and background (Android)</b></summary>

- **Microphone phone:** once connected, keep singing with the screen off or another app open. A notification shows the microphone is on. Tap **Mute mic** in the app to pause your voice while staying connected (tap again to sing). To finish, tap **Disconnect** in the app or **Stop mic** in the notification.
- **Player phone:** a background service keeps the microphones, network and app hotspot running with the screen off or another app open. Stop it with **Stop player** in the notification or by confirming the return to Home. Some music websites pause themselves in the background; use **Lock touch** to keep the page in front instead.
- Neither the microphone nor the player starts again by itself after a reboot or after Android closes the app.

</details>

<details>
<summary><b>Player hotspot and Wi-Fi QR code (Android)</b></summary>

No shared Wi-Fi? Let the player create one: **Sound settings → Player Wi-Fi hotspot → Create player Wi-Fi**. Allow the requested permission (Nearby devices on Android 13+, Location on older Android). The screen then shows the Wi-Fi name, password and a **Wi-Fi QR code**.

On each microphone phone, open Wi-Fi settings, tap the QR scanner, scan the code and confirm. If asked, stay connected without internet. Then return to KaraokeLink and choose the player. The code is made on the phone; KaraokeLink needs no camera permission.

- This hotspot does not share internet. Online music on the player may need mobile data, and some phones drop their current Wi-Fi.
- For internet sharing or 5 GHz, use **Open system hotspot settings** instead.
- A phone hotspot may accept fewer than 8 devices.
- The hotspot stops when you stop the player or return to Home.

</details>

<details>
<summary><b>Low latency mode (Android player)</b></summary>

**Low latency mode** is on by default (in the player's **Sound settings**). It starts the receive buffer at 15 ms instead of 30 ms and uses a 2-burst output buffer instead of 4. Buffers still grow automatically when the network is unsteady. These are buffer sizes, not the total delay from mouth to speaker.

The PC app has the same option, **Low-latency microphones** in its settings (on by default); turn it off if voices crackle on the PC speaker.

If voices crackle or drop out, turn it off. To compare delay, set **Added mic delay** to 0 and turn off echo/reverb on the microphone. More tips: [delay testing guide (Thai)](docs/LATENCY.md).

</details>

<details>
<summary><b>Full screen and touch lock (Android player)</b></summary>

- **Full screen** (lower right of the music page) enlarges the page without reloading the song. A video's own full-screen button also works. Press Back to return; microphones stay connected.
- **Lock touch** covers the screen with a black layer so taps and Back do nothing. Press and hold **Hold to unlock** to leave. The power button still turns off the screen.

</details>

<details>
<summary><b>Sound and network notes, limitations</b></summary>

- On the microphone phone: volume, echo and reverb, plus **Advanced voice settings** (noise gate, off by default; echo delay and feedback; bass, mid and treble). Choose a built-in, wired or USB mic in **Mic and device settings** before connecting.
- On the Android player: **Sound settings** has the **Audio mixer** (master microphone volume and music volume on supported websites), speaker output and network info.
- Use wired or USB speakers for live singing. **Bluetooth adds delay** that depends on the device and cannot be removed; **Added mic delay** only adds delay.
- The player smooths out network hiccups (reordering, adaptive buffering, short-loss fading, clock-drift correction), but busy Wi-Fi still causes dropouts.
- RTT and queue numbers in the advanced settings describe the network, not the delay from mouth to speaker.
- **Android microphone audio is not encrypted** on the LAN (plain UDP). Use it on a network you trust. Web microphone audio is encrypted by WebRTC (DTLS).
- Guest Wi-Fi, AP/client isolation and VPNs can block discovery and audio.
- Music comes from websites in a browser view; some sites limit playback in apps, in the background or in full screen. Only HTTPS links open.

</details>

<details>
<summary><b>Privacy</b></summary>

- No account, no sign-in and no database of our own.
- Microphone audio travels only inside your local network, from the phone to the player.
- The internet is used for the music websites you open, for loading the web microphone page (served by GitHub Pages) and, for iPhone/Safari, for the few seconds of encrypted pairing through ntfy.sh.
- The PC app only receives audio and never asks for microphone access.

</details>

<details>
<summary><b>Languages</b></summary>

The Android app, PC app and web microphone are in Thai, English, Simplified Chinese, Vietnamese and Indonesian.

- **Android:** follows the phone language (English if not supported). Choose **Language** on Home, or use Android 13+ app-language settings. Change it before starting a session.
- **PC:** pick the language at the top of the window (System or one of the five); it is remembered.
- **Web microphone:** follows the browser language; change it with the selector at the top.

</details>

<details>
<summary><b>About, User manual and Version history in the apps</b></summary>

- **Android:** on the Home screen, below the two roles: **User manual**, **Version history** and **About KaraokeLink** (version number and links).
- **PC:** the **About & help** button at the top of the window, with About, User manual and Version history tabs.
- **Web microphone:** links at the bottom of the page.

Version history in all three is read from [CHANGELOG.md](CHANGELOG.md) and shown in the app's language.

</details>

<details>
<summary><b>Install and upgrade</b></summary>

- Download from [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest): `KaraokeLink-<version>.apk`, `KaraokeLink-<version>-windows-x64-setup.exe`, `KaraokeLink-<version>-windows-x64.exe` and `SHA256SUMS.txt` to check them.
- The APK is a release build signed with a permanent key. Old preview builds used a different key, so uninstall them once; after that, new releases install over the old one.
- Keep the PC and all phones on the same version.

</details>

<details>
<summary><b>For developers</b></summary>

**Android** (`app/`): JDK 17 or 21 (Gradle 8.11 does not run on JDK 25), Android SDK 35, NDK 27.0.12077973 and CMake 3.22.1. Set `JAVA_HOME` and `ANDROID_HOME`, then:

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
```

Debug APK: `app/build/outputs/apk/debug/app-debug.apk`.

**Windows PC** (`desktop/`, Tauri 2): Rust stable (MSVC), Visual Studio C++ Build Tools with the Windows SDK, WebView2 and Node.js LTS.

```powershell
cd desktop
npm ci
npm run dev        # development build
npm test           # Rust protocol and native audio tests
npm run test:ui    # dashboard UI tests
npm run build      # release EXE + NSIS installer
```

Both at once from the repository root: `powershell -File scripts/build.ps1` (`-Target Android` or `-Target Desktop` for one).

**Web microphone** (`web-mic/`): Node 24+, `npm test` and `npm run build` (copies `public/` to `dist/`).

**Release flow:** every push to `main` picks one shared version number, builds and tests Android and Windows in parallel, and only when everything passes publishes one GitHub Release with the signed APK, both EXEs, `SHA256SUMS.txt` and five-language notes made from the `[Unreleased]` part of [CHANGELOG.md](CHANGELOG.md). Pull requests only build and test. The web microphone is deployed to GitHub Pages by its own workflow.

Docs: [Architecture](docs/ARCHITECTURE.md) · [LAN protocol (Thai)](docs/PROTOCOL.md) · [Device testing](docs/TESTING.md) · [Release process](docs/RELEASING.md) · [Delay testing (Thai)](docs/LATENCY.md) · [User guide (Thai)](docs/USER_GUIDE.md) · [PC host](desktop/README.md) · [Web microphone](web-mic/README.md)

</details>
