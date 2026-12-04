# KaraokeLink

🌐 **[English](README.md)** · [ไทย](README.th.md) · [简体中文](README.zh-CN.md) · [Tiếng Việt](README.vi.md) · [Bahasa Indonesia](README.id.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md)

[![Build](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml/badge.svg)](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml)
[![Release](https://img.shields.io/github/v/release/saycodedevelop/FREEMIC)](https://github.com/saycodedevelop/FREEMIC/releases/latest)

A wireless karaoke mixer made of phones, for a party at home.
One Android phone or Windows PC is the **main device**: it is connected to the speaker and mixes up to **8 channels**.
Other phones are **senders**: each sends its **Microphone** or **Music & instruments** from apps on the phone over the same Wi-Fi.
No account and no server of our own: the audio stays on your local network.

Developed by **saycode development** · 💵 [Support the developer](docs/SUPPORT.md)

License [MIT](LICENSE) · [Code signing policy](CODE_SIGNING_POLICY.md) · [Privacy policy](docs/PRIVACY.md#en) · [Terms of use](docs/TERMS.md#en) · If Windows shows "Windows protected your PC", choose **More info → Run anyway** (the files are not certificate-signed yet; this is in progress)

**[Download the latest release](https://github.com/saycodedevelop/FREEMIC/releases/latest)** · [Version history](CHANGELOG.md)

| Use on | Download / open |
|---|---|
| 📱 Android 9+ phone (main device and senders; sending music needs Android 10+) | `KaraokeLink-<version>.apk` from [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 💻 Windows x64 PC (main device) | Installer `…-windows-x64-setup.exe` or portable `…-windows-x64.exe` from [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 🎤 Web microphone for iPhone or Android (no install, works with a PC main device) | [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/) · open it by scanning the QR code in the PC app |

## Screenshots

<table><tr>
<td><img src="docs/screenshots/android-start-en.png" width="185" alt="Start screen: choose Main device or Sender"></td>
<td><img src="docs/screenshots/android-mixer-en.png" width="185" alt="Android main device mixer"></td>
<td><img src="docs/screenshots/android-mic-en.png" width="185" alt="Microphone sender while connected"></td>
<td><img src="docs/screenshots/android-music-en.png" width="185" alt="Music & instruments sender"></td>
</tr></table>

<table><tr>
<td><img src="docs/screenshots/pc-mixer-en.png" width="560" alt="PC main device mixer"></td>
<td><img src="docs/screenshots/web-mic-en.png" width="185" alt="Web microphone"></td>
</tr></table>

Android app, PC app and web microphone rendered with sample data · [User guide (Thai)](docs/USER_GUIDE.md)

## Get started

**1. Android phone as the main device + Android phones as senders**

1. Install the same APK on every phone and connect them all to the same Wi-Fi (no Wi-Fi? the main device can create one in its **Connect** tab).
2. On the phone connected to the speaker, tap **Use as main device** and keep the app open. Every sender that connects gets its own strip in the **Mixer** tab.
3. On each singer's phone, tap **Use as sender** → **Send microphone**, allow microphone and notifications, choose the main device and wait for **Microphone ready**.
4. On a phone that plays music (Android 10+), tap **Use as sender** → **Send music & instruments**, choose the main device, tap **Start now** when Android asks to share the screen, then play music in any app.

**2. Windows PC as the main device + Android senders and web microphones**

1. Install and open KaraokeLink on the PC. It starts receiving by itself. When Windows Firewall asks, allow it on Private networks, then choose the **Output speaker**.
2. Android phones with the app: tap **Use as sender**, pick **Microphone** or **Music & instruments**, and choose **KaraokeLink PC**.
3. Phones without the app (iPhone or Android): scan the QR code on the PC's **Scan to connect** card to open the web microphone.
4. Play music on the PC from any app or browser (YouTube, Spotify and so on) and Windows mixes it with the mixer output, or send it from a phone as **Music & instruments**.

**3. Web microphone on iPhone or Android (needs a PC main device)**

1. Connect the phone to the same Wi-Fi as the PC and scan the PC's QR code (Camera on iPhone, Chrome on Android).
2. Tap **Start microphone** and allow the microphone (on Android Chrome, also allow Local Network access).
3. Keep the page open and in front while you sing.

On Android, a 3-step guide appears the first time. Skip it, or reopen it any time with the **?** button at the top.

---

_Tap a topic below to expand it._

<details>
<summary><b>Main device, senders and channels</b></summary>

- The **main device** is connected to the speaker (an Android phone or a Windows PC). It receives every sender and mixes them through the speaker. It has no built-in music player.
- A **sender** sends one channel to the main device: **Microphone** (the APK or the web microphone) or **Music & instruments** (the APK on Android 10+).
- Each mixer channel shows its kind (microphone or music), IP address, a level meter and the approximate buffer (≈ ms). Set its volume from 0 to 200% and tap **Mute** to silence it without disconnecting. A new sender in a slot starts at 100% and unmuted.
- **Master volume** above the channels sets the whole mix.
- All sound is processed on the main device. Each channel's volume, bass/treble, reverb and mute are one shared setting, adjustable on the main device and on the microphone phone itself (either side moves the other; the main device decides). Phones always send their plain microphone.

</details>

<details>
<summary><b>Finding the main device and connecting by IP</b></summary>

Senders find Android and PC main devices on the same Wi-Fi automatically (mDNS, UDP broadcast and, if nobody answers yet, a short unicast sweep of the local Wi-Fi subnet). The list shows each device's maker, model and IP address. Finding a PC this way can take a few seconds.

If the main device does not appear:

1. Check that the main device is running and every device is on the same Wi-Fi, then tap **Search again**.
2. On an Android main device, read the IP in the **Connect** tab (or under the status at the top). On the PC, look under **Connect by IP**.
3. On the sender, open **Connect by IP** and enter that address.

Guest Wi-Fi, AP/client isolation, some phone hotspots and VPNs can stop devices from reaching each other.

- **Scan QR code (Android):** on the sender tap **Scan QR code** and scan the QR on the Android main device's **Connect** tab or the web microphone QR in the PC app to connect at once, even when the network blocks automatic discovery.

</details>

<details>
<summary><b>Music & instruments (Android 10+)</b></summary>

A **Music & instruments** sender sends what other apps on the phone are playing (a music app, a piano or drum app and so on) to the main device on its own channel.

- Android asks to share or record the screen **on every connection**. Tap **Start now**. Only the audio is used; the screen is never recorded.
- Some apps (often streaming and DRM apps) block audio capture and stay silent. The app warns you when no sound arrives for a while; try another app.
- Phone calls are never captured. **Silence this phone while sending** (on by default) sets the sender's media volume to 0 while it sends; on phones that also mute the captured audio, the app restores the volume and suggests earphones.
- Music is sent in **stereo** (about twice a microphone's Wi-Fi use); a 0.5.0 main device receives mono.
- The main device must run KaraokeLink 0.5 or newer. With a 0.4 main device the app asks you to update the main device after the connection attempt times out.
- Android 9 cannot send music (the button is disabled with an explanation), but it can still be a main device or a microphone sender.
- Stopping the share from the system notification stops the music. Choose the main device again to continue.

</details>

<details>
<summary><b>Web microphone (iPhone and Android)</b></summary>

The web microphone is the page [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/). It is a **Microphone** sender that works **only with a Windows PC main device** (not with an Android main device). Open it by scanning the QR code in the PC app; the code carries the PC's LAN address and a one-time key. The page has start, mute and stop buttons, volume, bass, treble and reverb sliders for its channel (synced with the PC), a level meter, a **Diagnostics** section and 14 languages.

- **Android (Chrome):** the page connects straight to the PC on the LAN and reads the voice directly from the microphone for less delay. The first time, Chrome asks for **Local Network** access; allow it together with the microphone.
- **iPhone (Safari):** Safari does not let web pages reach a PC on the LAN directly, so pairing goes through the public [ntfy.sh](https://ntfy.sh) relay instead. Pairing messages are end-to-end encrypted (AES-256-GCM) with the key in the QR code, so the relay only sees unreadable data. Both the phone and the PC need internet for those few seconds.
- **Both** use the internet only to load the page and to pair. The audio goes straight from the phone to the PC on the LAN (encrypted WebRTC), without STUN/TURN servers.
- ntfy.sh limits anonymous use per public IP address (currently about 250 messages a day). One iPhone pairing uses 3 messages, so a home on one internet connection can pair iPhones about 80 times a day. Direct pairing on Android does not use this quota.
- Keep the page open and in front while you sing. Locking the screen or switching apps can make the browser stop the microphone. While active, the page asks the browser to keep the screen on.
- Every time receiving restarts on the PC, the QR code changes. If the PC was just restarted, scan again.

</details>

<details>
<summary><b>Windows PC main device</b></summary>

- **Requirements:** Windows x64. The installer (`…-windows-x64-setup.exe`) takes care of Microsoft Edge WebView2; the portable `…-windows-x64.exe` needs WebView2 to be installed already.
- **Firewall:** when Windows asks, allow KaraokeLink on **Private** networks and set the PC's Wi-Fi to Private. The app uses UDP 40100 (control), 40101 (discovery), 40102 (Android audio), TCP 40103 (web microphone pairing) and UDP 5353 (mDNS). Web microphone audio uses WebRTC over random UDP ports.
- **Receive audio** switch: on by default when the app opens. Turn it off to release the speaker and network (it stays off until you turn it on again).
- **Output speaker:** every mixer channel plays through this speaker (remembered). Press **Refresh devices** after plugging in a USB speaker. It must support 48 kHz audio. You can change it while receiving; sound may pause briefly.
- **8-channel mixer:** each channel card shows its kind (Microphone or Music & instruments), source (Android or Browser), IP address, level meter, buffer, a 0–200% volume slider and a mute button.
- **Master volume** sets the whole mix. Switch **All sound** off to silence every channel on the PC at once without disconnecting anyone; sound is always on again after the app restarts.
- **Mute all mics (0.8)** silences every microphone at once for a break or an announcement while the music keeps playing; the same button unmutes them all. On the PC, Desktop settings (low-latency mode, remembered devices) is the gear button in the header; the **Scan to connect** card holds the QR, Built-in Wi-Fi and the IP addresses.
- **Audio transport (0.8.3):** in Desktop settings (PC) or the Settings tab (Android). **Auto** (default) sends uncompressed sound and switches a phone whose sound keeps dropping out to compressed Opus; **Lowest latency** never compresses; **Save Wi-Fi** compresses every 0.8.3+ phone (about a sixth of the data, half the packets, ~7 ms more delay) for a crowded or distant Wi-Fi. **Music quality** Standard / High sets the bitrate of compressed music. Older phones and the web microphone always send uncompressed. Compressed channels show **Opus**. From 0.8.7 (phone and main device) every compressed packet also carries the one before it, so a single lost packet costs nothing; compressed music asks for lost packets again; and **Auto** switches a phone only after its sound keeps dropping out for a while (3 of the last 6 five-second windows).
- **Music:** the PC has no built-in player. Play music in any app or browser on the PC (Windows mixes it in), or send it from a phone as Music & instruments.
- **Window buttons:** **–** minimizes to the taskbar, **Hide to tray** hides the window while receiving keeps running (click the tray icon to reopen it), **□** maximizes, **×** quits, asking first while senders are connected or a recording is running.
- **Single instance:** opening KaraokeLink again brings the existing window to the front (even from the tray) instead of starting a second copy.
- **In-app updates:** the installed version checks for new releases by itself (or press **Check for updates** in About & help); press **Update** to download, install and restart. Receiving audio stops for a moment and senders reconnect by themselves. The portable `…-windows-x64.exe` shows a link to the download page instead. The first version with in-app updates has to be installed manually once.
- No router, or it is far from the room? Turn on **Built-in Wi-Fi** on the **Scan to connect** card and the PC creates its own Wi-Fi (the Windows Mobile hotspot when the PC has internet, otherwise Wi-Fi Direct). The PC does not need microphone permission because it only receives audio.

More details: [desktop/README.md](desktop/README.md)

</details>

<details>
<summary><b>Up to 8 channels, and why the limit</b></summary>

One main device (Android phone or PC) takes up to **8 channels** at once. Microphones, Music & instruments senders and web microphones share these 8 places. The main device shows how many are connected (for example **3/8**). The ninth sender is told the main device is full. Each sender connects and stops on its own.

Why 8: each channel sends 200 packets of 504 bytes per second (5 ms of 48 kHz mono audio each). That is about 0.8 Mbps of audio, or about 1 Mbps on Wi-Fi with headers, sent continuously. Eight channels are therefore about 8 Mbps of steady, delay-sensitive traffic. Beyond that, a typical home Wi-Fi is more likely to crackle and lag. With many senders, stay close to the router, use 5 GHz if you can, and avoid busy guest networks.

</details>

<details>
<summary><b>Channel settings, latency and names</b></summary>

Tap the settings button on a channel in the main device's mixer (Android or PC) to open **Channel settings**.
- **Name:** senders send their name automatically (change your own in the Android app or web microphone). The main device can rename a channel, up to 32 characters.
- **Bass / Treble:** ±12 dB on every channel.
- **Reverb:** one shared reverb; each channel chooses how much it sends, 0–100%.
- **Echo (0.8):** one shared karaoke echo that repeats the voice every 200 ms and fades out, without delaying it; each channel chooses how much it sends, 0–100%. Like volume, bass/treble and reverb it is shared with the phone and the web microphone (main device 0.8 or newer).
- **Sound presets (0.8):** microphone channels: Natural, Warm, Bright, Room, Hall and Karaoke set bass, treble, reverb and echo in one tap; **Save as My sound** keeps your own on that device. From 0.8.1 phones and the web microphone show the same presets in their own channel controls.
- **Lower under voices (0.8):** music channels only, off by default: the music goes down 10 dB while someone sings or talks into a microphone and comes back about a second later; the channel shows **Lowered** meanwhile.
- **MC mic (talk-over, 0.8.8):** microphone channels, Helpers tab, off by default: while the MC's microphone talks, every music channel goes down 18 dB and comes back about 2 seconds after it stops; the music shows **Lowered** and the microphone **MC mic**. Remembered per device.
- Settings are grouped in three tabs: **Sound** (tone, reverb, echo, key, presets), **Helpers** (pop & wind filter, feedback suppression, auto level, vocal removal, lower under voices) and **Device** (name, buffer, latency, disconnect/ban, reset, forget).
- **Remove vocals:** stereo music channels only. Reduces vocals in the centre of the song while keeping the bass; works with songs whose vocals are centred.
- **Pop & wind filter · Feedback suppression · Auto level:** microphone channels only. Softens p/b pops, catches howling when a mic is near the speaker and notches just that frequency (no added delay), and brings quiet and loud singers closer in level (Off / Light / Medium). On by default.
- **Key:** music channels only. Move the key up or down ±6 semitones without changing the tempo; that channel gets about 20–35 ms of extra delay (microphone channels are not affected).
- **Measure latency:** microphone channels only. Tap **Measure latency**, then you have 5 seconds to hold the phone near the speaker (Cancel works). The main device plays 8 test sweeps over about 10 seconds (the channel is muted meanwhile and the sender briefly bypasses its own gate and effects) and shows the real round-trip delay in ms: speaker, air, microphone and Wi-Fi. If it can't measure, it says why, e.g. too quiet or too noisy.
- **Remembered devices:** the main device remembers name, volume, bass/treble, reverb and vocal removal for up to 64 senders and restores them on the next connection (mute is not remembered). Use **Reset channel** for defaults or **Forget this device** to delete what was remembered.

</details>

<details>
<summary><b>Recording</b></summary>

Tap **Record** next to master volume on the main device to save everything that goes to the speaker (microphones, music and effects) as an M4A file. A red dot and the elapsed time show while recording; tap **Stop** to save.

- **PC:** `Music\KaraokeLink`, with an Open folder button
- **Android 10+:** the Music/KaraokeLink folder
- **Android 9:** the app's own folder (removed when the app is uninstalled)
- When storage is nearly full, recording stops and the file is saved and still playable.

</details>

<details>
<summary><b>Screen off and background (Android)</b></summary>

- **Senders:** once connected, you can turn the screen off or switch apps. A notification shows that audio is being sent. **Mute mic** / **Mute music** pauses the sound while staying connected (tap again to resume). To stop sending, tap **Disconnect** in the app or **Stop mic** / **Stop music** in the notification.
- **Main device:** a background service keeps the mixer, the connections and the app hotspot alive with the screen off or another app open. Stop it with **Stop main device** in the app (with confirmation) or in the notification.
- Neither the main device nor senders start by themselves after a reboot or after Android closes the app.

</details>

<details>
<summary><b>Main device hotspot and Wi-Fi QR code (Android)</b></summary>

No shared Wi-Fi? Let the main device create one: **Connect** tab → **Create main device Wi-Fi**, then allow the requested permission (Nearby devices on Android 13+, or Location on older Android). The screen shows the Wi-Fi name, password and a QR code to join it.

On each sender, open Wi-Fi settings, tap the QR scan button, scan the code and confirm. If asked, stay connected without internet. Then return to KaraokeLink and choose the main device. The code is generated on the phone; the app does not need camera permission.

- This hotspot does not share internet, and some phones drop their current Wi-Fi.
- For internet sharing or 5 GHz, use **Open system hotspot settings** instead.
- Some phone hotspots accept fewer than 8 devices.
- The hotspot stops when the main device stops.

</details>

<details>
<summary><b>Low latency mode (Android and PC)</b></summary>

**Low latency mode** on an Android main device is on by default (in the **Mixer** tab). It lowers each channel's starting receive buffer from 30 to 15 ms. The buffer still grows by itself when the network is unstable. These numbers are buffer sizes, not total mouth-to-speaker delay.

The PC main device has **Low-latency mode** under **Desktop settings** (on by default) for the shortest PC buffer. Turn it off (stable mode) if sound crackles.

If voices crackle or drop out, turn the mode off. To compare delay, set **Added mic delay** on the Android main device to 0, or use **Measure latency** in Channel settings. See [Latency testing](docs/LATENCY.md).

</details>

<details>
<summary><b>Sound and network notes, limitations</b></summary>

- On a microphone sender: **Volume, Bass, Treble and Reverb** sliders for its own channel on the main device, and the mic mute (shared with the main device). The noise gate (off by default) is in **Mic and device settings**, where you also choose the built-in, wired or USB mic before connecting.
- On an Android main device: the **Settings** tab selects a wired/USB or Bluetooth output and holds advanced settings and connection info. Also select the matching speaker in Android's media output.
- For live singing, use a wired or USB speaker. **Bluetooth adds delay** that depends on the device and cannot be removed; **Added mic delay** can only add delay.
- The main device smooths over network hiccups (packet reordering, adaptive buffer, short concealment, clock drift correction), but a crowded Wi-Fi can still cause dropouts.
- RTT and queue values in the advanced settings are network information, not mouth-to-speaker delay.
- Microphones are 48 kHz mono; Music & instruments is 48 kHz stereo (mono to a 0.5.0 main device).
- **Audio from Android senders is encrypted** on the LAN since 0.9.1 (a new key for every connection, XChaCha20-Poly1305); a channel from an older app shows “Not encrypted” on the main device. Web microphone audio is encrypted by WebRTC (DTLS).
- Guest Wi-Fi, AP/client isolation and VPNs can prevent discovery or audio.

</details>

<details>
<summary><b>Privacy</b></summary>

- No account, no login and no database of our own.
- Audio travels only on your local network, from the senders to the main device.
- Music & instruments uses only the audio; the screen is never recorded or sent.
- The internet is used to load the web microphone page (hosted on GitHub Pages) and, for iPhone/Safari, for a few seconds of encrypted pairing through ntfy.sh.
- The PC app only receives audio and does not ask for microphone permission.
- The camera is used only to scan a connection QR code. The app asks for camera permission the first time you tap Scan; codes are read on the phone and images are never stored or sent.

</details>

<details>
<summary><b>Languages</b></summary>

The Android app, PC app and web microphone are available in 14 languages: Thai, English, Simplified Chinese, Vietnamese, Indonesian, Russian, Japanese, Korean, Spanish, Portuguese (Brazil), French, German, Hindi and Arabic (right to left). Version history and release notes are in the first 5; other languages show English.

- **Android:** follows the phone language (English if unsupported). Choose **Language** on the start screen, or use Android 13+ per-app language settings.
- **PC:** choose the language at the top of the window (System language or one of the 14 languages); it is remembered.
- **Web microphone:** follows the browser language; change it from the picker at the top of the page.

</details>

<details>
<summary><b>About, User manual and Version history in the apps</b></summary>

- **Android:** on the start screen: **User manual**, **Version history** and **About KaraokeLink** (version number and links).
- **PC:** the **About & help** button at the top of the window, with About, User manual and Version history tabs.
- **Web microphone:** About, User manual and Version history links at the bottom of the page.

All three read the version history from [CHANGELOG.md](CHANGELOG.md) and show it in the app language.

</details>

<details>
<summary><b>Install and upgrade</b></summary>

- Download from [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest): `KaraokeLink-<version>.apk`, `KaraokeLink-<version>-windows-x64-setup.exe`, `KaraokeLink-<version>-windows-x64.exe` and `SHA256SUMS.txt` to verify the files.
- The APK is a release build signed with a permanent key. Old preview builds used different keys, so uninstall once; after that, new releases update in place.
- Update the main device and every sender to the same version. 0.5 senders need a 0.5 main device; sending music to a 0.4 main device shows a message to update the main device.
- Since 0.5.0 the Android app no longer has the music player, YouTube search, full screen or touch lock. Send music from a Music & instruments sender or play it in an app on the PC.

</details>

<details>
<summary><b>Support the developer</b></summary>

KaraokeLink is free and open source. If it helps you, you can support development here.

- 💵 **USDT · BEP20 (BNB Smart Chain):** `0x8993da4718C78DCF237c219A8EF5EC8cBc48Bd38`
- 💵 **USDT · TRC20 (Tron):** `TNZcck1BLEaGZZi5wCrKqzuv3snpYbmRVK`

> ⚠️ Send only USDT on the network shown. Tokens sent on another network or other coins are lost and cannot be recovered.

</details>

<details>
<summary><b>For developers</b></summary>

The Opus codec (libopus v1.5.2) is a git submodule: clone with `git clone --recurse-submodules`, or run `git submodule update --init` in an existing clone, before building the Android or PC app.

**Android** (`app/`, Kotlin + Jetpack Compose + Oboe): JDK 17 or 21 (Gradle 8.11 cannot run on JDK 25), Android SDK 35, NDK 27.0.12077973 and CMake 3.22.1. Set `JAVA_HOME` and `ANDROID_HOME`, then run:

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
```

The debug APK is at `app/build/outputs/apk/debug/app-debug.apk`.

**Windows PC** (`desktop/`, Tauri 2 + React/shadcn): Rust stable (MSVC), Visual Studio C++ Build Tools with the Windows SDK, WebView2 and Node.js LTS.

```powershell
cd desktop
npm ci
npm run dev           # development build
npm test              # protocol and native audio tests (Rust)
npm run test:ui       # TypeScript check and UI tests (Vitest)
npm run test:browser  # build the UI and test it in a browser
npm run build         # build the React UI, then the EXE + NSIS installer
```

Build from the repository root: `powershell -File scripts/build.ps1` (Android debug APK and the PC app; pass `-Target Android` or `-Target Desktop` for one of them).

**Web microphone** (`web-mic/`, React/shadcn + Vite): Node 24 or later.

```powershell
cd web-mic
npm ci
npm test              # unit tests
npm run test:browser  # browser tests
npm run build         # build the page into dist/
```

**Releases:** every push to `main` picks one shared version number, builds and tests Android and Windows in parallel, and when everything passes creates a single GitHub Release with the signed APK, both EXE files, `SHA256SUMS.txt` and 5-language release notes from the `[Unreleased]` section of [CHANGELOG.md](CHANGELOG.md). Pull requests only build and test. The web microphone deploys to GitHub Pages with its own workflow.

Docs: [Mixer contract](docs/MIXER.md) · [Architecture](docs/ARCHITECTURE.md) · [LAN protocol](docs/PROTOCOL.md) · [Device testing](docs/TESTING.md) · [Releasing](docs/RELEASING.md) · [Latency testing](docs/LATENCY.md) · [User guide (Thai)](docs/USER_GUIDE.md) · [PC app](desktop/README.md) · [Web microphone](web-mic/README.md)

</details>
