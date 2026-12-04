# KaraokeLink protocol v1

IPv4 UDP on one LAN. No Internet signaling. The main device ("host") listens on fixed ports; senders use ephemeral source ports.

| Channel | Port (main device) | Payload |
|---|---:|---|
| Discovery | 40101 | UTF-8 `KL1 DISCOVER`; reply `KL1 HOST <name>` (unicast to the sender's source port) |
| Control | 40100 | UTF-8 text, at most 512 bytes |
| Audio | 40102 | Binary `KLA1` packets: 504 bytes (mono) or 984 bytes (stereo, music channels that negotiated `STEREO`); 0.9.1: the same packets encrypted as `KLE1` (16 bytes more) |

The Windows main device also runs the web microphone pairing server on TCP 40103 and advertises mDNS on UDP 5353 (see [web-mic/README.md](../web-mic/README.md)).

## Discovery

- The main device advertises the DNS-SD service `_karaokelink._udp.` on control port 40100 (Android NSD, PC mDNS).
- A sender resolves advertised services to IPv4 and sends `KL1 DISCOVER` by unicast to them, and by broadcast, every 1.5 s, from its own ephemeral source port.
- Main devices answer `KL1 DISCOVER` on both 40101 and 40100 with `KL1 HOST <name>` to the sender's source port (Android: the phone's device name; PC: `KaraokeLink PC`). A discovery request never creates a session.
- A host appears in the list only after a real `KL1 HOST` reply, so stale NSD cache entries are never shown.
- Unicast fallback: after 2 s the sender also probes the IPv4 addresses of its connected Wi-Fi subnet, at most a /24 per interface (smaller prefixes as they are), skipping its own, network and broadcast addresses, 15 ms apart, less often once a host is known.
- Confirmed hosts are re-probed every 1.5 s and removed after 5 s without a reply.
- Senders can skip discovery by scanning a QR code (see [MIXER.md "Scan a QR code to connect"](MIXER.md#scan-a-qr-code-to-connect-07-android-senders)) or by entering an IP.

## Control messages

```text
Sender -> Host  KL1 CONNECT <nonce>                  # microphone channel (format unchanged since 0.4)
Sender -> Host  KL1 CONNECT <nonce> MUSIC            # music channel, mono (0.5+)
Sender -> Host  KL1 CONNECT <nonce> MUSIC STEREO     # music channel asking for stereo (after 0.5.0)
Host -> Sender  KL1 ACCEPT <nonce> <session-id>
Host -> Sender  KL1 ACCEPT <nonce> <session-id> STEREO   # only in reply to CONNECT ... MUSIC STEREO
Host -> Sender  KL1 FULL <nonce>                     # all 8 slots in use (any kind)
Sender -> Host  KL1 PING <session-id> <monotonic-ms>
Host -> Sender  KL1 PONG <session-id> <same-monotonic-ms>
Sender -> Host  KL1 BYE <session-id>                 # best effort; the timeout is the fallback
Sender -> Host  KL1 HELLO <session-id> <deviceId> <base64url(name)>   # 0.6+, after ACCEPT, no reply
Host -> Sender  KL1 MEASURE <session-id> ON|OFF      # 0.7.5+, latency measurement, no reply
Sender -> Host  KL1 SET <session-id> <id> [key=value ...]   # 0.7.5+, shared channel settings (microphones)
Host -> Sender  KL1 STATE <session-id> <version> <ack> muted=0|1 gain=G bass=B treble=T reverb=R [echo=E]   # 0.7.5+ (echo 0.8+)
Host -> Sender  KL1 KICK <session-id> <seconds>      # 0.8+, the main device removed this sender (0 = may rejoin at once)
Host -> Sender  KL1 FULL <nonce> BLOCKED <seconds>   # 0.8+, refused: this device is in a cooldown (old senders read it as FULL)
Sender -> Host  KL1 HEALTH <session-id> paused=<blocks> [rssi=<dBm>]   # 0.8.5+, every 2 s, no reply
Sender -> Host  KL1 KEY <session-id> <base64url(32-byte public key)>   # 0.9.1+, after ACCEPT, until answered
Host -> Sender  KL1 KEY <session-id> <base64url(32-byte public key)>   # 0.9.1+, the answer: audio is encrypted from then on
```

- CONNECT is retried about every 500 ms with the same nonce, for up to 4 s. A retry from the same source IP/port with the same nonce, kind and stereo flag gets the same session, so a lost ACCEPT does no harm.
- PING/PONG every 500 ms; the session times out after 4 s without traffic. Times are monotonic, never wall clock. One-way latency is not measured (the two clocks are not synchronized).
- ACCEPT is only taken from the chosen host's IPv4/port with a matching nonce. Audio is only accepted when the session id is in the host's peer table and the source IP matches.
- Stopping the main device ends all sessions; senders must reconnect. The Android main device also restarts (ending sessions) when its output changes; the PC keeps sessions and sockets and only replaces the output stream.
- **Reconnect after a dropped session** (Android senders 0.8.4+): when a live session gets no PONG for 4 s (the Wi-Fi dropped, the phone walked out of range), the sender sends `BYE` for it, stops its audio and keeps its foreground service, main device and mute. It then sends `CONNECT` every 500 ms with **one** new nonce (a lost ACCEPT is answered with the same session) for up to 2 minutes, without the 4 s limit of a first connect; a plain `FULL` does not end it (a slot may free up), `FULL … BLOCKED` starts the cooldown countdown instead. A music sender whose dropped session was stereo asks only `MUSIC STEREO` (no mono fallback, however long the gap). After the new ACCEPT it sends `BYE` for the old session again (in case the main device still holds it) and the usual HELLO, so the main device restores the channel's settings from its device memory. After 2 minutes it gives up as before ("no answer"). Older main devices need nothing new: it is an ordinary CONNECT. The web microphone (0.8.6) does the same over its own pairing: a live link that drops is paired again every 2 s for up to 2 minutes with the same microphone (web-mic/README.md "Reconnect").
- **Wi-Fi priority** (0.8.4): Android senders mark their audio and control packets DSCP EF (IP TOS `0xB8`), which Wi-Fi maps to the voice access category (WMM AC_VO), and an Android main device marks its control answers the same way (Windows ignores the marking without a QoS policy, so the PC does not set it); routers that ignore it change nothing. While sending (and on an Android main device) the app also holds Android's low-latency Wi-Fi lock (Android 10+, in front with the screen on) next to the high-performance lock, so Wi-Fi power save does not hold packets back.

### Channel kinds

- 3-part CONNECT = microphone. 4-part CONNECT ending in `MUSIC` = music & instruments (5-part `MUSIC STEREO`: see below). Other 4th words are ignored.
- Microphones always send the 3-part message, so they still work with 0.4.x hosts. A 0.4.x host ignores the 4-part message; the music sender times out and asks the user to update the main device.
- Both kinds share the pool of 8 slots (including browser microphones on a PC, which are always kind microphone) and use the same ACCEPT/FULL/PING/PONG/BYE and `KLA1` audio.
- Each channel's mixer settings are described in [MIXER.md](MIXER.md).

### HELLO: sender name and identity (0.6+)

After ACCEPT an Android sender sends `KL1 HELLO <session-id> <deviceId> <name>` to the control port at once, again with the next two PINGs (UDP may drop it and there is no reply), and again whenever the user renames the sender.

- `<deviceId>`: a random id, stable per app installation (Android: 128 bits as 32 hex characters in SharedPreferences). 8–64 characters of `A-Z a-z 0-9 - _`. Not a hardware id. Hosts never store or show it; they use the device key = first 12 hex characters of SHA-256(deviceId).
- `<name>`: UTF-8 display name encoded as base64url (padding optional), at most 172 characters (128 bytes). An empty name is sent as `IA` (one space). Default: the phone's user-visible name (`Settings.Global.DEVICE_NAME`, else `Build.MODEL`).
- The host checks: exactly 5 parts; the session id matches a peer and the source IP/port match that session (nobody can name someone else's session); valid deviceId; valid base64url and UTF-8. Otherwise the message is ignored. Names are cleaned the same way on every platform: control and bidi/zero-width characters removed, whitespace collapsed, trimmed, cut to 32 code points; an empty result means no name.
- The first HELLO of a session sets its device (and the host applies that device's remembered settings). Later HELLOs with the same deviceId only update the name; a different deviceId is ignored.
- Compatibility: 0.5.x hosts (Android `HostSessions`, PC `protocol.rs`) parse the 3rd part as a session id, find the peer, see it is not PING/BYE and do nothing (unit tests replay the old parsers). 0.5.x senders never send HELLO: their channel has no name and no memory. The longest HELLO is about 260 bytes, within the 512-byte control limit.

The web microphone (PC only) sends the same data once on its WebRTC data channel `pcm` after it receives `{"session":…}`, and again after a rename:

```json
{"type":"hello","deviceId":"<32 hex from localStorage karaokelink.deviceId>","name":"Web mic 3EB1"}
```

Default name: "Web mic " + the first 4 characters of the id in upper case, editable (stored in `localStorage` `karaokelink.micName`). The host validates and cleans it with the same rules. The message must fit 504 bytes like every data-channel message. Older hosts ignore unknown `type`s.

### MEASURE: raw microphone while the main device measures latency (0.7.5)

While a main device measures a microphone channel's round-trip latency ([MIXER.md "Latency measurement"](MIXER.md#latency-measurement)) it asks that sender to send its plain microphone, so its own processing cannot remove or smear the test sweeps.

- `KL1 MEASURE <session-id> ON` goes to the sender's control source address and port (where PONG goes) when the measurement starts (the 5 s preparation) and again every 2 s while it prepares or measures (UDP may drop one). `KL1 MEASURE <session-id> OFF` follows when it ends, fails, is cancelled or the slot's session changes: the Android main device sends it on the next 2 ticks (500 ms apart), the PC 3 times 250 ms apart (and once when its host stops). No reply.
- Sender (Android 0.7.5+): accepted only from the chosen host's control port, with exactly 4 parts and its own session id, and only by microphone senders. ON: the native engine sends the raw microphone (the noise gate, its only processing since 0.7.5, is bypassed; the DSP keeps running so its state stays current; **the sender's mute still applies**) and the sender screen shows "The main device is measuring latency…". OFF, **20 s after the last ON** (safety timeout), a disconnect or a new session restore the normal processing.
- Android microphones already capture with `InputPreset::Unprocessed` (no platform AGC/noise suppression/AEC), so the raw path really is raw.
- Compatibility: older senders ignore the unknown word (their control handler only acts on ACCEPT/FULL/PONG) and are still measurable — the probe is built to survive a gate, AGC/noise suppression and an echo effect (`tests/latency_probe_test.cpp`). Older hosts never send it. A music sender ignores it (it has no microphone DSP).
- Web microphone (PC only): no new message. While its channel is measured the PC adds `"measure": true` to the pong it sends for each page ping (once a second): `{"type":"pong","t":123.4,"measure":true}`. The page shows a notice; it always sends its microphone as it is (volume and tone are applied on the PC since 0.7.5; mute still applies; `getUserMedia` already asks for no echo cancellation, noise suppression or auto gain, and there is no software gate). A pong without the field ends it at once, otherwise it ends 20 s after the last such pong. Older pages ignore the field.

### STATE / SET: shared channel settings (0.7.5)

A microphone channel's **mute, fader (gain), bass, treble, reverb send and (0.8) echo send** are one shared state. The main device is the authority and does all the processing; the sender only sends requests and shows the main device's state. The sender's audio never changes because of these settings (it sends its gated microphone as before); only its own mute also silences it locally. Control messages travel on the control socket only, never in audio packets.

```text
Sender -> Host  KL1 SET 1234 0                                  # announcement: "I take part"
Sender -> Host  KL1 SET 1234 7 muted=1 gain=1.50                # request 7: the keys changed, not yet confirmed
Host -> Sender  KL1 STATE 1234 12 7 muted=1 gain=1.50 bass=0.0 treble=-3.0 reverb=0.20 echo=0.30
```

- Values: `muted` 0/1; `gain` 0.00–2.00 (2 decimals); `bass`, `treble` −12.0–12.0 dB (1 decimal); `reverb` and `echo` 0.00–1.00 (2 decimals). Counters (`<id>`, `<version>`, `<ack>`) are decimal 0–2147483647. A SET with a malformed or out-of-range value, a repeated key or more than 8 pairs is ignored as a whole; unknown keys are skipped (room for later keys). A STATE must carry the five keys `muted`, `gain`, `bass`, `treble` and `reverb`; 0.8 main devices add `echo` (older senders skip it as an unknown key; a 0.8 sender that gets a STATE without `echo` knows the main device has no echo and hides that slider).
- **Sender** (Android 0.7.5+ microphones, web mic): `<id>` counts its own requests in this session; a SET carries every key the user changed since the last confirmed one. It sends `KL1 SET <session> 0` right after ACCEPT (`KL1 SET <session> 1 muted=1` when the phone is already muted), then a new SET at once on each change but at most every 100 ms while a slider is dragged (plus the final value), and repeats the last one every 500 ms (with the PING) until a STATE has `ack >= id`. Without any STATE it keeps announcing every 500 ms and hides its sliders ("Adjust on the main device"). The mute button acts locally at once (silence, privacy, less traffic) and asks the main device; unmuting does the same.
- **Main device**: accepts SET only from the session's own control address and port, only from microphone senders (music senders are ignored), and applies each `<id>` once (a SET with `id <= ack` is only confirmed again). The changes go through the same path as its own controls (they are remembered for the sender's device, like a change made on the main device). It then sends `KL1 STATE` to the sender's control address and port: on every change of the five values (whoever made it: its own UI, the sender, a remembered device restored on HELLO, Reset channel), at most every 100 ms (the last value is never lost), once more after each SET (the confirmation), and every 3 s as a snapshot. `<version>` counts the STATEs whose values changed; `<ack>` is the last applied SET id. Nothing is sent to senders that never sent SET.
- **Sender receiving STATE**: only from the chosen host's control port and its own session. A STATE with a lower `<version>` than the last one is ignored (reordering). The sender shows the host's values, except for keys of its own requests that the STATE does not yet acknowledge (`ack < id`): those keep the user's value so a slider never jumps back while dragging. Once acknowledged, the host's value always wins. A mute that differs from the phone's is followed (the phone stops or resumes sending sound) and, when it is a mute, shown as "Muted by the main device".
- Last writer wins: a request overwrites only the keys it carries; a change on the main device is sent back at once. Neither side ever answers a STATE with a SET or a SET with anything but a STATE, so there are no loops.
- "Mic off": the main device shows a mute that came from the sender's own button as "Mic off"; its own mute button clears that.
- Not remembered: a new session starts unmuted with the device's remembered settings (if any), and the next STATE tells the sender.
- **Traffic** (UDP payload; add 28 bytes of IP/UDP headers): STATE is about 80 bytes, SET 20–70 bytes. Idle, a channel costs one STATE every 3 s (≈ 36 B/s with headers); a slider drag at most 10 messages per second each way (≈ 1 kB/s), only while dragging. Audio is 100,800 B/s per microphone, so this is < 0.05 % idle.
- Web mic: the page adds `"set": {"id": 7, "muted": true, "gain": 1.5}` (same rules, JSON booleans and numbers) to its pings (once a second, and an extra ping right after a change, at most every 100 ms). The PC adds `"state": {"v": 12, "ack": 7, "muted": true, "gain": 1.5, "bass": 0, "treble": -3, "reverb": 0.2, "echo": 0.3}` (`echo` from 0.8 PCs; a page hides that slider without it) to a pong when it has something new for that page (a change, a confirmation or the 3 s snapshot), so most pongs stay as small as before. A PC change reaches the page with its next pong (within a second).
- Compatibility: 0.7.4 and older hosts parse the session id of SET, find the peer, see neither PING nor BYE and do nothing; older senders ignore STATE (unknown word). Old host + new sender: no STATE, so the sender hides its sliders and its mute stays local (as before). New host + old sender: no SET, so nothing is sent and the main device's controls stay local; its card says "Muted on this … only". Older web pages ignore `"state"`; older PCs ignore `"set"`.

### KICK and cooldowns: the main device disconnects a sender (0.8)

The main device can disconnect a channel ("Disconnect ▸ Now / Block 5 s / 10 s / 30 s / 60 s", docs/MIXER.md "Disconnect and ban"). The slot is freed at once; with a cooldown the main device refuses that device until it ends.

```text
Host -> Sender  KL1 KICK 1234 30                 # session 1234 removed; rejoin in 30 s (0: at once)
Sender -> Host  KL1 CONNECT 9f3a                 # during the cooldown
Host -> Sender  KL1 FULL 9f3a BLOCKED 23         # refused for 23 more seconds
```

- **Main device**: removes the session like a BYE (slot free, its audio dropped from then on) and sends `KL1 KICK <session> <seconds>` twice to the sender's control address and port (where PONG goes). For the cooldown, and at least 10 s, it answers every PING, SET or HELLO of that old session from that address with `KL1 KICK <session> <remaining>` instead of PONG, so a lost KICK is repeated within 500 ms. `<seconds>` is a decimal 0–3600, whole seconds rounded up; 0 means "may rejoin at once" (the "Now" choice, e.g. to reset a stuck connection; no cooldown is kept).
- **Cooldown** (in memory only: an app restart clears it; a host restart keeps it): identified by the device key from HELLO and by the sender's IPv4 (the only identity before HELLO, and for senders that never send HELLO). A CONNECT from a blocked IPv4 gets `KL1 FULL <nonce> BLOCKED <remaining>` (any kind, also stereo music). A HELLO whose device key is blocked (the phone came back on another address) removes that session at once with `KL1 KICK <session> <remaining>`, and the cooldown also takes the new address. "Allow back now" on the main device ends a cooldown early. Browser channels (web mic) are blocked by device key only (their address is not known; see below).
- **Sender (Android 0.8+)**: takes KICK only from the chosen main device's control port, with exactly 4 parts, its own session and a valid `<seconds>`; takes `FULL <nonce> BLOCKED <seconds>` (exactly 5 parts) only for one of its pending nonces. It stops sending at once (its foreground service and transport stay up), shows "You can rejoin in N s" with a live countdown and reconnects by itself with a fresh CONNECT when it reaches 0; `0` reconnects at once. While counting down it also sends one CONNECT (new nonce) every 2 s: each `FULL … BLOCKED` refreshes the countdown, an ACCEPT ("Allow back now" on the main device) connects at once, a plain 3-part FULL means the cooldown is over but all 8 slots are taken (shown as before). The user can stop waiting (Disconnect).
- **Older senders** ignore KICK (unknown word): their PINGs get no PONG, so after 4 s they show "main device not responding"; a CONNECT during the cooldown gets `KL1 FULL <nonce> BLOCKED <s>`, which every sender since 0.2 parses as FULL (they check only the word and the nonce), so they show "main device is full" — after the cooldown they are accepted again. 0.7.x and older main devices never send KICK or the extended FULL.
- Why not a new word for the refusal: a single datagram that old senders already treat as a refusal, with nothing that could be reordered (a separate `BLOCKED` before a `FULL` could arrive after it). A 0.8 sender tells the two apart by the part count.
- **Web mic (PC only)**: the PC answers each page ping of a removed session (for the cooldown, at least 10 s) with `{"error":"kicked","seconds":23}` instead of a pong, and does the same right after a hello whose device key is blocked (the browser's address is not known, so a blocked page is recognised by its hello, about a second after it joins; its packets until then are dropped like any audio of a session that is not in the table once it is removed). A 0.8 page keeps its microphone open, closes the WebRTC link, shows the countdown and pairs again by itself when it ends (`0`: at once); "Allow back now" does not shorten a page's countdown. Older pages stop on any `"error"` and show "connection lost" (`connection`).

### Banned devices (0.8)

"Ban this device" on the main device (docs/MIXER.md "Disconnect and ban") needs no new message: a banned device still connects and takes a slot, but from its HELLO on the main device never plays its audio (PC: its packets are dropped before the mixer; Android: the channel is held muted in the native mixer), confirms its SETs without applying them (the `<ack>` moves, the values do not), and its STATE says `muted=1`, so 0.7.5+ senders and web mics show "Muted by the main device" (they mute locally when they follow it). Unbanning sends the channel's real state again. Senders without HELLO (0.5) cannot be banned (only disconnected); senders without SET (0.7.4 and older) just stay silent on the main device.

### Stereo for music channels (after 0.5.0)

A music sender first sends `KL1 CONNECT <nonce> MUSIC STEREO` (retried every 500 ms with the same nonce). A host that supports it replies `KL1 ACCEPT <nonce> <id> STEREO`; that session must then send 984-byte stereo packets only.

If no ACCEPT arrives within 1.5 s (3 attempts), the sender switches to a new nonce and `KL1 CONNECT <nonce> MUSIC` and sends mono 504-byte packets (the 4 s timeout restarts). If an ACCEPT for the abandoned request arrives later, the sender releases that slot with `KL1 BYE <id>`. A 4-part ACCEPT always means mono, even in reply to a STEREO request.

Compatibility rules (checked against the 0.5.0 parsers):

- 0.5.0 hosts accept only a 3-part CONNECT or a 4-part one ending in `MUSIC`; a 5-part CONNECT is silently ignored, so the sender falls back to mono.
- 0.5.0 senders only parse a 4-part ACCEPT and never send a 5-part CONNECT, so a host sends `STEREO` **only** in reply to `CONNECT … MUSIC STEREO`.
- Other 5th words (`MUSIC SURROUND`, lower case, extra words) and `STEREO` without `MUSIC` are ignored. Microphones are never stereo.

| Host \ Sender | Microphone (any) | Music 0.5.0 | Music, later versions |
|---|---|---|---|
| 0.4.x | mono | does not connect (update hint) | does not connect after ~5.5 s (update hint) |
| 0.5.0 | mono | mono | mono after ~1.5 s fallback |
| Later versions | mono | mono | stereo at once |

### CODECS / CODEC: Opus transport (0.8.3)

```text
Sender -> Host  KL1 CODECS <session-id> OPUS [RESEND] [RED]   # after ACCEPT: this sender can send Opus
Host -> Sender  KL1 CODEC <session-id> PCM                    # send PCM (format 1)
Host -> Sender  KL1 CODEC <session-id> OPUS <ms> <kbps>       # send Opus (format 2): ms 5 or 10, kbps 16..510
Host -> Sender  KL1 CODEC <session-id> OPUS <ms> <kbps> RED   # 0.8.7: Opus with the previous packet (format 3)
```

- **Sender** (Android 0.8.3+, microphones and music): sends `CODECS` right after ACCEPT and again every 2 s (at most 10 times) until any `CODEC` for its session arrives. It always starts with PCM; on `CODEC` it switches its packets from the next one on (a 10 ms packet collects two 5 ms blocks). Other codec names after `CODECS` are allowed for later versions and are skipped by this one.
- **Main device** (PC and Android 0.8.3+): answers every `CODECS` and decides per channel from its **Audio transport** setting:
  - **Auto** (default): PCM; a channel with frequent dropouts is switched to Opus 10 ms for the rest of its session. A 5 s window with ≥ 10 concealed 5 ms blocks (1 %) is a bad window; 0.8.7 switches after 3 bad windows among the last 6 (30 s, the current one included). Before, one bad window was enough, so a single Wi-Fi stall switched a channel.
  - **Lowest latency**: PCM for everyone (the 0.8.2 behaviour).
  - **Save Wi-Fi**: Opus 10 ms for every sender that announced it.
  - Bitrate: microphones 64 kbit/s; music 96 (mono) / 160 (stereo) kbit/s, or 128 / 256 with **Music quality: High**.
  - It sends `CODEC` on a change and repeats it every 500 ms (at most 20 times) while the channel's packets are not yet in the wanted format (it sees byte 23 of each packet), so a lost `CODEC` costs at most 500 ms.
- **RED** (0.8.7): a sender that announces `RED` can attach the previous packet to every Opus packet (format 3, see "Audio packet"), and its resend covers Opus packets too ("Resend"). The main device then always asks it for `OPUS <ms> <kbps> RED`, for microphones and music: one lost packet is rebuilt exactly from the next one, without waiting, at about twice the Opus bytes (still a fifth of PCM or less). A main device never adds `RED` for a sender that did not announce it (0.8.3–0.8.6 senders refuse a `CODEC` with an extra word).
- Compatibility: older main devices ignore `CODECS` (unknown word), so the sender stays on PCM; senders that never announce (older apps, the web microphone) are never asked and stay on PCM. A main device never sends Opus-only messages to a sender that did not announce. Words after `CODECS <session-id>` are skipped when unknown.
- Cost (UDP payload, without IP/UDP headers): a 5 ms PCM microphone packet is 504 bytes; Opus at 64 kbit/s is 24 + ~40 bytes per 5 ms or 24 + ~80 per 10 ms. Opus 10 ms halves the packet rate (100/s instead of 200/s), which is what helps a crowded Wi-Fi most, at about 7.5 ms more delay (5 ms of collecting + 2.5 ms codec look-ahead); Opus 5 ms adds only the 2.5 ms look-ahead.

### Resend (0.8.5; Opus 0.8.7)

A sender that can resend says so in its codec announcement: `KL1 CODECS <session-id> OPUS RESEND` (0.8.3/0.8.4 main devices skip the extra word). The main device then asks it, **on the audio port**, for PCM packets missing from a sequence gap (0.8.7: also Opus packets, from senders that announced `RED` too):

| Offset | Bytes | Field |
|---:|---:|---|
| 0 | 4 | ASCII `KLR1` |
| 4 | 4 | Session id |
| 8 | 4 | First wanted sequence |
| 12 | 4 | Mask: bit i set = sequence first + 1 + i is wanted too (up to 33 packets per request) |

- **Main device** (`kl::ResendRequests` in `app/src/main/cpp/Resend.h`; Android `Engine.cpp`, PC `kl_desktop_push` / `kl_desktop_resend_request` with the host worker sending): when a packet arrives ahead of the next expected one, the packets in between count as lost; for a PCM session of a sender that announced RESEND it asks for them at once, from its audio socket (UDP 40102) to the address the session's audio comes from, and again every 20 ms (at most 3 times, never after 200 ms). Gaps longer than 48 packets (240 ms) are an outage: counted, not asked for. A missing packet that still arrives counts as recovered.
- **Opus** (0.8.7): from a sender that announced `RED` as well, missing Opus packets are asked for by their first sequence (a 10 ms packet has two; the mask bit of its second stays clear). Blocks that the next packet carries (format 3) count as recovered at once and are not asked for. A music channel (stable buffer) holds the packets after a gap for up to `playout target − 30 ms` (at most 100 ms; 50 ms at the 80 ms minimum) so a resent packet can still be decoded in order, then goes on with Opus loss concealment; the playout buffer plays from its reserve meanwhile, so the hold adds no delay. Microphones never hold: the attached previous packet is their repair. Opus gaps of older senders are only counted, as before. Lost and recovered counts are in 5 ms blocks (a PCM packet is one block).
- **Sender** (`kl::ResendHistory`): keeps the packets of its last 128 sequence numbers (640 ms; PCM, and 0.8.7 Opus up to 2048 bytes, keyed by their first sequence) and answers a request from the main device's address with the same bytes (same sequence), each packet at most 3 times. The playout buffer takes a resent packet if its turn has not been played yet and drops it otherwise, so nothing else changes.
- Cost: nothing without loss; per lost packet one 16-byte request and one resent packet. On a link with 3 % random loss and a 4 ms one-way delay, the Stable buffer goes from ~180 dropouts in 30 s to none (`tests/resend_test.cpp`). A stereo Opus music channel on the same link: ~100 concealed blocks in 20 s with plain Opus, ~4 with the previous packet attached, none with resend as well (`tests/opus_transport_test.cpp`).
- Older senders never announce RESEND and are never asked; older main devices never ask. The web microphone does not resend.

### HEALTH: why a channel drops out (0.8.5)

`KL1 HEALTH <session-id> paused=<blocks> [rssi=<dBm>]`, sent every 2 s by Android senders while live, no reply. `paused` counts the 5 ms blocks missing from pauses in what the phone sent since its session started (a gap between two packets longer than 50 ms and shorter than 2 s, minus a 20 ms capture chunk: `kl::SendPauses`); `rssi` is the phone's Wi-Fi signal (−126..−1 dBm; left out when unknown). The main device shows the main cause of a yellow or red signal light from it (docs/MIXER.md "Signal light"). Unknown keys are skipped (at most 8 are read); older main devices ignore the word (neither PING nor BYE).

### KEY: encrypted audio (0.9.1)

Audio from Android senders is encrypted on the network from 0.9.1 (the web microphone always was: WebRTC/DTLS). Each session agrees on its own key; nothing is stored, and there is no account or certificate.

```text
# the test keys of tests/packet_crypto_test.cpp (session 0x12345678)
Sender -> Host  KL1 KEY 305419896 B6N8vBQgk8i3VdwbEOhstCY3StFqqFPtC9_AsrhtHHw   # the sender's public key
Host -> Sender  KL1 KEY 305419896 VxR2nRFr92Q2rnS8eT0sMK0ZA8WaxSc4BcfiaYtBDDY   # the main device's public key
```

- **Key agreement**: X25519 (RFC 7748). After ACCEPT the sender makes a fresh random secret for the session and sends its public key (unpadded base64url, 43 characters) at once and again with every PING (500 ms), at most 20 times, until the main device answers. The main device makes its own fresh secret for the session, answers with its public key, and answers a repeat of the same key with the same answer (its first answer may be lost); a different key for a session that has one is ignored. Both sides then compute the **audio key** = BLAKE2b-256 of `KaraokeLink audio v1` (20 ASCII bytes) ‖ the X25519 shared secret ‖ the sender's public key ‖ the main device's public key ‖ the session id (4 bytes, big-endian). An all-zero shared secret (a degenerate public key) is refused: no answer, no key. The secrets are wiped once the key is derived.
- **Packets** (`KLE1`, see "Audio packet"): from the packet after the answer arrived, the sender seals every packet, resends included. The 24-byte header stays readable (the main device routes, orders and checks sizes with it) and is authenticated; the payload is encrypted with XChaCha20-Poly1305 (the same construction as libsodium's `crypto_aead_xchacha20poly1305_ietf`), and a 16-byte tag follows. The 24-byte nonce is the header itself: unique for every packet under one key, because a key belongs to one session (fresh secrets on both sides) and a session never reuses a sequence number. A resend repeats the very same sealed bytes.
- **Main device**: a sealed packet is opened with the key of the live session it names, from the session's address, else dropped (a wrong key, a changed byte, a forged packet). From the session's first sealed packet on, its plain `KLA1` packets are dropped too, so nobody else can talk into an encrypted channel. Before that it plays plain packets as before.
- **Sender**: a new session holds its audio back for up to 1 s while the answer comes (normally one round trip, a few milliseconds), so even the first sound is encrypted; without an answer by then it sends plain packets and seals as soon as one arrives. After 20 offers it stops asking: an older main device.
- **What it protects**: anyone who records the Wi-Fi cannot listen to the audio, and cannot inject sound into an encrypted channel. The control messages (names, settings, keys) stay readable as before. Like any key agreement without a shared secret, it does not prove which device answered: someone who can redirect traffic on the network (an active attacker) could still sit in the middle.
- **Showing it**: the main device marks an Android channel whose audio arrives plain ("Not encrypted"; PC `encrypted: false` in `host_status().peers`, Android `PeerStats.encrypted`); the sender shows "Encrypted" while it seals, or says that the main device is older.
- **Cost**: 16 bytes per packet (≈ 3.2 kB/s at 200 packets/s), and a few microseconds of CPU per packet on a phone (`tests/packet_crypto_test.cpp` measures it). No added delay or buffering: each packet is sealed and opened on its own.
- **Code**: `app/src/main/cpp/PacketCrypto.h` (Monocypher 4.0.2, vendored in `third_party/monocypher`), used by the Android engine and, through `desktop/native/secure.cpp`, by the PC (`desktop/src-tauri/src/secure.rs`). Test vectors come from libsodium.
- **Compatibility**: older main devices parse the session id, see neither PING nor BYE and do nothing, so a 0.9.1 sender stays plain with them (after its 1 s wait). Older senders never offer and stay plain; their channels are marked. A main device answers KEY only to a session's own control address and port.

## Audio packet (`KLA1`)

All numeric fields are big-endian (network byte order), **including the PCM16 samples**, to avoid struct packing and endianness issues between ABIs.

| Offset | Bytes | Field |
|---:|---:|---|
| 0 | 4 | ASCII `KLA1` (magic/version) |
| 4 | 4 | Session id, unsigned, non-zero |
| 8 | 4 | Packet sequence, unsigned, wraps modulo 2^32 |
| 12 | 4 | Sample-frame timestamp, unsigned, +240 per packet, wraps modulo 2^32 |
| 16 | 4 | Sample rate = 48000 |
| 20 | 2 | Frames = 240 (5 ms) |
| 22 | 1 | Channels = 1 (mono) or 2 (stereo, only for sessions that negotiated `STEREO`) |
| 23 | 1 | Format = 1 (PCM16 signed, big-endian), 2 (Opus, 0.8.3, only after `KL1 CODEC … OPUS`) or 3 (Opus with the previous packet, 0.8.7, only after `KL1 CODEC … OPUS … RED`) |
| 24 | 480 or 960 | PCM: 240 mono samples, or 240 stereo frames interleaved L, R, L, R… |
| 24 | 1–1000 | Opus: one Opus packet (CELT, restricted low-delay) of `Frames` = 240 (5 ms) or 480 (10 ms) samples |
| 24 | 3–2002 | Opus with the previous packet: own length (2 bytes), the packet's own Opus data (1–1000), then the Opus data of the packet `Frames` earlier (0–1000; empty for the first packet after a codec change) |

- **Opus packets** (format 2) use the same header; the sequence and timestamp are those of their first 5 ms block, and a 10 ms packet stands for two consecutive sequence numbers. The main device decodes them into 5 ms blocks for the playout buffer (`OpusTransport.h`: PC `kl_desktop_push`, Android `Engine.cpp`): a gap of up to 4 blocks before a packet is filled with Opus loss concealment, longer gaps are left to the playout buffer, and an older (reordered or repeated) packet is dropped. The packet length is not fixed; the channel count must match the session. Format 3 (0.8.7): when the packet right before is missing, its attached copy is decoded first (the decoder sees the same packets in the same order, so the audio is exactly as without the loss); a longer gap conceals only the rest. Music channels of senders that resend Opus may hold packets after a gap for a while ("Resend").

- **Encrypted packets** (`KLE1`, 0.9.1, only after `KL1 KEY`): the same header with the magic `KLE1` (authenticated, readable), the payload encrypted with XChaCha20-Poly1305 (same length), then a 16-byte tag: 520 / 1000 bytes for PCM, 24 + Opus + 16 for Opus. The main device opens it into the `KLA1` packet above (magic `KLA1`, 16 bytes shorter) before every other check; see "KEY: encrypted audio".
- Mono packets are exactly 504 bytes (every microphone, web microphones, and music without stereo). Stereo packets are 24 + 960 = 984 bytes.
- The length must match byte 22 and the session's negotiated layout: hosts drop 984-byte packets from mono sessions and 504-byte packets from stereo sessions (PC: `Sessions::audio_slot` and `kl_desktop_push`; Android: the network worker in `Engine.cpp`). The web microphone's WebRTC channel accepts 504 bytes only.
- Packets with an unknown format, rate, channel count, frame count, size, session or source IP are dropped.
- Payload rate: 100,800 bytes/s per mono channel (~806 kbit/s); 196,800 bytes/s per stereo music channel (~1.57 Mbit/s, ~1.8 Mbit/s on Wi-Fi with headers), about twice a microphone. UDP/IP/Wi-Fi overhead is extra. No codec, to avoid codec buffering. Both sizes fit a 1500-byte MTU.
- The sequence number handles duplicates, reordering and late packets, with bounded concealment of losses. The timestamp is reserved for clock recovery and is not used for cross-device sync yet.
- Audio is fire-and-forget: no ACK, no retransmission.
