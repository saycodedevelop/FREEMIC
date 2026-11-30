# KaraokeLink protocol v1

ใช้ IPv4 UDP บน LAN เดียวกัน Port คงที่สำหรับ Host; ใช้ Android NSD (DNS-SD/mDNS) และ UDP broadcast โดยไม่ใช้ Internet signaling

| Channel | Port | Payload |
|---|---:|---|
| Discovery | 40101 | UTF-8 `KL1 DISCOVER`, Host ตอบ unicast `KL1 HOST <model>` |
| Control | 40100 บน Host | UTF-8, ขนาดรับไม่เกิน 512 bytes; Mic bind ephemeral port |
| Audio | 40102 บน Host | Binary 504 bytes (mono) หรือ 984 bytes (stereo เฉพาะช่องเพลงที่ตกลง STEREO แล้ว) |

Host ประกาศบริการ `_karaokelink._udp.` ที่ control port 40100 ส่วน Mic ค้นหาบริการและ resolve IPv4 จากนั้นส่ง `KL1 DISCOVER` แบบ unicast ไปยัง discovery port 40101 ควบคู่กับ broadcast ทุก 1.5 วินาที รายการ Host จะอัปเดตเมื่อได้รับ `KL1 HOST` จริงเท่านั้น จึงไม่แสดงเครื่องจาก NSD cache ที่ติดต่อไม่ได้ Mic ใช้ discovery source port แบบ ephemeral แยกกัน และ Host ตอบกลับไปยัง source port นั้น รุ่นเดิมที่มีเฉพาะ broadcast ยังใช้งานร่วมกันได้

## PC discovery และ unicast สำรอง

PC และ Android Host รุ่นใหม่ตอบ `KL1 DISCOVER` ได้ทั้ง discovery port 40101 และ control port 40100 โดยตอบ `KL1 HOST <model>` กลับ source port ของ Mic เดิม ไม่สร้าง session จากคำขอค้นหา

Mic ยังค้นหาด้วย NSD/mDNS และ broadcast ทุก 1.5 วินาที และเริ่ม unicast สำรองหลังรอ 2 วินาที ส่งเฉพาะ IPv4 ที่ต่อโดยตรงใน Wi-Fi ไม่เกินวง /24 ต่อ interface (วงที่เล็กกว่านั้นใช้ prefix จริง) เว้น IP ตัวเอง, network และ broadcast ห่างกัน 15 ms ต่อ IP และเว้นระหว่างรอบเพิ่มเมื่อพบ Host แล้ว เครื่องที่ตอบจริงถูก unicast ซ้ำทุก 1.5 วินาทีเพื่อคงรายการและลบทิ้งเมื่อไม่ตอบเกิน 5 วินาที Host รุ่นเก่ายังรับที่ 40101 ได้ตามเดิม

## Control

```text
Mic → Host     KL1 CONNECT <nonce>             # ช่องไมค์ (รูปแบบเดิมตั้งแต่ 0.4)
Sender → Host  KL1 CONNECT <nonce> MUSIC       # ช่องเพลง/เครื่องดนตรี mono (0.5+)
Sender → Host  KL1 CONNECT <nonce> MUSIC STEREO  # ช่องเพลงขอ stereo (หลัง 0.5.0)
Host → Mic     KL1 ACCEPT <same-nonce> <session-id>
Host → Sender  KL1 ACCEPT <same-nonce> <session-id> STEREO  # ตอบเฉพาะ CONNECT ที่ขอ STEREO
Host → Mic     KL1 FULL <same-nonce>       # หากครบ 8 ช่อง (MAX_MICROPHONES) ไม่ว่าชนิดใด
Mic → Host     KL1 PING <session-id> <monotonic-ms>
Host → Mic     KL1 PONG <session-id> <same-monotonic-ms>
Mic → Host     KL1 BYE <session-id>        # best effort; timeout เป็น fallback
Sender → Host  KL1 HELLO <session-id> <deviceId> <base64url(name)>  # 0.6+ หลัง ACCEPT, ไม่มีคำตอบ
```

CONNECT retry ทุกประมาณ 500 ms สูงสุด 4 s ใช้ nonce เดิม Host ตอบ session เดิมสำหรับ source IP/port/nonce/ชนิดช่อง เดิม จึงทน ACCEPT สูญหายได้

ชนิดช่อง (channel kind): CONNECT 3 ส่วนคือไมค์ ส่วน CONNECT 4 ส่วนที่ลงท้าย `MUSIC` (หรือ 5 ส่วน `MUSIC STEREO` ดูด้านล่าง) คือช่องเพลง/เครื่องดนตรี Host 0.5 เก็บชนิดไว้ต่อ session (แสดงในมิกเซอร์) คำที่ 4 อื่น ๆ ถูกเพิกเฉย ไมค์ยังส่งข้อความ 3 ส่วนเดิมเสมอ จึงต่อกับ Host 0.4.x ได้ ส่วน Host 0.4.x เพิกเฉย CONNECT 4 ส่วน ผู้ส่งเพลงจึงหมดเวลาและแจ้งให้อัปเดตเครื่องหลัก ช่องทั้งสองชนิดใช้ pool 8 ช่องร่วมกัน (รวมไมค์จากเบราว์เซอร์บน PC ซึ่งเป็นชนิดไมค์เสมอ) และใช้ ACCEPT/FULL/PING/PONG/BYE และแพ็กเก็ตเสียง KLA1 แบบเดียวกัน เสียงเป็น 48 kHz mono ยกเว้นช่องเพลงที่ตกลง stereo แต่ละช่องมี gain (0–2) และ mute ของตัวเองบนเครื่องหลัก ซึ่งรีเซ็ตเป็นค่าเริ่มต้น (1, ไม่ mute) เมื่อ slot ถูก session ใหม่ใช้ ดู docs/MIXER.md PING/PONG ทุก 500 ms, timeout 4 s ใช้ monotonic time ไม่ใช้ wall clock, ไม่วัด one-way latency ด้วยนาฬิกาสองเครื่องที่ไม่ได้ sync

### HELLO: ชื่อและตัวตนของผู้ส่ง (0.6+)

หลังได้ ACCEPT ผู้ส่ง Android ส่ง `KL1 HELLO <session-id> <deviceId> <name>` ไปที่ control port ทันที และส่งซ้ำอีก 2 ครั้งพร้อม PING สองรอบถัดไป (UDP อาจหาย และ HELLO ไม่มีคำตอบ) และส่งอีกครั้งเมื่อผู้ใช้เปลี่ยนชื่อระหว่างเชื่อมต่อ

- `<deviceId>`: id สุ่มที่คงที่ต่อการติดตั้งแอป (Android สุ่ม 128 bit เป็น hex 32 ตัว เก็บใน SharedPreferences) ยาว 8–64 ตัวอักษร `A-Z a-z 0-9 - _` ไม่ใช่ id ของฮาร์ดแวร์ Host ไม่เก็บและไม่แสดง id นี้ตรง ๆ ใช้เฉพาะ device key = hex 12 ตัวแรกของ SHA-256(deviceId)
- `<name>`: ชื่อที่แสดง เป็น UTF-8 แล้ว encode แบบ base64url (ไม่ต้องมี padding แต่รับแบบมี padding ได้) ยาวไม่เกิน 172 ตัวอักษร (128 bytes) ชื่อว่างส่งเป็น `IA` (ช่องว่างหนึ่งตัว) ค่าเริ่มต้นคือชื่ออุปกรณ์ที่ผู้ใช้เห็น (`Settings.Global.DEVICE_NAME` หรือ `Build.MODEL`)
- Host ตรวจ: ต้องมี 5 ส่วนพอดี, session id ตรงกับ peer และ IP/port ต้นทางตรงกับ session นั้น (ใครก็ตั้งชื่อ session ของคนอื่นไม่ได้), deviceId ถูกรูปแบบ, base64url ถูกต้องและเป็น UTF-8 ที่ถูกต้อง มิฉะนั้นเพิกเฉยทั้งข้อความ ชื่อถูกทำความสะอาดแบบเดียวกันทุกแพลตฟอร์ม: ลบ control characters และ bidi/zero-width formatting, ยุบช่องว่างที่ติดกัน, trim, ตัดเหลือไม่เกิน 32 ตัวอักษร (code points); ถ้าไม่เหลืออะไรถือว่าไม่มีชื่อ
- HELLO ครั้งแรกของ session กำหนด device ของ session นั้น (และ Host ใส่ค่าที่จำไว้ของ device นั้นกลับ ดู docs/MIXER.md) HELLO ซ้ำที่ deviceId เดิมอัปเดตเฉพาะชื่อที่ผู้ส่งตั้ง deviceId อื่นในภายหลังถูกเพิกเฉย
- ความเข้ากันได้: Host 0.5.x (Android `HostSessions` และ PC `protocol.rs`) แปลงส่วนที่ 3 เป็น session id, พบ peer แต่ไม่ใช่ PING/BYE จึงไม่ทำอะไรและไม่ตอบ (มี unit test จำลอง parser เดิมทั้งสองฝั่ง) ผู้ส่ง 0.5.x ไม่ส่ง HELLO: ช่องนั้นไม่มีชื่อและไม่มีการจำค่า ข้อความยาวสุดประมาณ 260 bytes ไม่เกินขีดจำกัด control 512 bytes

เว็บไมค์ (PC เท่านั้น) ส่งข้อมูลเดียวกันบน WebRTC data channel `pcm` เป็นข้อความ JSON หนึ่งครั้งหลังได้ `{"session":…}` (และอีกครั้งเมื่อผู้ใช้เปลี่ยนชื่อ):

```json
{"type":"hello","deviceId":"<32 hex จาก localStorage karaokelink.deviceId>","name":"Web mic 3EB1"}
```

ชื่อเริ่มต้นคือ "Web mic " ตามด้วย 4 ตัวแรกของ id (ตัวพิมพ์ใหญ่) ผู้ใช้เปลี่ยนได้ (เก็บใน `localStorage` `karaokelink.micName`) Host ตรวจ deviceId และทำความสะอาดชื่อด้วยกติกาเดียวกัน ข้อความทั้งหมดยังต้องไม่เกิน 504 bytes เหมือนข้อความอื่นบน data channel Host รุ่นเก่าเพิกเฉย `type` ที่ไม่รู้จัก

### Stereo สำหรับช่องเพลง (หลัง 0.5.0)


ผู้ส่งเพลงรุ่นใหม่ส่ง `KL1 CONNECT <nonce> MUSIC STEREO` ก่อน (retry ทุก 500 ms ด้วย nonce เดิม) Host รุ่นใหม่ตอบ `KL1 ACCEPT <nonce> <id> STEREO` แล้ว session นั้นต้องส่งแพ็กเก็ต stereo 984 bytes เท่านั้น ถ้าไม่ได้ ACCEPT ภายใน 1.5 s (3 ครั้ง) ผู้ส่งเปลี่ยนเป็น nonce ใหม่และ `KL1 CONNECT <nonce> MUSIC` แบบ 0.5.0 แล้วส่ง mono 504 bytes (นับ timeout 4 s ใหม่) ถ้า ACCEPT ของคำขออีกแบบมาถึงทีหลัง ผู้ส่งส่ง `KL1 BYE <id>` คืน slot นั้น ACCEPT 4 ส่วนเป็น mono เสมอ แม้ตอบคำขอ STEREO

กติกาความเข้ากันได้ (ตรวจจาก parser ของ 0.5.0):

- Host 0.5.0 (Android `HostSessions` และ PC `protocol.rs`) รับ CONNECT 3 ส่วน หรือ 4 ส่วนที่ลงท้าย `MUSIC` เท่านั้น CONNECT 5 ส่วนถูกเพิกเฉยเงียบ ๆ (PC ลอง parse ส่วนที่ 3 เป็น session id แล้วไม่ตรงกับ PING/BYE จึงไม่ตอบ) ผู้ส่งจึง fallback เป็น mono
- ผู้ส่ง 0.5.0 รับเฉพาะ `KL1 ACCEPT <nonce> <id>` 4 ส่วน และไม่เคยส่ง CONNECT 5 ส่วน Host รุ่นใหม่จึงตอบ STEREO **เฉพาะ** CONNECT `MUSIC STEREO` เท่านั้น
- Host รุ่นใหม่ถือว่า CONNECT 4 ส่วน `MUSIC` เป็น mono และ 3 ส่วนเป็นไมค์ mono คำที่ 5 อื่น ๆ (`MUSIC SURROUND`, ตัวพิมพ์เล็ก, คำเกิน) และ `STEREO` ที่ไม่มี `MUSIC` ถูกเพิกเฉย ไมค์ไม่มี stereo
- retry ตรงกันเมื่อ IP/port/nonce/ชนิด/stereo ตรงกันทั้งหมด

| Host / ผู้ส่ง | ไมค์ (ทุกรุ่น) | เพลง 0.5.0 | เพลงรุ่นใหม่ |
|---|---|---|---|
| 0.4.x | mono | ไม่เชื่อมต่อ (แจ้งให้อัปเดต) | ไม่เชื่อมต่อหลัง ~5.5 s (แจ้งให้อัปเดต) |
| 0.5.0 | mono | mono | mono หลัง fallback ~1.5 s |
| รุ่นใหม่ | mono | mono | stereo ทันที |

ACCEPT ต้องมาจาก IPv4/port ของ Host ที่เลือกและ nonce ตรงกัน Audio ต้องมี session ตรงกับ Host peer table และ source IP ตรงกัน การกลับ Home หรือหยุด Host ทำให้ session เดิมสิ้นสุด ต้อง reconnect; Android Host ยังเริ่ม session ใหม่เมื่อเปลี่ยนขาออก ส่วน PC เปลี่ยนลำโพงโดยเก็บ peer table และ socket เดิม

## Audio header

ตัวเลขทุก field เป็น network byte order (big-endian) **รวม PCM16** เพื่อเลี่ยง struct packing/endianness ระหว่าง ABI

| Offset | Bytes | Field |
|---:|---:|---|
| 0 | 4 | ASCII `KLA1` (protocol magic/version) |
| 4 | 4 | session ID unsigned, nonzero (starter ใช้ช่วง positive Int) |
| 8 | 4 | packet sequence unsigned, wrap modulo 2^32 |
| 12 | 4 | sample-frame timestamp unsigned, +240 ต่อ packet, wrap modulo 2^32 |
| 16 | 4 | sample rate = 48000 |
| 20 | 2 | frames = 240 |
| 22 | 1 | channels = 1 (mono) หรือ 2 (stereo เฉพาะ session ที่ตกลง STEREO) |
| 23 | 1 | format = 1 (PCM16 signed BE) |
| 24 | 480 หรือ 960 | 240 mono PCM16 samples หรือ 240 frames stereo แบบ interleaved L, R, L, R... |

แพ็กเก็ต mono ยาว 504 bytes พอดี (ไมค์ทุกตัว, เว็บไมค์ และเพลงที่ไม่ได้ตกลง stereo) แพ็กเก็ต stereo ยาว 24 + 960 = 984 bytes ความยาวต้องตรงกับ byte 22 และตรงกับที่ session ตกลงไว้: Host ทิ้ง 984 bytes จาก session mono และทิ้ง 504 bytes จาก session stereo (PC ตรวจใน `Sessions::audio_slot` และ `kl_desktop_push` ส่วน Android ตรวจใน network worker ของ `Engine.cpp`) ช่องทาง WebRTC ของเว็บไมค์รับ 504 bytes เท่านั้น

ปริมาณ payload 100,800 bytes/s ต่อไมค์ (ประมาณ 806.4 kbit/s) ส่วนช่องเพลง stereo 196,800 bytes/s (ประมาณ 1.57 Mbit/s หรือราว 1.8 Mbit/s บน Wi-Fi รวม header) คือราว 2 เท่าของไมค์ ไม่รวม UDP/IP/Wi-Fi overhead ไม่ใช้ codec เริ่มต้นเพื่อลด codec buffering แพ็กเก็ตทั้งสองแบบเล็กกว่า MTU ทั่วไป (1500 bytes)

Sequence ใช้ป้องกัน duplicate/late packets และเติม silence แบบมีขอบเขต Timestamp เตรียมไว้สำหรับ clock recovery แต่รุ่นนี้ยังไม่ใช้ synchronize ข้ามเครื่อง Unknown format, rate, channel, frame count, size, session หรือ IP ถูกทิ้ง ส่งเสียงแบบ fire-and-forget; ไม่มี ACK/retry สำหรับ audio