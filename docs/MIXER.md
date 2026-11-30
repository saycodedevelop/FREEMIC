# KaraokeLink 0.5 mixer contract

Shared contract for the 0.5.0 redesign. Every platform implements against this file; change it here first.

## Roles

| Role (th / en) | What it does |
|---|---|
| เครื่องหลัก / Main device | Connected to the speaker. Runs the host and mixes every incoming channel. Android phone or Windows PC. No built-in music player any more (Android WebView player removed in 0.5.0; PC music panel already removed). |
| เครื่องส่งเสียง / Sender | Sends one channel to a main device. Chooses a source: |
| ↳ ไมค์ / Microphone | Phone microphone (APK, or web mic in a browser with a PC main device). |
| ↳ เพลง/เครื่องดนตรี / Music & instruments | APK only, Android 10+: captures audio played by other apps on the phone (music app, piano app...) with AudioPlaybackCapture (MediaProjection consent each session; apps that disallow capture stay silent). |

Localized names (5 languages) live in each app's strings; use these meanings consistently:

| key | th | en | zh-CN | vi | id |
|---|---|---|---|---|---|
| main | เครื่องหลัก | Main device | 主设备 | Máy chính | Perangkat utama |
| sender | เครื่องส่งเสียง | Sender | 发送设备 | Máy gửi âm thanh | Pengirim suara |
| mic | ไมค์ | Microphone | 麦克风 | Micrô | Mikrofon |
| music | เพลง/เครื่องดนตรี | Music & instruments | 音乐/乐器 | Nhạc/nhạc cụ | Musik/instrumen |

## Channels

- One pool of `MAX_CHANNELS = 8` slots per main device, shared by microphones (Android or browser) and music senders. (Constant keeps its existing names in code: `MAX_MICS`, `HostSessions.MAX_MICROPHONES`, `MaxPeers`.)
- Audio format: KLA1 packets, 48 kHz, 16-bit, 240 frames (5 ms). Microphones (Android and browser) are always mono, 504 bytes. Music senders send stereo (interleaved L/R, 984 bytes) when the main device accepted `STEREO` in the handshake below, otherwise mono 504 bytes as in 0.5.0. A stereo music channel is about 1.6 Mbps of payload (about 1.8 Mbps on Wi-Fi), twice a microphone, so it counts like two mics against the Wi-Fi budget.
- Stereo bus: both main devices mix into L/R. A mono channel is centered (the same sample on both sides, exactly as loud as in 0.5.0); a stereo music channel keeps its sides. Output: mono route/device gets (L+R)/2, stereo gets L/R, more than two channels get L/R on the first pair and (L+R)/2 on the rest (PC). With microphones only, every output channel carries the same signal as in 0.5.0. The Android output asks Oboe for 2 channels (channel conversion allowed, last resort a mono stream) and renders whatever count the stream reports.
- Per-channel gain/mute apply to both sides of a stereo channel; the channel level is the max of L/R (pre-fader).
- Buffers: playout/queue blocks hold the wire's PCM16 (up to 480 interleaved values) instead of 240 floats, so supporting stereo did not grow per-slot memory (~125 KB Android, ~320 KB PC). Each PlayoutBuffer is mono or stereo per session; reordering, loss concealment, the fade-out after 4 lost blocks and the fractional drift correction run on both sides with one shared clock.
- Every channel has its own gain (0.0–2.0, default 1.0) and mute (default off) on the main device, plus the existing master volume and master mute. Per-channel gain/mute reset to defaults when the slot is taken by a new session.

## Control protocol change (UDP, Android senders)

- Microphone: `KL1 CONNECT <nonce>` exactly as before (keeps compatibility with 0.4.x hosts).
- Music: `KL1 CONNECT <nonce> MUSIC`. A 0.5 host accepts both and stores the kind. A 0.4.x host ignores 4-part CONNECT, so a music sender shows "update the main device" after its connect timeout.
- Stereo music (after 0.5.0): `KL1 CONNECT <nonce> MUSIC STEREO`; a host that supports it replies `KL1 ACCEPT <nonce> <id> STEREO` and the session must then send 984-byte stereo packets only. A host never sends `STEREO` to a CONNECT that did not ask for it (0.5.0 senders only parse the 4-part ACCEPT). A 0.5.0 host ignores the 5-part CONNECT, so after 1.5 s (3 attempts) the sender switches to a fresh nonce and the 4-part `MUSIC` CONNECT and sends mono; a late ACCEPT for the other request is released with `BYE`. Details and the compatibility matrix: docs/PROTOCOL.md.
- Everything else (`FULL`, `PING`/`PONG`, `BYE`) is unchanged; mono audio packets are byte-identical to 0.5.0.
- Browser (web mic) channels are always kind `mic`.

## PC host (Tauri) commands and status

Status `peers[]` entries (`PeerInfo`, camelCase JSON):

```json
{ "slot": 1, "kind": "mic" | "music", "transport": "android" | "browser",
  "address": "192.168.1.21", "level": 0.0, "bufferMs": 15,
  "gain": 1.0, "muted": false, "stereo": false }
```

(`slot` is 1-based as today; `stereo` is true for a music channel that negotiated stereo.) New commands:

- `set_channel_gain { slot: number (1-based), gain: number 0..2 }`
- `set_channel_muted { slot: number (1-based), muted: boolean }`

Existing commands stay: `host_status`, `desktop_info` (`maxMicrophones`, `micMuted`, version...), `changelog`, `open_link`, `configure_tray`, `list_outputs`, `select_output`, `start_host`, `stop_host`, `set_gain` (master), `set_low_latency`, `set_mic_muted` (master mute).

## Android main device (Kotlin) API

`NativeAudio`: `setPeerGain(id: Int, gain: Float)`, `setPeerMuted(id: Int, muted: Boolean)` (by session id), `allowPeer(id, ip, stereo)`, `startSender(ip, session, stereo)`. The session state exposes a list of channels: `id`, `kind` (MIC/MUSIC), `address`, `level` (0..1), `bufferMs`, `gain`, `muted`, `stereo`, so the Compose mixer screen can render one strip per channel (stereo music shows a Stereo badge).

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
