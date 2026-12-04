# Architecture

KaraokeLink has three apps that share one LAN protocol ([PROTOCOL.md](PROTOCOL.md)) and one C++ audio core:

| App | Folder | Roles |
|---|---|---|
| Android app (one APK) | `app/` | Main device, or sender (Microphone / Music & instruments) |
| Windows app (Tauri 2) | `desktop/` | Main device only |
| Web microphone (static page) | `web-mic/` | Sender (Microphone) for a Windows main device only |

- **Main device**: connected to the speaker. Receives up to 8 channels and mixes them.
- **Sender**: sends one channel to a main device. Source is the phone microphone, or (Android 10+) audio that other apps play on the phone.

There is no built-in music player. Music comes from a "Music & instruments" sender, or from any app on the main device itself (Android or Windows mixes it with the KaraokeLink output).

The mixer contract (channels, DSP, buffer modes, recording, PC commands) is in [MIXER.md](MIXER.md).

## Android app

Single module, split by package:

```text
presentation/   MainActivity + Jetpack Compose screens (start, sender, mixer, channel settings, QR scanner)
domain/         Session.kt: SessionRepository, SessionState, Mode (HOME/MIC/HOST), Channel, BufferMode...
data/           AndroidSessionRepository (session lifecycle), SessionRuntime (process-wide owner),
                HostChannels + DeviceMemory (mixer state, per-device memory), recording/ (AAC encoder)
core/network/   LanTransport (discovery + control UDP), NsdDiscovery, HostSessions, SenderHandshake,
                Hello/SenderIdentity, ConnectQr, PlayerHotspot (local-only hotspot), WifiQrCode
core/audio/     NativeAudio (JNI) -> app/src/main/cpp/Engine.cpp
service/        MicrophoneService, MusicCaptureService + PlaybackCapture, PlayerService, SpeakerSilencer
update/         In-app update from GitHub Releases (APK signature and SHA-256 checked)
```

`Mode.MIC` is the sender role in code (for both sources; `ChannelKind` says MIC or MUSIC). `Mode.HOST` is the main device. Some classes keep older names: `PlayerService` is the main device's foreground service and `PlayerHotspot` its local-only hotspot.

Native code (`app/src/main/cpp/`):

| File | Contents |
|---|---|
| `AudioCore.h` | Packet format, `kl::Block`, SPSC queue, sender DSP, `ChannelControl` (gain/mute ramps) |
| `PlayoutBuffer.h` | Per-channel reorder/playout buffer, buffer profiles, drift correction |
| `MixerDsp.h` | `ChannelStrip` (bass/treble, reverb send, vocal removal), `Reverb` |
| `LatencyProbe.h` | `LatencyProbe` (5 s preparation, 8 log sweeps, matched-filter detection, failure classification), `SweepDetector` |
| `PitchShift.h` | `PitchShifter` (key change for music channels) |
| `RecordTap.h` | Lock-free tap of the final mix for recording |
| `PacketCrypto.h` | Encrypted audio (0.9.1): X25519 key agreement, `KLE1` seal/open (XChaCha20-Poly1305, [Monocypher](../third_party/monocypher/)), lock-free `SessionKey` |
| `Engine.cpp` | Android only: Oboe streams, UDP worker, JNI |

The headers (not `Engine.cpp`) are shared with the Windows app and with the portable tests in `tests/`.

## Windows app

- `desktop/src-tauri/src/`: Rust. `host.rs` (lifecycle, UDP sockets 40100/40101/40102), `protocol.rs` (session table, `MAX_MICS = 8`), `discovery.rs` (mDNS), `audio.rs` (CPAL output), `mixer.rs` (FFI to the C++ mixer), `browser_audio.rs` + `web_mic.rs` (WebRTC web microphones, pairing on TCP 40103), `relay.rs` (encrypted pairing relay for iPhone/Safari), `secure.rs` (encrypted Android audio: key agreement and opening `KLE1` packets, FFI to `desktop/native/secure.cpp`), `devices.rs` (names and per-device memory), `recording.rs` + `recording/mf.rs` (Media Foundation AAC), `update.rs` (Tauri updater).
- `desktop/native/mixer.cpp`: compiles the shared headers into the PC mixer. `desktop/native/secure.cpp` exposes `PacketCrypto.h` to Rust.
- `desktop/frontend/`: React dashboard. It only calls Tauri commands; no UDP or PCM is handled in JavaScript.

Details: [desktop/README.md](../desktop/README.md). Web microphone: [web-mic/README.md](../web-mic/README.md).

## Audio paths

Microphone sender (Android):

```text
Oboe input (48 kHz float, mono, InputPreset::Unprocessed)
  -> gain -> noise gate -> 3-band EQ -> echo -> reverb -> mute ramp
  -> 240-frame PCM16 block -> SPSC queue -> network worker -> [seal KLE1] -> UDP 40102 (504-byte packets, 520 sealed)
```

Music & instruments sender (Android 10+):

```text
AudioPlaybackCapture (48 kHz stereo PCM16, MediaProjection consent)
  -> NativeAudio.pushCapture -> L/R blocks (stereo session) or mono downmix (older main device)
  -> SPSC queue -> network worker -> UDP 40102 (984-byte stereo or 504-byte mono packets)
```

Main device (Android `Engine.cpp` and PC `mixer.cpp`):

```text
UDP worker -> validate header, size, session, source IP -> [open KLE1 with the session key] -> per-channel SPSC queue
  -> audio callback, for each of up to 8 channels:
       PlayoutBuffer -> level meter (pre-fader) -> pitch shift (music) -> vocal removal (stereo)
       -> bass/treble -> gain/mute ramp (+ post-fader reverb send)
  -> stereo bus (mono channels centred) + shared reverb return
  -> master gain/mute -> [Android: added delay] -> [latency test sweeps while measuring] -> clamp
  -> output stream (mono route gets (L+R)/2)          \-> RecordTap (recording)
```

The sender does not play its own audio back (no output stream on a microphone sender).

## Real-time rules

- Audio callbacks make no socket calls, JVM calls, locks, heap allocations or disk I/O. They use preallocated SPSC queues and atomics.
- UI controls write atomics; the callback ramps to the new value (gain: linear ramp, 5 ms per 1.0; DSP controls: smoothed), so changes do not click.
- When a slot gets a new session, its controls reset to defaults before the session id is published.
- Latency analysis (FFT) runs off the audio thread: PC host worker; Android a short-lived analyzer thread. The probe captures the measured channel right after its playout buffer (before pitch, pop filter, EQ, fader and mute).
- Recording: the callback copies frames into a lock-free ring; an encoder thread drains it.

## Oboe and buffering (Android)

- Streams request `PerformanceMode::LowLatency` and `SharingMode::Exclusive`, falling back to `Shared`. The main device's output also falls back to a mono stream if stereo cannot open. Sample-rate and channel conversion are allowed.
- Main device output: `Usage::Game`, `ContentType::Music`. Buffer size is 2 bursts with Low latency mode on (the default), 4 bursts with it off. Microphone input uses 2 bursts.
- Whether the fast path or exclusive mode is granted depends on the device. A 5 ms packet does not mean 5 ms callback or end-to-end latency.
- Playout buffers: a 64-slot sequence window per channel, adaptive reserve (15/30/80 ms minimum by profile), loss concealment, fade-out after 4 lost blocks, and fractional resampling (at most ±0.4 %) to follow clock drift. No audio retransmission. Profiles: [MIXER.md "Buffer mode"](MIXER.md#buffer-mode-07-every-channel). Latency notes: [LATENCY.md](LATENCY.md).

The PC uses CPAL (WASAPI shared mode), requests a fixed 240-frame buffer when the device allows it, and runs the same `PlayoutBuffer`. Its Low latency switch is also on by default.

## Services and lifecycle (Android)

| Service | Foreground type | Used by |
|---|---|---|
| `MicrophoneService` | `microphone` | Microphone sender |
| `MusicCaptureService` | `mediaProjection\|microphone` | Music & instruments sender |
| `PlayerService` | `mediaPlayback` | Main device |

- `SessionRuntime` owns one process-wide repository, so a session survives Activity stop, start and destruction (screen off, app switch, rotation).
- Services start only after an explicit user action (and the needed permission). The service goes foreground before capture starts. Each shows a notification with Stop.
- Services hold a refreshed, timed partial wake lock and a high-performance Wi-Fi lock, released on stop, failure or destruction.
- Services are not sticky. After the process is killed, nothing restarts capture or the main device automatically.
- Open/close and role changes are serialized on the main thread; the network worker is joined when a session ends.
- Changing the main device's output restarts the Android host (senders reconnect). The PC replaces only the output stream and keeps sessions.
- Audio device errors (for example a USB device removed) end the session with an error; the stream is not reopened from the error callback.

## Networking (Android)

- Discovery: Android NSD (`_karaokelink._udp.`) plus UDP broadcast and a bounded unicast sweep of the Wi-Fi subnet. A `MulticastLock` is held only during discovery.
- Senders bind their control, discovery and audio sockets to a non-VPN Wi-Fi network (it may have no Internet) using `Network.bindSocket` and `android_setsocknetwork`. Main-device listening sockets are not bound. Reconnect after a Wi-Fi change.
- Main device hotspot: `PlayerHotspot` starts a local-only hotspot after an explicit tap (Android 13+: `NEARBY_WIFI_DEVICES`; older: location). It shares no Internet. Credentials are shown as text and a Wi-Fi QR code, never logged or put in discovery packets. It stays up while the main device service runs and closes when the main device stops. A hotspot the user started in system settings is never touched.
- Senders can also connect by scanning the main device's QR code (CameraX + zxing, offline) or by entering an IP.

## Permissions (Android)

| Permission | Why |
|---|---|
| `RECORD_AUDIO` | Microphone sender; also required for playback capture |
| `CAMERA` | "Scan QR code" on senders; requested on tap |
| `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `CHANGE_WIFI_MULTICAST_STATE` | LAN transport and discovery |
| `CHANGE_WIFI_STATE`, `NEARBY_WIFI_DEVICES` (13+), `ACCESS_FINE/COARSE_LOCATION` (≤ 12) | Local-only hotspot |
| `FOREGROUND_SERVICE_*`, `POST_NOTIFICATIONS`, `WAKE_LOCK` | Foreground services |
| `BLUETOOTH_CONNECT` | Requested when the user picks a Bluetooth output (Android 12+) |
| `MODIFY_AUDIO_SETTINGS` | Audio routing and volume settings |
| `REQUEST_INSTALL_PACKAGES` | In-app update |

`minSdk` 28, `targetSdk` 35. Raising `targetSdk` to 37+ requires the `ACCESS_LOCAL_NETWORK` runtime flow.

## Security

Audio from Android senders 0.9.1 and newer is encrypted and authenticated: at connect the sender and the main device agree a key for that session (`KL1 KEY`, X25519), and every audio packet is sealed as `KLE1` (XChaCha20-Poly1305, the header as nonce and associated data). After a session's first sealed packet the main device drops its plain packets. Senders from older apps, or senders whose main device is older, still send plain `KLA1` audio; the main device marks those channels "Not encrypted". Details: [PROTOCOL.md](PROTOCOL.md#key-encrypted-audio-091).

Control messages (`KL1 …`) stay plaintext UDP. Nonces and session ids separate sessions and check the source address; they are not authentication. The key exchange is not authenticated either, so someone who controls the network while a phone connects could sit in the middle; encryption stops passive listening on the Wi-Fi. Use trusted networks. Pairing codes would be needed before supporting public networks. The web microphone pairing is authenticated with a random host key from the QR code (see web-mic/README.md).

## Known limitations

- Sender DSP is simple: three comb filters for reverb, a 200 Hz / 3 kHz crossover EQ. Changing echo delay while sound plays can click.
- The output is hard-clamped; there is no limiter.
- No per-channel pan.
- Broadcast and device-to-device traffic can be blocked by AP/client isolation, VPNs or firewalls; manual IP only helps when unicast works.
- Device-specific behavior (fast path, OEM battery policies, Bluetooth delay) must be tested on real hardware ([TESTING.md](TESTING.md)).

## References

- Oboe low-latency audio: https://developer.android.com/games/sdk/oboe/low-latency-audio
- Oboe 1.9.3: https://github.com/google/oboe/releases/tag/1.9.3
- Playback capture: https://developer.android.com/media/platform/av-capture
- NSD: https://developer.android.com/develop/connectivity/wifi/use-nsd
- Local-only hotspot: https://developer.android.com/develop/connectivity/wifi/localonlyhotspot
- Local network permission: https://developer.android.com/privacy-and-security/local-network-permission
