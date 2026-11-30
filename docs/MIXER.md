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
- Audio format is unchanged in 0.5.0: KLA1 packets, 48 kHz, mono, 16-bit, 240 frames (5 ms), 504 bytes. Music is mono in 0.5.0 (stereo is a later protocol change).
- Every channel has its own gain (0.0–2.0, default 1.0) and mute (default off) on the main device, plus the existing master volume and master mute. Per-channel gain/mute reset to defaults when the slot is taken by a new session.

## Control protocol change (UDP, Android senders)

- Microphone: `KL1 CONNECT <nonce>` exactly as before (keeps compatibility with 0.4.x hosts).
- Music: `KL1 CONNECT <nonce> MUSIC`. A 0.5 host accepts both and stores the kind. A 0.4.x host ignores 4-part CONNECT, so a music sender shows "update the main device" after its connect timeout.
- Everything else (`ACCEPT`, `FULL`, `PING`/`PONG`, `BYE`, audio packets) is unchanged.
- Browser (web mic) channels are always kind `mic`.

## PC host (Tauri) commands and status

Status `peers[]` entries (`PeerInfo`, camelCase JSON):

```json
{ "slot": 1, "kind": "mic" | "music", "transport": "android" | "browser",
  "address": "192.168.1.21", "level": 0.0, "bufferMs": 15,
  "gain": 1.0, "muted": false }
```

(`slot` is 1-based as today.) New commands:

- `set_channel_gain { slot: number (1-based), gain: number 0..2 }`
- `set_channel_muted { slot: number (1-based), muted: boolean }`

Existing commands stay: `host_status`, `desktop_info` (`maxMicrophones`, `micMuted`, version...), `changelog`, `open_link`, `configure_tray`, `list_outputs`, `select_output`, `start_host`, `stop_host`, `set_gain` (master), `set_low_latency`, `set_mic_muted` (master mute).

## Android main device (Kotlin) API

`NativeAudio`: `setPeerGain(id: Int, gain: Float)`, `setPeerMuted(id: Int, muted: Boolean)` (by session id). The session state exposes a list of channels: `id`, `kind` (MIC/MUSIC), `address`, `level` (0..1), `bufferMs`, `gain`, `muted`, so the Compose mixer screen can render one strip per channel.

## Visual design (all platforms)

- Dark only, shadcn/ui "zinc" dark tokens: background `#09090b`, card `#09090b`/`#18181b`, border `#27272a`, muted text `#a1a1aa`, foreground `#fafafa`, primary `#fafafa` on `#18181b` text, radius 0.5–0.75rem.
- Status colours only for state: live/connected green `#22c55e`, muted/warning amber `#f59e0b`, error red `#ef4444`.
- Logo: `docs/brand/logo.svg` (white microphone on `#09090b`, monochrome). Use it for the PC icon set, the Android launcher icon and the web favicon/brand.
- Developer credit "saycode development" stays in every About page.
