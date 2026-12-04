# Testing

Automated tests cover logic, protocol and simulated audio. They do not prove behavior of real Oboe/WASAPI drivers, Wi-Fi, Bluetooth or OEM battery policies; use the device checks at the end for that.

## Commands

First fetch the libopus submodule once (`git submodule update --init`). The Opus transport test builds it with `scripts/build_opus.sh` (Linux/WSL):

```bash
bash scripts/build_opus.sh /tmp/opus
g++ -std=c++17 -Iapp/src/main/cpp -Ithird_party/opus/include tests/opus_transport_test.cpp /tmp/opus/libopus.a -lm -o /tmp/opus-test && /tmp/opus-test
```

Android (Windows; use `./gradlew` elsewhere):

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
```

Portable C++ audio core (Linux/macOS with g++ or clang, as in CI):

```sh
for t in audio_core audio_playout mixer_dsp pitch_shift record_tap; do
  g++ -std=c++17 -Wall -Wextra -Werror -pthread -fsanitize=address,undefined \
      -Iapp/src/main/cpp tests/${t}_test.cpp -o /tmp/$t && /tmp/$t
done
# CPU budget of the key change (optimized build, no sanitizers):
g++ -std=c++17 -O2 -Wall -Wextra -Werror -pthread -Iapp/src/main/cpp tests/pitch_shift_test.cpp -o /tmp/pitch-o2 && /tmp/pitch-o2
# Encrypted audio (0.9.1), with the vendored Monocypher:
gcc -std=c99 -O2 -c third_party/monocypher/monocypher.c -o /tmp/monocypher.o
g++ -std=c++17 -Wall -Wextra -Werror -pthread -fsanitize=address,undefined -Iapp/src/main/cpp -Ithird_party/monocypher \n    tests/packet_crypto_test.cpp /tmp/monocypher.o -o /tmp/packet-crypto && /tmp/packet-crypto
```

Release scripts:

```sh
python3 -m unittest discover -s scripts -p 'test_*.py'
```

Windows app (in `desktop/`, Windows only):

```powershell
npm ci
npm run test:ui        # TypeScript check + Vitest (dashboard)
npm run test:browser   # builds the dashboard and checks it in Edge
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo clippy --manifest-path src-tauri/Cargo.toml --locked --all-targets -- -D warnings
npm test               # cargo test: protocol, native mixer over the C ABI, devices, relay...
```

Web microphone (in `web-mic/`):

```sh
npm ci
npm run build
npm test               # engine, relay vectors, i18n, CSP, build output
npm run test:browser   # Edge/Chromium (BROWSER_PATH) with fake media
```

## CI

Workflow `.github/workflows/android.yml` ("KaraokeLink Release") runs on pull requests, pushes to `main` and manual runs:

| Job | What it runs |
|---|---|
| `version` | `scripts/release_version.py` picks the shared release version |
| `build` | Android `assembleDebug`, `lintDebug`, `testDebugUnitTest` (ubuntu); on `main` also the signed release APK |
| `audio` | Release-script unit tests; the five C++ tests with ASan/UBSan; the optimized pitch-shift CPU test |
| `desktop` | Calls `desktop.yml` (windows-latest): `test:ui`, `test:browser`, `cargo fmt`, `cargo clippy`, `cargo test`, web-mic build and tests, then the Tauri build |
| `publish` | `main` only, after all jobs pass: verifies assets and publishes the GitHub release |

`.github/workflows/web-mic.yml` builds, tests and deploys the web microphone to GitHub Pages on pushes to `main` that touch it.

Test reports (lint, unit tests, UI preview PNGs in `app/build/reports/ui-preview`) are uploaded as the `validation-reports` artifact.

## What the tests cover

### C++ audio core (`tests/`)

- `audio_core_test.cpp`: packet encode/validate, big-endian PCM roundtrip, SPSC queue ownership and order across two threads, sender DSP stays finite and bounded, mute ramp.
- `audio_playout_test.cpp`: reordering, duplicates, foreign sessions, sequence wrap, short-loss concealment, long-gap recovery, mono/stereo sessions, the three buffer profiles and live switching between them, 60 s Wi-Fi simulations (jitter, ±1500 ppm clocks, small/large callbacks) and a 120 s bursty trace. Limits are listed in [LATENCY.md](LATENCY.md#automated-checks).
- `mixer_dsp_test.cpp`: bass/treble, reverb, vocal removal.
- `latency_probe_test.cpp`: the sweep and matched filter (noise, tones and silence rejected), and full-loop simulations (speaker/Bluetooth delay 20–880 ms, room reflections and noise, old-sender gate/echo/reverb, browser-style AGC + noise suppression, PCM16 packets, jitter and loss, playout) asserting ±1–5 ms accuracy; the phone arriving late, noisy and quiet rooms, karaoke music; failure classes (silent/quiet/noisy/channel gone/timeout); countdown, progress, ducking and cancel. Built with `-O1` and the sanitizers (14.5 s of audio per case).
- `pitch_shift_test.cpp`: pitch accuracy, bypass, crossfades, stereo image, CPU budget (8 stereo channels < 10 % of a core, optimized build).
- `record_tap_test.cpp`: lock-free recording ring.
- `packet_crypto_test.cpp` (0.9.1): X25519 key agreement and `KLE1` sealing match libsodium test vectors (the same values as the Rust tests); every packet kind (PCM mono/stereo, Opus, RED) round-trips; tampered packets, wrong keys and other sessions are refused; `SessionKey` hand-over; resending sealed packets; cost per packet.

### Android unit tests (`app/src/test`, Robolectric)

| Area | Tests |
|---|---|
| Network | `HostSessionsTest` (8 slots, FULL, retries, music kind, source checks, timeouts), `AudioKeyTest` (`KL1 KEY` offer, answer once, older devices stay plain), `SenderHandshakeTest` (stereo negotiation and mono fallback), `HelloTest`, `SenderIdentityTest`, `NsdDiscoveryTest` (fake NSD, API 32/35), `LanTransportTest` (real loopback UDP: two senders, PC found by subnet unicast), `DiscoveryTargetsTest`, `ConnectQrTest`, `WifiRoutingTest` (Wi-Fi without Internet, no VPN, unbound host sockets), `PlayerHotspotTest`, `WifiQrCodeTest` |
| Main device | `HostChannelsTest`, `DeviceMemoryTest`, `MixerTest` (8 strips, master volume, Low latency, hotspot QR, rotation, screen off), `ChannelSettingsTest`, `KeyAndRecordingTest`, `MixRecorderTest`, `PlayerServiceTest` |
| Sender | `RoleFlowTest` (role choice, discovery, Connect by IP, capture consent, Android 9 limits), `SenderTest`, `QrConnectTest`, `QrDecoderTest`, `MicrophoneServiceTest`, `MusicCaptureServiceTest`, `SpeakerSilencerTest` |
| UI and app | `SessionPresenterTest`, `AppLanguageTest` (14 languages, Arabic right to left), `RtlTest` (mirrored layout, Western digits), `ChangelogTest`, `InfoTest`, `WifiQrTest`, `UiPreviewTest` (renders screens per language to PNG), `UpdaterTest`, `UpdateUiTest` |

`GitHubSmokeTest` checks the latest real GitHub release and is skipped unless `KARAOKELINK_NETWORK_TESTS=1`.

Robolectric tests use fake repositories and do not run native audio.

### Windows app and web microphone

See [desktop/README.md](../desktop/README.md) and [web-mic/README.md](../web-mic/README.md) for the details of the Rust, Vitest and browser tests.

## Device checks

Run these on real hardware before a wide release. A step-by-step checklist (Thai) is in [DEVICE_TEST_CHECKLIST.md](DEVICE_TEST_CHECKLIST.md). Use at least two phone makers and several Android versions; callback sizes and the fast path differ per driver.

| Scenario | Expected |
|---|---|
| Same APK on 2–3 phones | Each can be the main device or a sender |
| Main device started before / after senders | Found within a few discovery rounds; stale entries disappear after ~5 s |
| Network without broadcast | Connect by IP or by QR code works if unicast is allowed |
| `RECORD_AUDIO` denied | Microphone sender does not start; main device still works |
| Switch roles many times | No "address in use", no stuck microphone |
| 8 senders, then a 9th | All 8 audible; the 9th is told the main device is full |
| Music & instruments sender (Android 10+) | Stereo on a current main device; phone speaker silenced while sending; volume restored on stop |
| Wi-Fi lost / main device stopped | Sender reports a timeout within ~4–5 s and stops |
| Screen off / app switch for 10 and 30 min | Main device and senders keep running without reconnecting |
| Stop from the notification | Microphone, sockets, hotspot and notification are released |
| Wired, USB, Bluetooth outputs; unplug USB | Route matches the selection; unplugging shows an error and recovers after restart |
| Main device hotspot | Senders join by Wi-Fi QR; closes when the main device stops |
| Buffer modes and Low latency | Switching live causes no gap; Stable has no dropouts on weak Wi-Fi |
| Measure latency, key change, recording | Countdown, Cancel, progress, result shown (3 runs agree within a few ms); failure hints for a muted phone, a phone left far away and loud music; the sender shows the measuring notice; key change without clicks; `.m4a` saved and playable |
| 30 min continuous use | Record underruns, queue depth, CPU/thermal |
| VPN, AP/client isolation, Wi-Fi without Internet | Note the limits; manual IP does not fix client isolation |

Measure real latency with **Measure latency** or an acoustic loopback recording, separately for wired, USB and Bluetooth output. Never use RTT/2 as end-to-end latency.
