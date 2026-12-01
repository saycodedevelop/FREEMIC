# KaraokeLink 0.5–0.7 mixer contract

Shared contract for the 0.5.0 redesign. Every platform implements against this file; change it here first.

## Roles

| Role | What it does |
|---|---|
| Main device | Connected to the speaker. Runs the host and mixes every incoming channel. Android phone or Windows PC. No built-in music player any more (Android WebView player removed in 0.5.0; PC music panel already removed). |
| Sender | Sends one channel to a main device. Chooses a source: |
| ↳ Microphone | Phone microphone (APK, or web mic in a browser with a PC main device). |
| ↳ Music & instruments | APK only, Android 10+: captures audio played by other apps on the phone (music app, piano app...) with AudioPlaybackCapture (MediaProjection consent each session; apps that disallow capture stay silent). |

Localized names live in each app's strings; use the names in the table below consistently (the web microphone and dashboard tests read it). The Android app has 13 UI languages (the 5 below plus ru, ja, ko, es, pt-BR, fr, de, hi); the changelog and release notes stay in the first 5 and other languages read English.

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
- 0.6: every channel also has bass/treble, a reverb send and (stereo only) vocal removal, a name, and a per-device memory; the main device can measure a channel's round-trip latency. See "Channel DSP", "Channel names and device memory" and "Latency measurement" below. A new session always starts at the defaults (gain 1, unmuted, flat, dry, vocals kept, original key, no custom name); when its sender identifies itself with HELLO, the settings remembered for that device are applied (smoothed, so the first few ms after connecting play at the defaults).
- 0.7: music channels can change key (−6..+6 semitones, see "Pitch shift"), and the main device can record its whole output to an .m4a file (see "Recording"). Every channel has a buffer mode (auto / low / stable, see "Buffer mode").
- 0.7.4: microphone channels have a pop & wind filter, on by default (see "Pop & wind filter").
- 0.7.5: a microphone channel's mute, fader, bass, treble and reverb send are shared with its sender (see "Shared channel settings").

## Shared channel settings (0.7.5, microphone channels)

One state per microphone channel, kept by the main device (the authority, which does all the processing) and shown on its sender: **mute, fader (0–200 %), bass, treble (±12 dB) and reverb send (0–100 %)**. Wire format and timing: [PROTOCOL.md "STATE / SET"](PROTOCOL.md#state--set-shared-channel-settings-075) (UDP `KL1 SET`/`KL1 STATE`; web mic: `"set"` in pings, `"state"` in pongs).

- **Sender** (Android microphone, web mic): its "Your voice" area shows these controls for its own channel on the main device. Moving a slider sends a request (at most 10 per second while dragging, then the final value); the main device applies it like a change made there (and remembers it for the device) and reports back. Changes made on the main device move the sender's sliders. The sender never applies gain, EQ or reverb to its own sound; the Android sender's own echo, reverb, 3-band EQ and mic gain were removed in 0.7.5 (only the noise gate remains, under Mic and device settings; the old values were only kept for the running app, so there is nothing to migrate). With an older main device (no STATE) the controls are hidden behind "Adjust on the main device".
- **Mute**: the sender's mute button silences the phone at once (privacy, less traffic) and asks the main device, which mutes the channel and confirms; the channel then shows **Mic off** (Android strip badge and icon, PC card). The main device's channel mute button changes the same state: the sender follows (stops/resumes sending sound) and shows **Muted by the main device**; its Unmute button still works and unmutes both. Unmuting from either side unmutes both. Not remembered across reconnects (a new session starts unmuted).
- **Older senders** (no SET; also every music sender): the main device's controls stay local as before, and a muted microphone card says it is muted on this main device only.
- Latency measurement is unchanged: the probe captures the channel before its fader, EQ and mute, and a muted sender (from either side) sends silence, so the measurement reports `silent` as before.

## Control protocol change (UDP, Android senders)

- Microphone: `KL1 CONNECT <nonce>` exactly as before (keeps compatibility with 0.4.x hosts).
- Music: `KL1 CONNECT <nonce> MUSIC`. A 0.5 host accepts both and stores the kind. A 0.4.x host ignores 4-part CONNECT, so a music sender shows "update the main device" after its connect timeout.
- Stereo music (after 0.5.0): `KL1 CONNECT <nonce> MUSIC STEREO`; a host that supports it replies `KL1 ACCEPT <nonce> <id> STEREO` and the session must then send 984-byte stereo packets only. A host never sends `STEREO` to a CONNECT that did not ask for it (0.5.0 senders only parse the 4-part ACCEPT). A 0.5.0 host ignores the 5-part CONNECT, so after 1.5 s (3 attempts) the sender switches to a fresh nonce and the 4-part `MUSIC` CONNECT and sends mono; a late ACCEPT for the other request is released with `BYE`. Details and the compatibility matrix: docs/PROTOCOL.md.
- Everything else (`FULL`, `PING`/`PONG`, `BYE`) is unchanged; mono audio packets are byte-identical to 0.5.0.
- Browser (web mic) channels are always kind `mic`.

## Scan a QR code to connect (0.7, Android senders)

An Android sender (microphone or music) taps **Scan QR code** on the find-main-device screen and connects without discovery or typing an IP. Both accepted codes are web-mic URLs, so scanning one with a phone's camera app opens a page that explains itself.

- **Android main device** (Connect tab, next to the IP and the Wi-Fi QR): `https://saycodedevelop.github.io/FREEMIC/#app&hosts=<IPv4>[,<IPv4>…]&port=40100`, e.g. `…/FREEMIC/#app&hosts=192.168.1.20,192.168.43.1&port=40100` (75 characters with one address, 88 with two: QR version 5 or 6 at error correction M). `app` marks the form (no value); `hosts` = up to 4 LAN addresses of the main device: private or link-local IPv4 of interfaces that are up, cellular/VPN interfaces (`rmnet*`, `ccmni*`, `v4-*`, `tun*`, …) excluded, in interface order; `port` = the UDP control port (always 40100; a sender rejects other values as "not a KaraokeLink code" until it supports them). No QR is shown when the device has no LAN address. The web mic recognises `app` and shows "This QR code is for the KaraokeLink Android app…" instead of pairing.
- **PC web mic** (unchanged): `…/#hosts=<IPv4,…>&port=<TCP pairing port>&key=<64 hex>`. A sender uses only `hosts` (up to 8) and connects on UDP 40100; the fragment `port` is the web-pairing port and the `key` is never used.
- **Parsing** (`core/network/ConnectQr`): `http(s)://` URL of any origin (self-hosted web mics), fragment split on `&`, values URL-decoded; `hosts` must be non-empty and every entry dotted-decimal IPv4 without leading zeros, not 0/8, 127/8 or ≥ 224; duplicates dropped. The code must carry `app`, or a non-empty `key`; anything else (Wi-Fi QR, other links, malformed addresses) is "not a KaraokeLink QR code".
- **Connecting**: the sender sends `KL1 DISCOVER` to every scanned address at once (discovery 40101 and control 40100, the same probe automatic discovery uses; Android and PC main devices answer `KL1 HOST <name>`), repeated every second for up to 6 s. The first address in QR order that answered is connected with the normal `KL1 CONNECT` path (as "Connect by IP"; a music sender asks for capture consent only then). No answer → "No main device answered at <addresses>…" (other Wi-Fi, main device closed, client isolation).
- **Scanner** (offline, no Google Play services): a full-screen Compose screen with a CameraX preview (`camera-camera2` + `camera-lifecycle` drawing into a TextureView; no `camera-view`, which would pull AppCompat and `camera-video`) and `ImageAnalysis` frames (~1280x720, keep-latest) decoded with zxing core (`QRCodeReader` on the Y plane). The CAMERA permission is requested only when the user taps **Scan QR code**; the camera runs only while the scanner is open and frames are decoded in memory and never stored or sent. Denied → "allow camera access…"; denied for good (no rationale any more) → the same plus **Open settings**; no camera (`uses-feature android.hardware.camera` is optional) → "no camera". **Connect by IP** stays available in every case.

## Channel DSP (0.6, main device)

One implementation for both main devices: `app/src/main/cpp/MixerDsp.h` (`kl::ChannelStrip`, `kl::Reverb`; `kl::LatencyProbe` in `LatencyProbe.h`), `PitchShift.h` (`kl::PitchShifter`, 0.7), `PopFilter.h` (`kl::PopFilter`, 0.7.4) and `RecordTap.h` (`kl::RecordTap`, 0.7), included by Android `Engine.cpp` and PC `desktop/native/mixer.cpp`. Order per channel: playout buffer → level meter (pre-DSP, pre-fader) → pitch shift (0.7, music) → pop & wind filter (0.7.4, microphones: high-pass + plosive suppressor) → vocal removal → bass/treble → fader/mute → safety soft clip (0.7.4, microphones) → master bus, plus a post-fader send into one shared reverb whose return is added to the bus before the master gain. The final output (after master gain/mute, the Android extra delay, the latency sweeps and the clamp) is what the recording tap copies.

- **Bass / treble**: first-order bilinear shelving filters (Baxandall-style tone control), -12..+12 dB, default 0. The half-gain point stays at 120 Hz (bass) and 6 kHz (treble) for every setting (+12 dB bass: +6 dB at 120 Hz, ~+11.6 dB at 20 Hz, flat above ~2 kHz). Gains move by at most 1/480 per sample and the filter states never jump, so dragging a slider has no zipper noise or clicks; at 0 dB the channel is bit-exact.
- **Reverb send**: 0..1 (0–100 %), default 0, post-fader, smoothed over 10 ms, into one shared stereo reverb on the master bus: Freeverb (8 damped combs + 4 allpasses per side, tunings scaled to 48 kHz, room feedback 0.84, damping 0.2, input gain 0.015, fixed wet return 1.0; ~108 KB of preallocated delay lines, every stored value flushed so the tail ends in exact zeros, never subnormals). At send 1.0 the wet level is roughly -4 dB below the dry signal. No master reverb control (fixed return).
- **Vocal removal** (karaoke), stereo channels only: centre cancellation above ~150 Hz with the centre's bass kept: with M = (L+R)/2, S = (L-R)/2, out L = S + LP(M), out R = -S + LP(M), LP = 4th-order Linkwitz-Riley low-pass (two 2nd-order Butterworth sections) at 150 Hz. Removes a centred lead vocal (and anything else panned dead centre, e.g. a centred snare) by more than 30 dB above 1 kHz, keeps side content exactly and centred bass/kick (-0.2 dB at 60 Hz). Output stays stereo (a hard-panned instrument becomes ±half on both sides, as with any centre cancel). On/off crossfades over 20 ms. The flag is ignored for mono channels (they would lose everything but the bass).
- All controls are atomics written by the UI and smoothed in the audio callback: no locks, allocations or system calls in the callback.
- CPU (48 kHz, scalar): a mono channel ~25 flops/sample (two one-pole shelves, ramps); a stereo channel ~50, plus ~45 with vocal removal (two biquads on M) → at most ~4.6 MFLOP/s per channel, ~37 MFLOP/s for 8 stereo channels with everything on; the reverb ~110 flops/sample ≈ 5.3 MFLOP/s, always running. Well under 5 % of one phone core.

## Pitch shift (0.7, music channels)

Changes the key of a music channel by −6..+6 whole semitones (default 0) without changing its tempo. Microphones are never shifted: the main device rejects it for them ("NOT_MUSIC|" on PC, ignored on Android), and a remembered key change is applied only when the device connects as a music sender.

- **Algorithm** (`kl::PitchShifter`, time domain, WSOLA-style): the channel's input is kept in a 2048-frame history; a reader walks through it at ratio = 2^(n/12) input frames per output frame with a 16-tap Kaiser-windowed sinc interpolator (128 phases, linear between phases; cutoff 0.9 × Nyquist, lowered by the ratio when shifting up so nothing aliases: +6 → 15.3 kHz). Its delay behind the input drifts; when it leaves 560..1664 frames a second reader starts 384..1104 frames away, at the offset whose upcoming waveform best matches (normalized cross-correlation over the crossfade on (L+R)/2: every 4th frame/offset, then refined to 1 frame), and the two are crossfaded with a raised cosine over 8 ms. Pitch error < 0.01 % on a sine; level unchanged; tempo exact (the delay stays bounded).
- **Stereo**: both sides share readers, interpolation phase, splice points and fades, so the image does not smear (a panned source stays exactly where it was). Mono channels process one side.
- **Latency** (this channel only): 11.7..34.7 ms, ~20 ms on average shifting up and ~26 ms shifting down. Other channels and 0 semitones are not delayed.
- **0 semitones** is a bypass: bit-exact, no delay (the history is still written so turning it on is immediate). Every change crossfades over 8 ms from the current output (dry or shifted) to the new one, so there are no clicks; a change during a crossfade is applied right after it.
- **CPU**: ~48 ns per stereo channel-frame (x86 desktop, -O2): 8 stereo channels shifting at once ≈ 1.9 % of one desktop core, so roughly 6–10 % of one phone core in the worst case; 0 semitones costs only the history writes. Memory: 48 KB per channel + 58 KB of shared static tables. Measured by `tests/pitch_shift_test.cpp` (CI asserts < 10 % of a core for 8 channels in the optimized build).
- All controls are atomics written by the UI; the audio callback never locks or allocates.

## Pop & wind filter (0.7.4, microphone channels)

Singing close to a phone produces plosives ("p"/"b" pops) and breath or wind blasts: sudden bursts below ~150 Hz that boom and can clip. `kl::PopFilter` (`app/src/main/cpp/PopFilter.h`, one implementation for both main devices) removes most of them without lookahead and without added latency (causal IIR filters and a memoryless curve only).

- **High-pass**: 2nd-order Butterworth at 90 Hz (12 dB/oct): −3 dB at 90 Hz, −1.6 dB at 110 Hz, −0.5 dB at 150 Hz; E2 (82 Hz, the lowest note most male singers use) −3.9 dB. Why 90 Hz: pitch is heard from the harmonics, and singing a few cm from a phone lifts this range by 6–10 dB (proximity effect), so low male voices keep their weight, while wind/handling rumble falls fast (−12 dB at 45 Hz, −19 dB at 30 Hz, −26 dB at 20 Hz). 80 Hz left about 1 dB more of a plosive in the tests.
- **Plosive suppressor**: the high-passed signal is split at 180 Hz into a 4th-order Linkwitz-Riley low band and its complement (2nd-order allpass − low band = the LR4 high band, in phase with the low band, so `high + g·low` never bumps). Peak envelopes (1 ms attack, 30 ms release) of the low band and of a 300 Hz–3 kHz detector band (two 2nd-order sections: the voice's formants) give the low/mid ratio in dB, computed every 16 samples. A **normal ratio** follows it while a voice is present (detector band above −48 dBFS): falls with a 0.5 s time constant, rises with 1 s (3 s while cutting), clamped to −30..+6 dB, starts at −8 dB. Reference = normal + 8 dB, clamped to −8..+6 dB. When the ratio exceeds the reference, the low band is pulled back to it (cut = excess, at most −18 dB), but only while the low band is above −36 dBFS, so quiet rumble is never modulated. The gain moves per sample with a 1 ms attack and a 100 ms release (no steps, no clicks). Above the split nothing changes (at full cut −0.9 dB at 300 Hz, −0.3 dB at 400 Hz). Why it does not pump: a voiced sound raises the low band and the formant band together, so its ratio stays normal; a bassy voice or a long low note raises the normal ratio within about a second; only a sudden jump of the low band well above the formants (an onset without matching voice energy) is cut.
- **Safety soft clip** (post-fader, per microphone channel): identity up to −3 dBFS, then `y = T + (1−T)·u/(1+u)` with `T` = −3 dBFS and `u = (|x|−T)/(1−T)`: continuous slope, never reaches full scale (a clipping burst after a +6 dB fader peaks at −0.4 dBFS), so a residual burst or a fader at 200 % rounds off instead of crackling against the master clamp.
- **Switch**: per channel, on by default for every microphone (Android and web mic); music & instruments channels never use it (the main device rejects it, and a stereo session ignores the flag). The mixer starts every session with it off (bit-exact bypass) and the control layer turns it on for a microphone before its audio plays. Turning it on or off crossfades over 10 ms; off is a bit-exact bypass (filter states cleared).
- **Remembered per device** as a microphone (like the key change for music): changes on a music channel of the same phone keep the microphone value. Reset channel turns it back on. Older `devices.json` entries and Android device lines without it read as on.
- **Measured** (`tests/pop_filter_test.cpp`, synthetic signals): a 30–120 Hz plosive burst (4 ms rise, 50 ms decay, peak −1.4 dBFS) on top of a vowel (F0 220 Hz or 130 Hz, three formants) is reduced by 13.0–14.8 dB in the band below 180 Hz (8.4 dB of that from the dynamic stage alone), while the 300 Hz–3 kHz band changes by 0.05 dB; a plosive with no voice before it −17.6 dB; a 600 ms breath blast −9.2 dB (part of its noise lies above the split). Sustained low male vowels (F0 82–150 Hz, also with the fundamental boosted +6/+12 dB) keep the low-band gain within 1 dB (0 dB unless boosted +12 dB), repeated low notes 0 dB, an octave drop 220 → 110 Hz −0.7 dB at most; the largest sample step never exceeds the input's (also when toggling every 50 ms); quiet rumble (−46 dBFS hum + hiss) is not touched; off is bit-exact.
- **CPU**: 6 biquads and 2 envelope followers per sample, one `log10`/`pow` every 16 samples: ~22 ns per channel-frame on an x86 desktop core (-O2), so 8 microphones ≈ 0.9 % of one desktop core (a few % of a phone core at most). CI asserts < 2 % for 8 channels in the optimized build. About 100 bytes of state per channel.

## Buffer mode (0.7, every channel)

Each channel's playout buffer uses one of three profiles (`kl::BufferProfile` in `app/src/main/cpp/PlayoutBuffer.h`, one implementation for both main devices). Numbers are in 5 ms blocks.

| Profile | Minimum reserve | Grows on loss up to | Shrinks one block after | Backlog drop above target | Callback margin |
|---|---|---|---|---|---|
| Low latency | 3 (15 ms) | 12 (60 ms) | 400 clean blocks (2 s), backing off to 1000 (5 s) for recurring bursts | +6 | +1 block |
| Normal | 6 (30 ms) | 12 (60 ms) | 1000 (5 s) | +12 | +2 blocks |
| Stable | 16 (80 ms) | 32 (160 ms) | 6000 (30 s) | +20 | +3 blocks |

(The minimum is also at least one output callback plus the margin, at most 24 blocks.)

- **Modes** (what the user picks per channel; `PeerInfo.bufferMode` / `Channel.bufferMode`): `auto` (default) — a microphone follows the main device's Low latency switch (Low latency or Normal, as before 0.7) and a music channel is Stable; `low` — always Low latency; `stable` — always Stable. The control layer sends the mixer a `kl::BufferRequest`: 0 = follow the switch (a microphone in auto), 1 = low, 2 = stable (also a music channel in auto). A new session starts at 0; the PC host worker and Android `HostChannels` send 2 for a new music session in the same step that creates it, before its first packet.
- **Why Stable is 80 / 160 ms / 30 s**: music and instruments are heard by everyone from the same speaker, so a few tens of ms more delay are inaudible while a gap is not. 80 ms covers the Wi-Fi power-save and channel-scan stalls (25–60 ms) plus normal 0–8 ms jitter without a single underrun; a longer outage grows it one block per lost block up to 160 ms (well inside the 64-slot, 320 ms ring and the backlog drop), and it shrinks only after 30 clean seconds, so recurring hiccups are not probed again every few seconds. `tests/audio_playout_test.cpp` checks: Stable has no underrun and no silent sample on every jitter pattern of the 60-second Wi-Fi simulations (3 clock offsets × 3 callback sizes × mono/stereo), and on a 120-second bursty trace (0–8 ms jitter plus a 25–60 ms stall every 1.5–3.5 s) Low latency has 27–34 underruns, Normal 23–30 and Stable 0 (max queue ≈ 85 ms).
- **Switching live** (any mode change, or the Low latency switch for channels that follow it) never inserts a gap: a larger reserve fills by playing up to 0.4 % slower (the existing drift correction; 15 → 80 ms takes about 15 s), a smaller one drops the surplus above target + 2 blocks once with the 1 ms crossfade of the backlog recovery. The learned clock drift is kept.
- The channel's `bufferMs` (the ≈ms on its strip/card) is the current target, so it shows the effect.
- **Remembered per device and per kind**, like the key change: one value for when the device connects as a microphone, one for when it sends music, so a phone set to Stable for music is still a low-latency microphone later. Changing the mode updates only the value of the kind the channel is now; the other is kept. Reset channel puts the live channel back to auto and forgets the device, so both values are gone. Files written before this, missing values and unknown words read as auto for both kinds.

## Recording (0.7, main device)

Records exactly what goes to the speaker: the final stereo mix after the master volume/mute (music, microphones, reverb and other effects; on Android after the "extra delay"), 48 kHz stereo, AAC-LC 192 kbit/s in an MPEG-4 `.m4a`. File name `KaraokeLink-YYYYMMDD-HHMMSS.m4a` (local time; `-2`, `-3`... on PC, MediaStore's " (1)" on Android when the name exists).

- **Real-time safety** (`kl::RecordTap`): the audio callback copies each output frame (clamped, PCM16, rounded) into a lock-free single-producer/single-consumer ring of 5.5 s (1 MB, allocated on the first take by the encoder thread); it never blocks or allocates. One encoder thread per take drains it. If the encoder falls more than 5.5 s behind, new frames are dropped (counted), never the callback.
- **End of a take**: the user stops it, the host stops (the take ends normally and the file is kept), or an error: storage below 64 MB free (checked every 2 s; the take is finalized while there is room, so the file stays playable), the file cannot be created, or the encoder/writer fails. Nothing recorded → no file.
- **Android**: `MediaCodec` AAC encoder + `MediaMuxer`. Android 10+: MediaStore `Music/KaraokeLink` (shared Music folder, no permission; pending until complete, deleted if it fails). Android 9 (API 28): the app's own external Music folder `Android/data/com.karaokelink/files/Music/KaraokeLink` (no new runtime permission; visible over USB and in file managers, removed when the app is uninstalled).
- **PC**: Media Foundation sink writer with the AAC encoder built into Windows, to `<Music>\KaraokeLink` (the Music known folder, normally `%USERPROFILE%\Music`; created when missing). If Media Foundation is missing or fails: `RECORDING_FAILED|<step> 0x<HRESULT> <message>` (e.g. Windows N without the Media Feature Pack).

## Channel names and device memory

- Senders identify themselves after ACCEPT (docs/PROTOCOL.md): Android `KL1 HELLO <sessionId> <deviceId> <base64url(utf8 name)>` (sent with ACCEPT and on the next two ticks; again after a rename), web microphone `{"type":"hello","deviceId":"…","name":"…"}` on its data channel once per session (and after a rename). Old hosts ignore both.
- `deviceId`: a stable random id per installation/browser (Android: 128-bit hex in `SharedPreferences` `karaokelink.sender`; web: `localStorage` `karaokelink.deviceId`). Main devices never store or show it: they use `deviceKey` = first 12 hex characters of SHA-256(deviceId), shown as `deviceId` in `PeerInfo`/`Channel`.
- Name: default on Android = the phone's user-visible device name (`Settings.Global.DEVICE_NAME`, else `Build.MODEL`); web = "Web mic " + first 4 characters of its id (uppercase), user-editable (`engine.setName`). Rules on every platform: control and bidi/zero-width characters removed, whitespace collapsed, trimmed, at most 32 characters (code points); an empty result means "no name".
- Channel name shown = custom name given on the main device, else the sender's name, else "" (UI shows its own label, e.g. "Mic 2").
- The main device remembers per device key: custom name, gain, bass, treble, reverb send, vocal removal flag and (0.7) key change and the buffer mode as a microphone and as music, and (0.7.4) the pop & wind filter as a microphone. **Not** the mute (a muted singer who reconnects is audible again). Remembered values are written when the user changes them on the main device (debounced: PC writes `devices.json` in the app data directory at most once a second and when the host stops; Android writes `SharedPreferences` `karaokelink.devices` on its 500 ms tick). At most 64 devices, least recently used dropped first. Re-applied once per session, on its first HELLO; later HELLOs only refresh the sender's name.
- Reset/forget: "reset channel" puts a live channel back to defaults (original key, auto buffer, pop & wind filter on for a microphone; mute untouched, custom name cleared) and forgets its device; "forget device" removes a remembered device (a connected channel keeps its current settings for this session).
- Key change: remembered for the device and applied only when it connects as a music sender. Changes made while the same phone is connected as a microphone keep the remembered key change. Files written before 0.7 read as 0.

## Latency measurement

Redesigned in 0.7.5 (`app/src/main/cpp/LatencyProbe.h`, `kl::LatencyProbe`, one implementation for both main devices; simulations in `tests/latency_probe_test.cpp`). The 0.6–0.7.4 probe (five 10 ms chirps at −9 dBFS, 683 ms apart, starting the instant the user tapped) rarely worked on real devices: see "Why the old probe failed" below.

**Flow** (about 15 s): tap **Measure** → **prepare** 5 s (countdown, Cancel) → **measure** ~9.5 s (progress, Cancel) → result or a failure with a hint.

1. **Prepare (5 s).** The measured channel is ducked out of the mix at once (5 ms ramp) and stays muted on the speaker until the capture ends, so bringing the phone to the speaker cannot howl. Nothing plays yet. The main device tells the sender to bypass its own processing (`KL1 MEASURE <id> ON`, see [PROTOCOL.md](PROTOCOL.md#measure-raw-microphone-while-the-main-device-measures-latency-075)). The UI shows "Hold the phone near the speaker" and a countdown.
2. **Measure (~9.5 s).** 8 logarithmic sweeps, 100 ms each, 500 Hz → 4 kHz, 5 ms raised-cosine fades, peak 0.5 (−6 dBFS), one every 1.2 s, are added to the final output (Android: after master gain and the added delay; PC: after master gain/mute, so they play even when the master is muted or at 0). Meanwhile the measured channel's **decoded playout samples are captured before the pitch shift, pop & wind filter, EQ, fader and mute** (the pre-mute signal), on the output's frame clock.
3. **Analyse** (another thread, one sweep per call as soon as its window is complete). Per sweep a matched filter (FFT cross-correlation with the analytic sweep, so its envelope is polarity independent) covers lags 0–1000 ms; the next sweep starts 1.2 s later, so the window is never ambiguous. A sweep counts when its peak is ≥ 10× the median of the correlation envelope (the correlation's noise floor; noise, tones and music alone stay below ~5–9) and its normalized correlation is ≥ 0.05 (rejects a noise gate that opened on unrelated sound). The onset is the earliest local peak in the 200 ms before the strongest that reaches half of it (direct sound before louder reflections, a sender echo effect or speaker distortion products).
4. **Result.** Detections are clustered within ±6 ms; the largest cluster needs ≥ 3 members and more than half of all detections. Result = the cluster's median; `confidence` = (agreeing sweeps / 8) × (0.5 at the detection threshold … 1 from 12 dB above it). Missing early sweeps (the phone arrived late), a sweep swallowed by a gate, or one wrong pick do not change the result.

- **What the number is**: (frame where the sweep is found in the channel's playout stream) − (frame where the mixer rendered it). It includes the main output buffer, DAC/driver and speaker (Bluetooth too), the air path (≈2.9 ms per metre), the sender's capture, DSP and 5 ms packetizing, Wi-Fi/network, the main device's receive queue and the channel's playout buffer: how late a singer hears themselves from the speaker. Not included: the Android main device's added delay (video sync), which listeners hear on top. Detectable range 0–1000 ms.
- **Failures** (each with its own hint in the UI): **`silent`** — the channel carried digital silence the whole time (sender muted, its noise gate never opened, or no audio arrived): unmute the phone's microphone / turn off its noise gate; **`noisy`** — the background was loud (25th percentile of 25 ms block RMS ≥ −40 dBFS) or the detections disagreed: pause the music, keep the room quiet, hold the phone closer; **`quiet`** — sweeps not heard over a quiet background: turn the speaker up or hold the phone closer; **`channelGone`** — the slot was empty or its session ended; **`timeout`** — no audio callback for 2 s (output stopped). Cancel returns to idle (no result). Music channels are not offered the measurement (they capture app audio, not the room).
- **Accuracy (simulation, `tests/latency_probe_test.cpp`)**: the full loop speaker → delay → room reflections and noise → sender processing → PCM16 packets → jitter/loss → playout → probe. Round trips of 43–903 ms are measured exactly (error 0.00 ms at 48 kHz) with callbacks of 192–1024 frames, as are: Bluetooth 300 ms + Stable buffer + 60 ms jitter + 1 % loss; the phone arriving 3.5 s late (5/8 sweeps); a playout buffer dropping 5 ms mid-run (the earlier value); a noisy room (noise 6 dB under the sweep); karaoke music in another channel; a far, quiet speaker (sweep at −50 dBFS at the mic); an old Android sender with its noise gate at maximum, echo and reverb on (also 2.5 s late); browser-style AGC + noise suppression; and all of Bluetooth, late, noisy, AGC/NS and loss together. Failures are classified: muted sender and a gate that never opens → `silent`, a far too soft speaker and a phone that never came near → `quiet`, sweep 34 dB under the room noise → `noisy`. Real rooms, phones and speakers still need device testing (docs/TESTING.md).
- **Real-time safety**: the callback only writes a preallocated 1.8 MB capture buffer (allocated by the first request on the control thread) and steps a state machine of atomics. The FFTs (2 × 65,536 points per sweep) run on another thread (PC: the host worker loop; Android: a short-lived analyzer thread) with ~3.5 MB of buffers allocated once. Not across host restarts (a restart ends the measurement; the sender's 20 s timeout restores its processing if the OFF is lost).

### Why the old probe failed

Found while redesigning (0.7.5):

- **No time to get ready**: the chirps started the instant Measure was tapped and the whole run was 3.4 s, so the phone was usually still far from the speaker (or in the singer's hand across the room) for most or all of the chirps.
- **Too little signal**: a 10 ms chirp at −9 dBFS has only ~16 dB of matched-filter gain; at a few metres, under the karaoke music of the other channels (which keeps playing), its normalized-correlation confidence rarely reached the 0.3 threshold in 3 of 5 repeats. The new 100 ms sweep at −6 dBFS has ~25 dB and is detected against the correlation's own noise floor instead of against the signal level.
- **Sender processing**: the Android sender's noise gate (up to 0.08 peak) removed quiet chirps completely and its attack (~10 ms) ate most of a 10 ms chirp; its echo effect added an equally loud copy 140 ms later that could win the "strongest peak" (the onset search only looked 2.5 ms back). Now senders send the raw microphone while measured (MEASURE), and the detector tolerates a gate, AGC/noise suppression and echoes from old senders.
- **Too short a window**: 683 ms per repeat (672 ms detectable) is not enough for Bluetooth speakers with large buffers plus a Stable (80–160 ms) playout buffer. Now 1000 ms.
- **Strict consistency**: 3 of 5 within 5 ms of the median failed when the first chirps were missed or the playout buffer adapted by one 5 ms block mid-run. Now clustering over 8 sweeps.
- **One failure message for everything** ("not detected"): the user could not tell a muted phone from a noisy room. Now silent / noisy / quiet.

## PC host (Tauri) commands and status

Status `peers[]` entries (`PeerInfo`, camelCase JSON):

```json
{ "slot": 1, "kind": "mic" | "music", "transport": "android" | "browser",
  "address": "192.168.1.21", "level": 0.0, "bufferMs": 15,
  "gain": 1.0, "muted": false, "mutedBySender": false, "synced": false, "stereo": false,
  "name": "Phone A", "customName": false, "deviceId": "3eb1bd439947",
  "bass": 0.0, "treble": 0.0, "reverb": 0.0, "vocalRemoval": false,
  "pitch": 0, "bufferMode": "auto" | "low" | "stable", "popFilter": true }
```

(`pitch` (0.7) is the key change in semitones, −6..6, always 0 for microphones; `bufferMode` (0.7) is the requested buffer mode, `bufferMs` its effect; `slot` is 1-based as today; `stereo` is true for a music channel that negotiated stereo; `name`/`deviceId` are "" until the sender sent HELLO (0.5 senders never do), `name` is also "" for a channel without any name; `vocalRemoval` is always false for mono channels.)

`host_status().latency` (null until a measurement was started, after a cancel, and when the host stops):

```json
{ "slot": 2, "state": "preparing" | "measuring" | "done" | "failed", "ms": 84.2 | null,
  "confidence": 0.93, "reason": null | "quiet" | "noisy" | "silent" | "channelGone" | "timeout",
  "countdown": 5, "progress": 0.42, "detections": 8 }
```

(`ms` rounded to 0.1 ms and `confidence` only when done; `countdown` = whole seconds until the first sweep while preparing (5..1), else 0; `progress` 0..1 while measuring (1 when done), else 0; `detections` = agreeing sweeps when done, sweeps detected when failed, out of 8. 0.6–0.7.4 reported `"measuring"` from the start and the reason `"notDetected"`.)

`host_status().recording` (0.7; always present, reset to idle when the host starts):

```json
{ "state": "idle" | "recording" | "error",
  "file": "KaraokeLink-20261201-210507.m4a" | null,
  "seconds": 83,
  "error": null | "DISK_FULL|" | "RECORDING_FAILED|<reason>" }
```

(`file` is the current or last take's file name in the recordings folder, `null` before the first take or when nothing was saved; `seconds` whole seconds recorded; after a stop `state` is "idle" and `file`/`seconds` describe the saved take. When the host stops, the take ends normally and is saved.)

Commands (slots 1-based; "HOST_STOPPED|" when the host is not running; values outside the ranges are rejected with an error, not clamped):

- `set_channel_gain { slot, gain: 0..2 }`, `set_channel_muted { slot, muted }` (0.7.5: a sender with `synced` follows these and the EQ/reverb commands; `mutedBySender` is true while the mute came from the sender's own button, shown as "Mic off")
- `set_channel_eq { slot, bass: -12..12, treble: -12..12 }` (dB)
- `set_channel_reverb { slot, send: 0..1 }`
- `set_channel_vocal_removal { slot, enabled }` ("NOT_STEREO|" when enabling on a mono channel or an empty slot)
- `set_channel_pitch { slot, semitones: -6..6 }` (0.7, integer; "NOT_MUSIC|" for a microphone, a browser channel or an empty slot unless `semitones` is 0; changes crossfade over 8 ms)
- `set_channel_pop_filter { slot, enabled }` (0.7.4; microphone channels, Android or web mic; "NOT_MIC|" for a music channel or an empty slot; crossfades over 10 ms; remembered for the device as a microphone)
- `set_channel_buffer { slot, mode: "auto" | "low" | "stable" }` (0.7; any channel; applied live without a gap; remembered for the device as the channel's kind; other strings rejected)
- `set_channel_name { slot, name: string | null }` (cleaned to ≤ 32 characters; null/blank = the sender's name; > 256 bytes rejected)
- `reset_channel { slot }` (defaults incl. key 0, buffer auto and the pop & wind filter on for a microphone, mute untouched, device forgotten)
- `forget_device { deviceId } → boolean`, `remembered_devices → [{ deviceId, name, gain, bass, treble, reverb, vocalRemoval, pitch, bufferModeMic, bufferModeMusic, popFilter }]` (most recent first; `devices.json` entries without the buffer modes, or with unknown values, load as auto; without `popFilter`, or with a non-boolean value, as on)
- `measure_latency { slot }` (starts the 5 s preparation, then ~9.5 s of sweeps; "CHANNEL_EMPTY|" for an empty slot, "LATENCY_BUSY|" while one runs; poll `host_status().latency`)
- `cancel_latency` (0.7.5: stops a running measurement, `latency` becomes null and the channel fades back in; also succeeds when none runs)
- `start_recording → string` (0.7: the file name; while recording it returns the running take's name; "HOST_STOPPED|", "DISK_FULL|" (< 64 MB free), "RECORDING_FAILED|<reason>" (folder or Media Foundation failure); poll `host_status().recording`)
- `stop_recording` (0.7: ends and saves the take; nothing happens when not recording or when the host is stopped)
- `open_recordings_folder` (0.7: opens `<Music>\KaraokeLink` in Explorer, creating it; "RECORDING_FAILED|<reason>" when it cannot be created, "LINK_FAILED|<reason>" when Explorer cannot start)

Gain, EQ, reverb, vocal removal, key change, buffer mode, pop & wind filter and name changes are remembered for the channel's device (when it sent HELLO). Existing commands stay: `host_status`, `desktop_info` (`maxMicrophones`, `micMuted`, version...), `changelog`, `open_link`, `configure_tray`, `list_outputs`, `select_output`, `start_host`, `stop_host`, `set_gain` (master), `set_low_latency`, `set_mic_muted` (master mute).

## Android main device (Kotlin) API

`NativeAudio`: `setPeerGain(id: Int, gain: Float)`, `setPeerMuted(id: Int, muted: Boolean)`, `setPeerEq(id, bass, treble)`, `setPeerReverb(id, send)`, `setPeerVocalRemoval(id, enabled)`, `setPeerPitch(id, semitones)` (0.7), `setPeerBufferMode(id, request)` (0.7, `kl::BufferRequest` from `BufferMode.request(kind)`), `setPeerPopFilter(id, enabled)` (0.7.4; a new session starts off, the repository turns it on for microphones), `measureLatency(id): Boolean`, `cancelLatency(): Boolean` (0.7.5), `latency(): LatencyMeasurement?` (all by session id; `latencyResult()` = phase, session, ms × 100, confidence × 1000, detections, preparation ms left, progress × 1000), sender: `setMicMeasure(on)` (0.7.5, raw microphone while measured), `allowPeer(id, ip, stereo)`, `startSender(ip, session, stereo)`; recording tap (0.7, encoder thread only): `recordStart(): Int` (token), `recordRead(token, pcm: ByteBuffer, maxFrames): Int` (-1 when the host stopped), `recordStop(token)`, `recordDropped(token)`. The session state exposes a list of channels: `id`, `kind` (MIC/MUSIC), `address`, `level` (0..1), `bufferMs`, `gain`, `muted`, `stereo`, (0.6) `name`, `customName`, `deviceId`, `bass`, `treble`, `reverb`, `vocalRemoval`, and (0.7) `pitch` (semitones, always 0 for microphones) and `bufferMode` (AUTO/LOW/STABLE), and (0.7.4) `popFilter` (always false for music), and (0.7.5) `mutedBySender` and `synced` (see "Shared channel settings"), so the Compose mixer screen can render one strip per channel (stereo music shows a Stereo badge).

`SessionRepository` (host role; unknown ids ignored, values clamped): `setChannelGain(id, gain)`, `setChannelMuted(id, muted)`, `setChannelEq(id, bass, treble)`, `setChannelReverb(id, send)`, `setChannelVocalRemoval(id, enabled)` (ignored for mono channels), `setChannelPitch(id, semitones: Int)` (0.7; −6..6, ignored for microphones), `setChannelBufferMode(id, mode: BufferMode)` (0.7; any channel; remembered for the channel's kind), `setChannelPopFilter(id, enabled)` (0.7.4; ignored for music channels; remembered for the device as a microphone), `setChannelName(id, name: String?)`, `resetChannel(id)`, `forgetDevice(deviceId)`, `rememberedDevices(): List<RememberedDevice>` (0.7: with `pitch`, `bufferModeMic` and `bufferModeMusic`; stored as tab-separated fields 9 and 10, 7/8-field lines read as AUTO for both, a 9-field line (0.7 pre-release, one mode) applies it to both; 0.7.4: `popFilter` as field 11, "0" = off, missing or anything else = on), `measureLatency(id)` (microphone channels), `cancelLatency()` (0.7.5), `startRecording()` / `stopRecording()` (0.7; start is ignored outside host mode and while recording; stop is asynchronous, the file is saved by the encoder thread). `SessionState.recording: Recording` (0.7) = `state` (IDLE/RECORDING/ERROR), `fileName` (current or last saved take, null before the first or when nothing was saved), `seconds` (updated on the 500 ms tick), `error` (NO_SPACE: storage below 64 MB, take stopped and saved; STORAGE: the file could not be created; ENCODER: MediaCodec/MediaMuxer failed). The take also ends (saved) when the host stops or restarts (e.g. output device change). `SessionState.latency: LatencyMeasurement?` = `channelId`, `state` (PREPARING/MEASURING/DONE/FAILED), `ms`, `confidence`, `failure` (QUIET/NOISY/SILENT/CHANNEL_GONE/TIMEOUT), and (0.7.5) `countdown` (s), `progress` (0..1), `detections`; null after `cancelLatency()`. Sender role: `SessionState.measuring` (0.7.5) while the main device measures this phone (KL1 MEASURE). Sender role: `setSenderName(name: String?)` (null/blank = phone name) and `SessionState.senderName`. Sender role (0.7.5): `setOwnChannel(gain?, bass?, treble?, reverb?)` (requests to the main device), `SessionState.ownChannel: ChannelMix?` (the main device's values; null while it does not share them), `SessionState.micMutedByHost`; `MicEffects` holds only the noise gate.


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
