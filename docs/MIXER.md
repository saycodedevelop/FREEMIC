# KaraokeLink 0.5/0.6 mixer contract

Shared contract for the 0.5.0 redesign. Every platform implements against this file; change it here first.

## Roles

| Role (th / en) | What it does |
|---|---|
| เครื่องหลัก / Main device | Connected to the speaker. Runs the host and mixes every incoming channel. Android phone or Windows PC. No built-in music player any more (Android WebView player removed in 0.5.0; PC music panel already removed). |
| เครื่องส่งเสียง / Sender | Sends one channel to a main device. Chooses a source: |
| ↳ ไมค์ / Microphone | Phone microphone (APK, or web mic in a browser with a PC main device). |
| ↳ เพลง/เครื่องดนตรี / Music & instruments | APK only, Android 10+: captures audio played by other apps on the phone (music app, piano app...) with AudioPlaybackCapture (MediaProjection consent each session; apps that disallow capture stay silent). |

Localized names live in each app's strings; use these meanings consistently. The Android app has 13 UI languages (the 5 below plus ru, ja, ko, es, pt-BR, fr, de, hi); the changelog and release notes stay in the first 5 and other languages read English.

| key | th | en | zh-CN | vi | id | ru | ja | ko | es | pt-BR | fr | de | hi |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| main | เครื่องหลัก | Main device | 主设备 | Máy chính | Perangkat utama | Основное устройство | メインデバイス | 메인 기기 | Dispositivo principal | Dispositivo principal | Appareil principal | Hauptgerät | मुख्य डिवाइस |
| sender | เครื่องส่งเสียง | Sender | 发送设备 | Máy gửi âm thanh | Pengirim suara | Передатчик | 送信デバイス | 송신 기기 | Emisor | Transmissor | Émetteur | Sender | भेजने वाला डिवाइस |
| mic | ไมค์ | Microphone | 麦克风 | Micrô | Mikrofon | Микрофон | マイク | 마이크 | Micrófono | Microfone | Micro | Mikrofon | माइक |
| music | เพลง/เครื่องดนตรี | Music & instruments | 音乐/乐器 | Nhạc/nhạc cụ | Musik/instrumen | Музыка и инструменты | 音楽・楽器 | 음악·악기 | Música e instrumentos | Música e instrumentos | Musique et instruments | Musik & Instrumente | संगीत और वाद्य |

## Channels

- One pool of `MAX_CHANNELS = 8` slots per main device, shared by microphones (Android or browser) and music senders. (Constant keeps its existing names in code: `MAX_MICS`, `HostSessions.MAX_MICROPHONES`, `MaxPeers`.)
- Audio format: KLA1 packets, 48 kHz, 16-bit, 240 frames (5 ms). Microphones (Android and browser) are always mono, 504 bytes. Music senders send stereo (interleaved L/R, 984 bytes) when the main device accepted `STEREO` in the handshake below, otherwise mono 504 bytes as in 0.5.0. A stereo music channel is about 1.6 Mbps of payload (about 1.8 Mbps on Wi-Fi), twice a microphone, so it counts like two mics against the Wi-Fi budget.
- Stereo bus: both main devices mix into L/R. A mono channel is centered (the same sample on both sides, exactly as loud as in 0.5.0); a stereo music channel keeps its sides. Output: mono route/device gets (L+R)/2, stereo gets L/R, more than two channels get L/R on the first pair and (L+R)/2 on the rest (PC). With microphones only, every output channel carries the same signal as in 0.5.0. The Android output asks Oboe for 2 channels (channel conversion allowed, last resort a mono stream) and renders whatever count the stream reports.
- Per-channel gain/mute apply to both sides of a stereo channel; the channel level is the max of L/R (pre-fader).
- Buffers: playout/queue blocks hold the wire's PCM16 (up to 480 interleaved values) instead of 240 floats, so supporting stereo did not grow per-slot memory (~125 KB Android, ~320 KB PC). Each PlayoutBuffer is mono or stereo per session; reordering, loss concealment, the fade-out after 4 lost blocks and the fractional drift correction run on both sides with one shared clock.
- Every channel has its own gain (0.0–2.0, default 1.0) and mute (default off) on the main device, plus the existing master volume and master mute. Per-channel gain/mute reset to defaults when the slot is taken by a new session.
- 0.6: every channel also has bass/treble, a reverb send and (stereo only) vocal removal, a name, and a per-device memory; the main device can measure a channel's round-trip latency. See "Channel DSP", "Channel names and device memory" and "Latency measurement" below. A new session always starts at the defaults (gain 1, unmuted, flat, dry, vocals kept, no custom name); when its sender identifies itself with HELLO, the settings remembered for that device are applied (smoothed, so the first few ms after connecting play at the defaults).

## Control protocol change (UDP, Android senders)

- Microphone: `KL1 CONNECT <nonce>` exactly as before (keeps compatibility with 0.4.x hosts).
- Music: `KL1 CONNECT <nonce> MUSIC`. A 0.5 host accepts both and stores the kind. A 0.4.x host ignores 4-part CONNECT, so a music sender shows "update the main device" after its connect timeout.
- Stereo music (after 0.5.0): `KL1 CONNECT <nonce> MUSIC STEREO`; a host that supports it replies `KL1 ACCEPT <nonce> <id> STEREO` and the session must then send 984-byte stereo packets only. A host never sends `STEREO` to a CONNECT that did not ask for it (0.5.0 senders only parse the 4-part ACCEPT). A 0.5.0 host ignores the 5-part CONNECT, so after 1.5 s (3 attempts) the sender switches to a fresh nonce and the 4-part `MUSIC` CONNECT and sends mono; a late ACCEPT for the other request is released with `BYE`. Details and the compatibility matrix: docs/PROTOCOL.md.
- Everything else (`FULL`, `PING`/`PONG`, `BYE`) is unchanged; mono audio packets are byte-identical to 0.5.0.
- Browser (web mic) channels are always kind `mic`.

## Channel DSP (0.6, main device)

One implementation for both main devices: `app/src/main/cpp/MixerDsp.h` (`kl::ChannelStrip`, `kl::Reverb`, `kl::LatencyProbe`), included by Android `Engine.cpp` and PC `desktop/native/mixer.cpp`. Order per channel: playout buffer → level meter (pre-DSP, pre-fader) → vocal removal → bass/treble → fader/mute → master bus, plus a post-fader send into one shared reverb whose return is added to the bus before the master gain.

- **Bass / treble**: first-order bilinear shelving filters (Baxandall-style tone control), -12..+12 dB, default 0. The half-gain point stays at 120 Hz (bass) and 6 kHz (treble) for every setting (+12 dB bass: +6 dB at 120 Hz, ~+11.6 dB at 20 Hz, flat above ~2 kHz). Gains move by at most 1/480 per sample and the filter states never jump, so dragging a slider has no zipper noise or clicks; at 0 dB the channel is bit-exact.
- **Reverb send**: 0..1 (0–100 %), default 0, post-fader, smoothed over 10 ms, into one shared stereo reverb on the master bus: Freeverb (8 damped combs + 4 allpasses per side, tunings scaled to 48 kHz, room feedback 0.84, damping 0.2, input gain 0.015, fixed wet return 1.0; ~108 KB of preallocated delay lines, every stored value flushed so the tail ends in exact zeros, never subnormals). At send 1.0 the wet level is roughly -4 dB below the dry signal. No master reverb control (fixed return).
- **Vocal removal** (karaoke), stereo channels only: centre cancellation above ~150 Hz with the centre's bass kept: with M = (L+R)/2, S = (L-R)/2, out L = S + LP(M), out R = -S + LP(M), LP = 4th-order Linkwitz-Riley low-pass (two 2nd-order Butterworth sections) at 150 Hz. Removes a centred lead vocal (and anything else panned dead centre, e.g. a centred snare) by more than 30 dB above 1 kHz, keeps side content exactly and centred bass/kick (-0.2 dB at 60 Hz). Output stays stereo (a hard-panned instrument becomes ±half on both sides, as with any centre cancel). On/off crossfades over 20 ms. The flag is ignored for mono channels (they would lose everything but the bass).
- All controls are atomics written by the UI and smoothed in the audio callback: no locks, allocations or system calls in the callback.
- CPU (48 kHz, scalar): a mono channel ~25 flops/sample (two one-pole shelves, ramps); a stereo channel ~50, plus ~45 with vocal removal (two biquads on M) → at most ~4.6 MFLOP/s per channel, ~37 MFLOP/s for 8 stereo channels with everything on; the reverb ~110 flops/sample ≈ 5.3 MFLOP/s, always running. Well under 5 % of one phone core.

## Channel names and device memory

- Senders identify themselves after ACCEPT (docs/PROTOCOL.md): Android `KL1 HELLO <sessionId> <deviceId> <base64url(utf8 name)>` (sent with ACCEPT and on the next two ticks; again after a rename), web microphone `{"type":"hello","deviceId":"…","name":"…"}` on its data channel once per session (and after a rename). Old hosts ignore both.
- `deviceId`: a stable random id per installation/browser (Android: 128-bit hex in `SharedPreferences` `karaokelink.sender`; web: `localStorage` `karaokelink.deviceId`). Main devices never store or show it: they use `deviceKey` = first 12 hex characters of SHA-256(deviceId), shown as `deviceId` in `PeerInfo`/`Channel`.
- Name: default on Android = the phone's user-visible device name (`Settings.Global.DEVICE_NAME`, else `Build.MODEL`); web = "Web mic " + first 4 characters of its id (uppercase), user-editable (`engine.setName`). Rules on every platform: control and bidi/zero-width characters removed, whitespace collapsed, trimmed, at most 32 characters (code points); an empty result means "no name".
- Channel name shown = custom name given on the main device, else the sender's name, else "" (UI shows its own label, e.g. "Mic 2").
- The main device remembers per device key: custom name, gain, bass, treble, reverb send, vocal removal flag. **Not** the mute (a muted singer who reconnects is audible again). Remembered values are written when the user changes them on the main device (debounced: PC writes `devices.json` in the app data directory at most once a second and when the host stops; Android writes `SharedPreferences` `karaokelink.devices` on its 500 ms tick). At most 64 devices, least recently used dropped first. Re-applied once per session, on its first HELLO; later HELLOs only refresh the sender's name.
- Reset/forget: "reset channel" puts a live channel back to defaults (mute untouched, custom name cleared) and forgets its device; "forget device" removes a remembered device (a connected channel keeps its current settings for this session).

## Latency measurement

On demand for one channel the main device adds a 10 ms Hann-windowed 1–5 kHz linear chirp (peak 0.35 ≈ -9 dBFS, after the master gain/mute, so it sounds even when the master is muted or at 0) to its output 5 times, 683 ms apart (~3.4 s), and looks for it in that channel's decoded, pre-fader playout stream with a normalized matched filter (FFT correlation with the analytic chirp, i.e. the correlation envelope: polarity independent). The measured channel is ducked out of the mix meanwhile (5 ms ramps), so the chirp cannot loop through the speaker again.

- **What the number is**: (frame where the chirp is found in the channel's playout stream) − (frame where the mixer rendered it), on the main device's output frame clock. It therefore includes: main output buffer + DAC/driver + speaker + air (≈2.9 ms per metre) + the sender's mic capture, DSP and 5 ms packetizing + Wi-Fi/network + the main device's receive queue + the channel's playout buffer. That is how late a singer hears themselves from the speaker, plus the speaker-to-phone air path. Not included: the Android main device's "extra delay" (video sync) setting, which listeners hear on top.
- A repeat counts when its confidence (normalized correlation, 0..1) is ≥ 0.3 (white noise alone stays ~0.2); the onset is the earliest envelope peak within 2.5 ms before the strongest one that reaches 70 % of it (direct sound before a stronger reflection). Result = median of the detections that agree within 5 ms with the median (the playout buffer may adapt during the run); at least 3 of 5 must, else **failed "notDetected"** (phone muted, too far, a music channel — it captures app audio, not the room). Other failures: **"channelGone"** (empty slot or the session ended while measuring), **"timeout"** (the output stopped calling back). Detectable range 0–672 ms.
- Real-time safety: the callback only writes a preallocated 640 KB capture buffer (allocated on the first request) and steps a state machine of atomics; the FFTs (2 × 32768 points per repeat, ~5 MFLOP) run on another thread (PC: the host worker loop; Android: a short-lived analyzer thread). Not across Host restarts.

## PC host (Tauri) commands and status

Status `peers[]` entries (`PeerInfo`, camelCase JSON):

```json
{ "slot": 1, "kind": "mic" | "music", "transport": "android" | "browser",
  "address": "192.168.1.21", "level": 0.0, "bufferMs": 15,
  "gain": 1.0, "muted": false, "stereo": false,
  "name": "Phone A", "customName": false, "deviceId": "3eb1bd439947",
  "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false }
```

(`slot` is 1-based as today; `stereo` is true for a music channel that negotiated stereo; `name`/`deviceId` are "" until the sender sent HELLO (0.5 senders never do), `name` is also "" for a channel without any name; `vocalRemoval` is always false for mono channels.)

`host_status().latency` (null until a measurement was started; cleared when the host stops):

```json
{ "slot": 2, "state": "measuring" | "done" | "failed", "ms": 84.2 | null,
  "confidence": 0.93, "reason": null | "notDetected" | "channelGone" | "timeout" }
```

(`ms` rounded to 0.1 ms and `confidence` only when done.) Commands (slots 1-based; "HOST_STOPPED|" when the host is not running; values outside the ranges are rejected with an error, not clamped):

- `set_channel_gain { slot, gain: 0..2 }`, `set_channel_muted { slot, muted }`
- `set_channel_eq { slot, bass: -12..12, treble: -12..12 }` (dB)
- `set_channel_reverb { slot, send: 0..1 }`
- `set_channel_vocal_removal { slot, enabled }` ("NOT_STEREO|" when enabling on a mono channel or an empty slot)
- `set_channel_name { slot, name: string | null }` (cleaned to ≤ 32 characters; null/blank = the sender's name; > 256 bytes rejected)
- `reset_channel { slot }` (defaults, mute untouched, device forgotten)
- `forget_device { deviceId } → boolean`, `remembered_devices → [{ deviceId, name, gain, bass, treble, reverb, vocalRemoval }]` (most recent first)
- `measure_latency { slot }` (starts; "CHANNEL_EMPTY|" for an empty slot, "LATENCY_BUSY|" while one runs; poll `host_status().latency`)

Gain, EQ, reverb, vocal removal and name changes are remembered for the channel's device (when it sent HELLO). Existing commands stay: `host_status`, `desktop_info` (`maxMicrophones`, `micMuted`, version...), `changelog`, `open_link`, `configure_tray`, `list_outputs`, `select_output`, `start_host`, `stop_host`, `set_gain` (master), `set_low_latency`, `set_mic_muted` (master mute).

## Android main device (Kotlin) API

`NativeAudio`: `setPeerGain(id: Int, gain: Float)`, `setPeerMuted(id: Int, muted: Boolean)`, `setPeerEq(id, bass, treble)`, `setPeerReverb(id, send)`, `setPeerVocalRemoval(id, enabled)`, `measureLatency(id): Boolean`, `latency(): LatencyMeasurement?` (all by session id), `allowPeer(id, ip, stereo)`, `startSender(ip, session, stereo)`. The session state exposes a list of channels: `id`, `kind` (MIC/MUSIC), `address`, `level` (0..1), `bufferMs`, `gain`, `muted`, `stereo`, and (0.6) `name`, `customName`, `deviceId`, `bass`, `treble`, `reverb`, `vocalRemoval`, so the Compose mixer screen can render one strip per channel (stereo music shows a Stereo badge).

`SessionRepository` (host role; unknown ids ignored, values clamped): `setChannelGain(id, gain)`, `setChannelMuted(id, muted)`, `setChannelEq(id, bass, treble)`, `setChannelReverb(id, send)`, `setChannelVocalRemoval(id, enabled)` (ignored for mono channels), `setChannelName(id, name: String?)`, `resetChannel(id)`, `forgetDevice(deviceId)`, `rememberedDevices(): List<RememberedDevice>`, `measureLatency(id)`. `SessionState.latency: LatencyMeasurement?` = `channelId`, `state` (MEASURING/DONE/FAILED), `ms`, `confidence`, `failure` (NOT_DETECTED/CHANNEL_GONE/TIMEOUT). Sender role: `setSenderName(name: String?)` (null/blank = phone name) and `SessionState.senderName`.


## Music sender: silence this phone while sending

Setting "Silence this phone while sending" (default on, persisted, toggle on the music live screen). Android does not document whether AudioPlaybackCapture is taken before or after the media volume, so `service/SpeakerSilencer` checks it on each phone:

1. When the session is live and the capture RMS (100 ms windows, raw, before the sender's mute) has been above -50 dBFS for 300 ms, it persists the current STREAM_MUSIC volume and sets it to 0 (no UI flag; a refusal or SecurityException shows "can't change volume").
2. It ignores the first 300 ms after muting, then watches 1.5 s: any window above -66 dBFS means capture survives volume 0, so the phone stays silent ("Phone speaker silenced"). Silence for the whole window means this phone captures after the volume: the volume is restored at once and the hint "This phone mutes the captured audio too. Use earphones (or turn the volume down) to keep this phone quiet." is shown.
3. The verdict is stored per phone (a phone known to work mutes as soon as it is live; a phone known to mute the capture is left alone and shows the hint). Switching the setting off and on forgets the verdict and checks again.
4. The saved volume is restored when sending stops, disconnects, consent is revoked or the service is destroyed, and only while the volume is still 0. If the user changes the volume during the session, management ends and nothing is restored. The saved volume is written synchronously before muting; the next app or service start restores a volume left at 0 by a session that did not end cleanly.

## Visual design (all platforms)

- Dark only, shadcn/ui "zinc" dark tokens: background `#09090b`, card `#09090b`/`#18181b`, border `#27272a`, muted text `#a1a1aa`, foreground `#fafafa`, primary `#fafafa` on `#18181b` text, radius 0.5–0.75rem.
- Status colours only for state: live/connected green `#22c55e`, muted/warning amber `#f59e0b`, error red `#ef4444`.
- Logo: `docs/brand/logo.svg` (white microphone on `#09090b`, monochrome). Use it for the PC icon set, the Android launcher icon and the web favicon/brand.
- Developer credit "saycode development" stays in every About page.
