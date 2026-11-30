# สถาปัตยกรรม

```text
:app (หนึ่ง applicationId / หนึ่ง APK)
  presentation/MainActivity          Single Activity + framework Views + WebView
             ↓
  domain/SessionRepository           SessionState, Mode, MicEffects (ไม่อ้าง Android)
             ↑ implementation
  data/AndroidSessionRepository      session lifecycle, permission-independent orchestration
             ↓                     ↓
  core/network/LanTransport          core/audio/NativeAudio (JNI)
  discovery + control UDP            cpp/Engine.cpp + AudioCore.h
                                    Oboe / DSP / native audio UDP
```

แยกตาม layer ในโมดูลเดียวเพื่อให้เริ่ม build ได้ง่าย เมื่อขนาดโตสามารถย้าย domain, transport, audio เป็น Gradle library modules ได้โดยคง interface เดิม

## Data path

```text
Mic input / USB → Oboe 48k float callback → gain + gate + EQ + echo + reverb
       → PCM frame accumulator → SPSC queue → network worker → UDP
Host UDP worker → validate IP/session/header → per-peer SPSC queue
       → Oboe callback: up to 8 channels (MAX_MICROPHONES, mic or music)
         × [vocal removal (stereo) → bass/treble → gain/mute] (+ post-fader reverb send)
       → stereo bus (mono centered, stereo music L/R) + shared reverb return
       → master gain → extra delay → (+ latency test chirp while measuring) → clip
       → output (stereo stream; mono route = (L+R)/2)
Music sender: AudioPlaybackCapture stereo PCM16 → pushExternal → L/R blocks (STEREO accepted)
       or mono downmix (older host) → SPSC queue → network worker → UDP 984/504 bytes
WebView media → Android media stack → Android system mixer → selected system media route
```

มิกเซอร์ต่อช่อง (0.5): ทั้ง Android `Engine.cpp` และ PC `desktop/native/mixer.cpp` ใช้ `kl::ChannelControl` (AudioCore.h) ต่อ slot: gain/mute เป็น atomics ที่ UI เขียน ส่วน callback ไล่ค่าที่ใช้จริงเข้าหาเป้าหมายแบบ linear ramp (5 ms ต่อ gain 1.0) จึงไม่มีเสียงคลิก เมื่อ slot ได้ session ใหม่ ค่าจะรีเซ็ตเป็น gain 1/ไม่ mute ก่อน publish session id และ callback ใช้ค่าใหม่ทันทีโดยไม่ ramp ระดับเสียง (pre-fader peak) และ buffer ms ต่อช่องอ่านได้จาก `NativeAudio.peerStats()` (Android) และ `host_status().peers[]` (PC) master gain/master mute/low-latency ทำงานเหมือนเดิม

Channel DSP และ latency (0.6): `app/src/main/cpp/MixerDsp.h` ใช้ร่วมกันทั้ง Android `Engine.cpp` และ PC `desktop/native/mixer.cpp` (แบบเดียวกับ AudioCore.h/PlayoutBuffer.h) มี `kl::ChannelStrip` ต่อ slot (vocal removal เฉพาะ stereo, bass/treble shelf, reverb send; ค่าเป็น atomics ที่ UI เขียน callback ไล่ค่าแบบ smooth และ reset พร้อม gain/mute เมื่อ slot ได้ session ใหม่), `kl::Reverb` (Freeverb ตัวเดียวบน master bus, delay lines จองไว้ล่วงหน้า) และ `kl::LatencyProbe` (state machine ของ atomics ที่ callback เดิน; ส่ง chirp เข้า output และเก็บ playout ของช่องที่วัดลง buffer ที่จองไว้ ส่วน FFT วิเคราะห์บน thread อื่น: PC คือ host worker, Android คือ analyzer thread ที่มีเฉพาะระหว่างวัด) ชื่อช่องและการจำค่าต่ออุปกรณ์ (HELLO) อยู่ที่ `core/network/Hello.kt` + `SenderIdentity.kt` (ผู้ส่ง), `data/HostChannels.kt` + `data/DeviceMemory.kt` (Android main) และ `desktop/src-tauri/src/devices.rs` (PC) รายละเอียด: docs/MIXER.md

Stereo (หลัง 0.5.0): `kl::Block` เก็บ PCM16 ตาม wire (สูงสุด 480 ค่า interleaved) แทน float 240 ค่า หน่วยความจำต่อ slot จึงเท่าเดิม `PlayoutBuffer` เป็น mono หรือ stereo ต่อ session (กำหนดตอน `reset(id, channels)` และปฏิเสธแพ็กเก็ตอีกแบบ) concealment/drift correction ทำทั้งสองข้างด้วย clock เดียวกัน การตกลง STEREO อยู่ใน `core/network/SenderHandshake` (ผู้ส่ง) และ `HostSessions`/`protocol.rs` (Host) ดู docs/PROTOCOL.md เครื่องส่งเพลงมี `service/SpeakerSilencer` ที่ตั้งเสียงสื่อเป็น 0 ระหว่างส่งหลังตรวจว่าเสียงที่จับได้ยังไม่เงียบ ดู docs/MIXER.md

Callbacks ไม่มี socket calls, JVM calls, locks, dynamic allocations หรือ disk IO ใช้ preallocated queue และ atomics ส่วน open/close/เปลี่ยนบทบาทถูก serialize บน Main และมีการ join network worker เมื่อจบ session การเปิดอุปกรณ์อาจทำให้ Main รอช่วงสั้น ควรย้าย lifecycle ไป dedicated serialized dispatcher ก่อน production

Oboe ขอ LowLatency และ Exclusive ก่อน มี Shared fallback; 48 kHz conversion เปิดไว้เมื่อ hardware rate ต่างกัน การได้ fast path หรือ exclusive ขึ้นกับอุปกรณ์จริง แพ็กเก็ต 5 ms ไม่ได้หมายความว่า callback หรือ physical latency เท่ากับ 5 ms

รุ่น v0.2 ใช้ SPSC queue และ reorder window ขนาด 64 แพ็กเก็ต บัฟเฟอร์เริ่มประมาณ 30 ms และปรับตามข้อมูลขาด/ขนาด callback มีการผ่อนเสียงเมื่อแพ็กเก็ตหาย และ fractional resampling ชดเชย clock drift โดยไม่ retransmit เสียง ดูรายละเอียดท้ายเอกสาร

DSP ฝั่งไมค์ (เครื่องส่ง) เป็น reference implementation ไม่ใช่ studio plugin: reverb เป็นสาม comb filters, EQ ใช้ crossover สองจุด 200 Hz/3 kHz
 และลดการกระชากของ gain ด้วย smoothing echo delay และ delay compensation เปลี่ยนได้ทันทีจึงอาจมีเสียงคลิกระหว่างเลื่อน ปลายทางมี hard clip ป้องกันค่าเกินช่วง ควรเพิ่ม limiter และ crossfade delay ก่อน production

## การนำเพลงมามิกซ์อย่างถูกต้อง

### รุ่นเริ่มต้น: system mixer

WebView และ Oboe เล่นเป็น media streams พร้อมกัน Android จัดการรวมเสียงที่ขาออก ไม่สามารถบันทึกผลรวม / ทำ master DSP กับเพลงใน C++ ด้วยเส้นทางนี้ ความแม่นของ route และการ sync มีข้อจำกัด UI จึงแยก mic gain ออกจาก HTML5 volume ที่เป็น best effort

### ทางหลักสำหรับ native PCM mixer

ใช้สื่อที่มีสิทธิ์เข้าถึง (ไฟล์/URL/สตรีมที่ player รองรับ) กับ Media3 หรือ MediaExtractor + MediaCodec แล้วส่ง decoded PCM ผ่าน bounded queue เข้า C++:

1. แปลง sample rate เป็น 48 kHz พร้อมคง music stereo และ timestamp
2. เพิ่ม music bus stereo ใน Engine และทำ per-mic pan/gain, music gain, limiter บน clock ของ output stream
3. ใช้ video timeline เดียวกับ audio; ปรับ music/video delay ตามค่าที่วัด ไม่ลด latency ด้วยค่าติดลบ
4. ถ้าใช้ Media3 ต้องทำ audio sink ที่ควบคุมเองและหยุด default sink เพื่อไม่เล่นเพลงซ้ำ

ไม่ควรดึง stream ที่ถูกจำกัดสิทธิ์จากหน้าเว็บ หรืออ้างว่า evaluateJavascript ส่ง PCM ของ arbitrary WebView ได้

### ทางเลือก: AudioPlaybackCapture (Android 10+)

ใช้ MediaProjection ขอ consent ของผู้ใช้ แล้วสร้าง AudioRecord ด้วย AudioPlaybackCaptureConfiguration กรอง UID/usage ของแหล่งเสียงที่อนุญาต จากนั้นส่ง PCM เข้า music bus **ซึ่งยังไม่ได้ implement ใน starter นี้**

ข้อจำกัด: policy ของแหล่งเสียงต้องอนุญาต capture, usage ต้องอยู่ในกลุ่มที่รองรับ, UID อยู่ใน user profile เดียวกัน และ WebView renderer/DRM/นโยบายเว็บไซต์อาจไม่อนุญาต ต้องทดสอบจริงและจัดการ token revoke รุ่นใหม่ต้องมี foreground service type mediaProjection และทำตามลำดับ consent/startForeground ของ OS นั้น

Capture ไม่ได้ mute เสียงต้นฉบับอัตโนมัติ จึงอาจเล่นซ้ำหรือเกิด feedback ถ้าจับ output ของแอปตัวเองด้วย การตั้ง HTMLMediaElement.volume=0 อาจทำให้จับได้แต่ silence ห้ามใช้วิธี mute แบบเดาสุ่ม ต้องออกแบบ topology ให้จับเฉพาะ source และมีการเล่นออกเพียงครั้งเดียว Native decoded media จึงเป็นทางที่ควบคุมได้ดีกว่า

## Permissions และ lifecycle

- RECORD_AUDIO: runtime เฉพาะ Mic, ไม่เปิด output stream บนเครื่องไมค์เพื่อเลี่ยงการ monitor ซ้ำ
- INTERNET, ACCESS_NETWORK_STATE, ACCESS_WIFI_STATE, CHANGE_WIFI_MULTICAST_STATE: LAN และ discovery
- BLUETOOTH_CONNECT: runtime บน API 31+ เมื่อผู้ใช้เลือก Bluetooth ไม่ใช้ communication mode/SCO เป็นค่าเริ่มต้น
- MulticastLock ใช้ระหว่าง discovery แล้ว release ทุกครั้งที่ออกจาก session; Host ประกาศ Android NSD `_karaokelink._udp.` ส่วน Mic resolve IPv4 และส่ง UDP discovery แบบ unicast ควบคู่กับ broadcast โดยใช้ source port แยกต่อเครื่อง
- โหมด Mic ใช้ microphone foreground service หลังได้รับสิทธิ์และผู้ใช้เชื่อมต่อ เครื่อง Host ใช้ mediaPlayback foreground service เพื่อคงเสียงไมค์และเครือข่าย ส่วนเพลง WebView ยังขึ้นกับนโยบายเว็บ; ไม่มี MediaProjection capture
- targetSdk 35 ใช้ permission behavior ปัจจุบันของ target นี้ หากยกระดับ targetSdk เป็น 37+ ต้องเพิ่ม ACCESS_LOCAL_NETWORK runtime flow ตามเอกสาร Android; บนเครื่องที่เปิด local-network restrictions แบบทดสอบต้องตรวจเงื่อนไขเพิ่มเติม
- route เปลี่ยน/ถอด USB: Oboe error ถูกแสดงบน UI แล้วให้เริ่ม session ใหม่ ไม่ reopen stream บน audio error callback

## งานต่อก่อน production

การปรับจูน jitter/drift จากการวัดจริง, native music bus, measured route reporting, per-channel pan, smoother limiter/delay, audio focus integration ที่ทดสอบร่วมกับเว็บ, ทดสอบ foreground microphone บนหลายผู้ผลิต, network selection/binding สำหรับ Wi-Fi ที่ไม่มี Internet พร้อม VPN/หลาย interface และการทดสอบ target SDK ใหม่

Control และ PCM เป็น plaintext LAN prototype: nonce/session ใช้แยก session และตรวจ source ไม่ใช่ authentication/encryption ใช้เฉพาะเครือข่ายที่เชื่อถือได้ เพิ่ม pairing code/key exchange และ authenticated packets ก่อนรองรับเครือข่ายสาธารณะ Broadcast อาจถูก AP isolation, VPN, firewall หรือ Hotspot block; manual IP ช่วยเฉพาะกรณี unicast ติดต่อกันได้

## แหล่งอ้างอิง

- Android Oboe low latency: https://developer.android.com/games/sdk/oboe/low-latency-audio
- Oboe source/release 1.9.3: https://github.com/google/oboe/releases/tag/1.9.3
- Playback capture และ capture policy: https://developer.android.com/media/platform/av-capture
- NSD (ทางเลือกสำหรับ discovery): https://developer.android.com/develop/connectivity/wifi/use-nsd
- Local network permission: https://developer.android.com/privacy-and-security/local-network-permission
- AGP 8.9 compatibility / Gradle 8.11.1 / JDK17: https://developer.android.com/build/releases/agp-8-9-0-release-notes
## Player lifecycle and focus

The embedded WebView is the music audio-focus owner. The native host does not register
a competing focus request that closes the session when the web player starts audio.
Only an explicit, confirmed Home action changes the selected role to Home.
On Activity stop, an active player service retains native output, sockets, peers, and discovery locks. The Activity does not inject an HTML5 pause or call WebView.onPause for that live session.
An active microphone foreground service retains capture and transport across Activity stop/start/destruction.
Returning to a service-owned Host resumes the existing Activity WebView without reselecting the role or disconnecting microphone peers. Activity destruction still destroys its WebView; website playback is not guaranteed across destruction.
WebView renderer failures offer reload within the same Host screen. Fullscreen video
uses an overlay, preserving the underlying player and session.
## v0.2 microphone service and playout

`SessionRuntime` owns the single process-wide native repository. An explicit, permission-granted
Mic connection starts `MicrophoneService` while the Activity is visible. The service promotes itself
to microphone-type foreground before beginning capture. The Activity retains the session across stop,
start, and destruction while the microphone service owns it. A persistent notification exposes Stop.
The service holds a refreshed, timed partial CPU wake lock and best-effort high-performance Wi-Fi lock,
releasing them on stop, connection failure, device failure, or service destruction. It is not sticky
and never restarts microphone capture automatically after a process kill. Host native audio now uses a foreground player service. Website background media remains subject to browser/site behavior.

The audio callback now owns `PlayoutBuffer`: a bounded 64-slot sequence window fed from a bounded SPSC
queue. It reorders datagrams, rejects duplicates/foreign sessions, fades short losses, adapts a normal
30-60 ms reserve (larger for large device callbacks), and uses bounded fractional resampling with a
filtered PI fill controller to compensate clock drift. Long gaps re-prime; large backlogs are bounded
and faded. No locks, heap allocation, JVM calls, or socket calls run in the audio callback.
Current output buffering defaults to two hardware bursts in low latency mode; stable mode uses four, and input remains two. The initial playout reserve is 15 ms in low latency mode and 30 ms in stable mode, increasing for jitter and large callbacks. After a clean run it shrinks by 5 ms every 2 s in low latency mode (backing off to 5 s when loss bursts recur within 30 s) and every 5 s in stable mode. The Windows host uses the same playout buffer with a dashboard low-latency switch (on by default). Bluetooth radio/driver latency
and quality still depend on actual devices. Noise gate defaults to off to preserve quiet syllables.
## Player hotspot and Wi-Fi routing

SessionRuntime owns a local-only hotspot reservation after an explicit user action. Android 13+ requests
NEARBY_WIFI_DEVICES; older devices request fine and coarse location, and may need Location enabled.
SSID/passphrase are displayed locally, never logged or added to discovery packets. The player service
retains this reservation across Activity destruction. Leaving Host or stopping the player closes only
the app-owned reservation; delayed callbacks cannot resurrect it.
The app also offers system hotspot settings for Internet sharing or band selection. A local-only hotspot
does not provide Internet, and concurrent Wi-Fi/mobile-data behavior depends on the device.

Microphone control/discovery sockets bind to an available non-VPN Wi-Fi Network without requiring
Internet capability. The same network handle is applied to the native microphone socket using
android_setsocknetwork. Host listening sockets remain unbound to an upstream network. WebView is not
process-bound, so it can use the system Internet route independently. Reconnect after Wi-Fi changes.

Low latency mode is stored in UI preferences and applied before opening audio. Switching it updates
output buffering on the serialized lifecycle thread and applies playout policy in the audio callback.
Native microphone output uses Oboe Usage::Game, low-latency/exclusive requests, and the existing shared
fallback. These requests and reserve sizes do not establish actual end-to-end latency; see LATENCY.md.

## Fullscreen, touch lock, and player service

PlayerService is a non-sticky mediaPlayback foreground service started from a visible Host session.
It holds refreshed timed CPU and high-performance Wi-Fi leases, exposes a Stop player notification,
and stops an owned session on service destruction or audio failure. Explicit role changes stop the
service and close the hotspot; restarting a Host audio route preserves the service and hotspot.
It does not make a competing audio-focus request against WebView.

The Activity keeps the same WebView while moving it into/out of a fullscreen overlay, hides system
bars, and supports the page's custom fullscreen video view. Back first exits fullscreen. A black touch
lock consumes accidental taps and Back, requiring a long press to unlock. Android 13+ uses
OnBackInvokedDispatcher, with the legacy handler retained for older Android versions.

Screen-off does not explicitly pause the website or close microphone connections. Third-party sites
may still pause media on visibility changes, and the Activity-owned WebView is destroyed if Android
destroys that Activity. Native microphone connections and the session-owned hotspot survive while the
foreground service is healthy. Process termination/force-stop is not recovered automatically.
