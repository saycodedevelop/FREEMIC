# Changelog

## [Unreleased]

### [en] English

- Sound from Android phones is now encrypted on the Wi-Fi: at connect the phone and the main device (Android or PC) agree a new key, and every audio packet is encrypted and checked with it (XChaCha20-Poly1305). It adds no delay you can hear (about 0.01 ms per packet) and no noticeable battery use.
- Phones and main devices with an older app still connect and sound as before, without encryption. The main device marks such a channel “Not encrypted”, and a phone shows “Encrypted”, or a warning when its main device needs the update.
- Fixed: the Android main device did not show the Opus label on channels from phones (0.8.7 and newer) that send compressed sound.

### [th] ไทย

- เสียงจากมือถือ Android เข้ารหัสแล้วระหว่างส่งผ่าน Wi-Fi: ตอนเชื่อมต่อ มือถือกับเครื่องหลัก (Android หรือ PC) สร้างกุญแจใหม่ร่วมกัน แล้วทุกแพ็กเก็ตเสียงถูกเข้ารหัสและตรวจด้วยกุญแจนั้น (XChaCha20-Poly1305) ไม่เพิ่มดีเลย์ที่หูได้ยิน (ราว 0.01 ms ต่อแพ็กเก็ต) และไม่กินแบตเพิ่มจนรู้สึกได้
- มือถือและเครื่องหลักที่ยังใช้แอปรุ่นเก่ายังเชื่อมต่อและมีเสียงเหมือนเดิม แต่ไม่เข้ารหัส เครื่องหลักจะขึ้นป้าย «ไม่เข้ารหัส» บนช่องนั้น ส่วนมือถือขึ้น «เข้ารหัสแล้ว» หรือคำเตือนเมื่อเครื่องหลักต้องอัปเดต
- แก้แล้ว: เครื่องหลัก Android ไม่ขึ้นป้าย Opus บนช่องจากมือถือ (0.8.7 ขึ้นไป) ที่ส่งเสียงแบบบีบอัด

### [zh-CN] 简体中文

- 来自 Android 手机的声音现在在 Wi-Fi 中加密传输：连接时手机与主设备（Android 或电脑）协商一把新密钥，每个音频包都用它加密并校验（XChaCha20-Poly1305）。不会增加听得出的延迟（每包约 0.01 ms），也不会明显增加耗电。
- 使用旧版应用的手机和主设备仍可照常连接和出声，只是不加密。主设备会在这类通道上标出“未加密”；手机上显示“已加密”，或在主设备需要更新时显示提醒。
- 修复：Android 主设备在来自发送压缩声音的手机（0.8.7 及更新版本）的通道上不显示 Opus 标签。

### [vi] Tiếng Việt

- Âm thanh từ điện thoại Android giờ được mã hóa khi đi qua Wi-Fi: khi kết nối, điện thoại và thiết bị chính (Android hoặc PC) thỏa thuận một khóa mới, và mọi gói âm thanh đều được mã hóa và kiểm tra bằng khóa đó (XChaCha20-Poly1305). Không thêm độ trễ nghe thấy được (khoảng 0,01 ms mỗi gói) và không tốn pin đáng kể.
- Điện thoại và thiết bị chính dùng ứng dụng cũ vẫn kết nối và có tiếng như trước, nhưng không mã hóa. Thiết bị chính đánh dấu kênh đó là “Không mã hóa”; điện thoại hiện “Đã mã hóa”, hoặc cảnh báo khi thiết bị chính cần cập nhật.
- Đã sửa: thiết bị chính Android không hiện nhãn Opus trên kênh từ điện thoại (0.8.7 trở lên) gửi âm thanh nén.

### [id] Bahasa Indonesia

- Suara dari ponsel Android kini dienkripsi di Wi-Fi: saat terhubung, ponsel dan perangkat utama (Android atau PC) menyepakati kunci baru, dan setiap paket audio dienkripsi serta diperiksa dengannya (XChaCha20-Poly1305). Tidak menambah jeda yang terdengar (sekitar 0,01 ms per paket) dan tidak menguras baterai secara terasa.
- Ponsel dan perangkat utama dengan aplikasi versi lama tetap terhubung dan bersuara seperti biasa, tanpa enkripsi. Perangkat utama menandai kanal itu “Tidak terenkripsi”, dan ponsel menampilkan “Terenkripsi”, atau peringatan bila perangkat utamanya perlu diperbarui.
- Diperbaiki: perangkat utama Android tidak menampilkan label Opus pada kanal dari ponsel (0.8.7 dan yang lebih baru) yang mengirim suara terkompresi.

## [0.9.0] - 2026-12-04 01:11:16 +07:00

### [en] English

- Arabic (العربية) is the 14th language of the Android app, the PC app and the web microphone, with the whole interface laid out right to left (sliders, meters and arrows included); numbers, times, dB, ms and IP addresses stay left to right. The privacy policy, terms of use and the project page (README) are in Arabic too; the version history and release notes stay in five languages (English in Arabic).
- Version 0.9 begins: see docs/ROADMAP.md for the plan (Arabic first, then encrypted audio from Android microphones and fixes from real-device tests).

### [th] ไทย

- ภาษาอาหรับ (العربية) เป็นภาษาที่ 14 ของแอป Android โปรแกรม PC และเว็บไมค์ หน้าจอทั้งหมดจัดจากขวาไปซ้าย (รวมสไลเดอร์ มาตรวัดเสียง และลูกศร) ส่วนตัวเลข เวลา dB ms และที่อยู่ IP ยังเขียนซ้ายไปขวา นโยบายความเป็นส่วนตัว ข้อกำหนดการใช้งาน และหน้าโปรเจกต์ (README) มีภาษาอาหรับด้วย ส่วนประวัติเวอร์ชันและ release notes ยังเป็น 5 ภาษาเดิม (ในภาษาอาหรับแสดงเป็นภาษาอังกฤษ)
- เริ่มรุ่น 0.9: ดูแผนใน docs/ROADMAP.md (ภาษาอาหรับก่อน แล้วตามด้วยเข้ารหัสเสียงจากไมค์ Android และแก้ตามผลทดสอบเครื่องจริง)

### [zh-CN] 简体中文

- 阿拉伯语（العربية）成为 Android 应用、电脑程序和网页麦克风的第 14 种语言，整个界面从右向左排列（包括滑块、电平表和箭头）；数字、时间、dB、ms 和 IP 地址仍从左向右显示。隐私政策、使用条款和项目主页（README）也提供阿拉伯语；版本历史和发布说明仍为五种语言（阿拉伯语界面显示英语）。
- 0.9 版开始：计划见 docs/ROADMAP.md（先做阿拉伯语，然后是 Android 麦克风音频加密和根据真机测试的修复）。

### [vi] Tiếng Việt

- Tiếng Ả Rập (العربية) là ngôn ngữ thứ 14 của ứng dụng Android, ứng dụng PC và micrô web, toàn bộ giao diện bố trí từ phải sang trái (kể cả thanh trượt, đồng hồ mức và mũi tên); số, giờ, dB, ms và địa chỉ IP vẫn viết từ trái sang phải. Chính sách quyền riêng tư, điều khoản sử dụng và trang dự án (README) cũng có tiếng Ả Rập; lịch sử phiên bản và ghi chú phát hành vẫn ở năm ngôn ngữ (hiển thị tiếng Anh khi dùng tiếng Ả Rập).
- Bắt đầu phiên bản 0.9: xem kế hoạch trong docs/ROADMAP.md (tiếng Ả Rập trước, sau đó là mã hóa âm thanh từ micrô Android và các bản sửa theo thử nghiệm trên thiết bị thật).

### [id] Bahasa Indonesia

- Bahasa Arab (العربية) menjadi bahasa ke-14 aplikasi Android, aplikasi PC, dan mikrofon web, dengan seluruh tampilan disusun dari kanan ke kiri (termasuk slider, meter, dan panah); angka, waktu, dB, ms, dan alamat IP tetap dari kiri ke kanan. Kebijakan privasi, ketentuan penggunaan, dan halaman proyek (README) juga tersedia dalam bahasa Arab; riwayat versi dan catatan rilis tetap dalam lima bahasa (bahasa Inggris saat memakai bahasa Arab).
- Versi 0.9 dimulai: lihat rencananya di docs/ROADMAP.md (bahasa Arab lebih dulu, lalu enkripsi audio dari mikrofon Android dan perbaikan dari uji perangkat nyata).

## [0.8.11] - 2026-12-03 02:25:59 +07:00

### [en] English

- Web microphone: the mute button keeps its short label in Russian and Portuguese (Brazil), so it fits on narrow phones (0.8.10 made it too long for the button).

### [th] ไทย

- เว็บไมค์: ปุ่มปิด/เปิดเสียงกลับมาใช้คำสั้นในภาษารัสเซียและโปรตุเกส (บราซิล) ให้พอดีปุ่มบนมือถือจอแคบ (0.8.10 ทำให้คำยาวเกินปุ่ม)

### [zh-CN] 简体中文

- 网页麦克风：静音按钮在俄语和葡萄牙语（巴西）中恢复简短文字，在窄屏手机上也能完整显示（0.8.10 的文字对按钮来说过长）。

### [vi] Tiếng Việt

- Micrô web: nút tắt tiếng giữ nhãn ngắn trong tiếng Nga và tiếng Bồ Đào Nha (Brazil) để vừa trên điện thoại màn hình hẹp (0.8.10 làm nhãn quá dài so với nút).

### [id] Bahasa Indonesia

- Mikrofon web: tombol bisu kembali memakai label pendek dalam bahasa Rusia dan Portugis (Brasil) agar muat di ponsel berlayar sempit (0.8.10 membuat labelnya terlalu panjang untuk tombol).

## [0.8.10] - 2026-12-03 01:46:22 +07:00

### [en] English

- The Android app, the PC app and the web microphone now use the same words for the same buttons and settings in every language (about 350 texts aligned across the 12 translations; for example Chinese now calls a mixer channel 通道 everywhere, German says WLAN everywhere, Portuguese says dispositivo). The READMEs follow the apps' wording.

### [th] ไทย

- แอป Android โปรแกรม PC และเว็บไมค์ใช้คำเดียวกันสำหรับปุ่มและการตั้งค่าเดียวกันแล้วในทุกภาษา (ปรับราว 350 ข้อความใน 12 ภาษาที่แปล) เช่น ภาษาไทยใช้ "ระดับเสียง" สำหรับความดังทุกแอป และ "เครื่องที่จำไว้" / "ลืมเครื่องนี้" ทั้ง Android และ PC; README ทุกภาษาใช้คำตามแอป

### [zh-CN] 简体中文

- Android 应用、电脑程序和网页麦克风现在在每种语言中对相同的按钮和设置使用相同的词语（在 12 种译文中统一了约 350 条文字），例如中文的混音通道一律称为“通道”，混音界面称为“混音台”；各语言的 README 也与应用用词一致。

### [vi] Tiếng Việt

- Ứng dụng Android, ứng dụng PC và micrô web nay dùng cùng một từ cho cùng một nút và cài đặt ở mọi ngôn ngữ (khoảng 350 chuỗi được thống nhất trong 12 bản dịch); ví dụ tiếng Việt viết "micrô" ở mọi nơi. README của từng ngôn ngữ cũng theo cách gọi trong ứng dụng.

### [id] Bahasa Indonesia

- Aplikasi Android, aplikasi PC, dan mikrofon web kini memakai kata yang sama untuk tombol dan pengaturan yang sama di setiap bahasa (sekitar 350 teks diselaraskan di 12 terjemahan); misalnya bahasa Indonesia memakai "Reverb", "Bass", dan "Treble" di semua aplikasi. README setiap bahasa mengikuti istilah aplikasi.

## [0.8.9] - 2026-12-03 00:53:31 +07:00

### [en] English

- The project page (README) is now in all 13 languages of the apps: Russian, Japanese, Korean, Spanish, Portuguese (Brazil), French, German and Hindi join English, Thai, Chinese, Vietnamese and Indonesian, with the labels exactly as the apps show them.

### [th] ไทย

- หน้าโปรเจกต์ (README) มีครบ 13 ภาษาเท่ากับในแอปแล้ว: เพิ่มรัสเซีย ญี่ปุ่น เกาหลี สเปน โปรตุเกส (บราซิล) ฝรั่งเศส เยอรมัน และฮินดี จากเดิมที่มีอังกฤษ ไทย จีน เวียดนาม และอินโดนีเซีย ชื่อปุ่มและเมนูตรงกับที่แอปแสดงในแต่ละภาษา

### [zh-CN] 简体中文

- 项目主页（README）现已提供与应用相同的 13 种语言：在英语、泰语、中文、越南语和印尼语之外，新增俄语、日语、韩语、西班牙语、葡萄牙语（巴西）、法语、德语和印地语，按钮和菜单名称与应用中显示的一致。

### [vi] Tiếng Việt

- Trang dự án (README) nay có đủ 13 ngôn ngữ như trong ứng dụng: thêm tiếng Nga, Nhật, Hàn, Tây Ban Nha, Bồ Đào Nha (Brazil), Pháp, Đức và Hindi bên cạnh tiếng Anh, Thái, Trung, Việt và Indonesia, với tên nút và menu đúng như ứng dụng hiển thị.

### [id] Bahasa Indonesia

- Halaman proyek (README) kini tersedia dalam ke-13 bahasa aplikasi: bahasa Rusia, Jepang, Korea, Spanyol, Portugis (Brasil), Prancis, Jerman, dan Hindi menyusul bahasa Inggris, Thailand, Tionghoa, Vietnam, dan Indonesia, dengan nama tombol dan menu persis seperti yang ditampilkan aplikasi.

## [0.8.8] - 2026-12-03 00:11:20 +07:00

### [en] English

- Talk-over for the MC: mark a microphone as the MC's in its channel settings (Helpers tab, "MC mic (talk-over)", on the PC and on the Android main device) and every music channel goes down by 18 dB within 50 ms while it talks, then comes back about 2 seconds after it stops. The music cards show "Lowered" meanwhile and the microphone's card says "MC mic". Remembered per device; "Lower under voices" keeps working as before.

### [th] ไทย

- ไมค์พิธีกร (Talk-over): ตั้งไมค์ช่องใดก็ได้เป็นไมค์พิธีกรในหน้าตั้งค่าช่อง (แท็บตัวช่วย "ไมค์พิธีกร (Talk-over)" ทั้งบน PC และเครื่องหลัก Android) ระหว่างที่ไมค์นี้พูด เพลงทุกช่องจะเบาลง 18 dB ภายใน 50 ms และกลับมาดังเท่าเดิมประมาณ 2 วินาทีหลังหยุดพูด การ์ดช่องเพลงจะขึ้น "หรี่อยู่" และการ์ดไมค์ขึ้น "ไมค์พิธีกร" ระบบจำค่าไว้ตามเครื่อง ส่วน "หรี่เพลงเมื่อมีคนร้อง/พูด" ยังทำงานเหมือนเดิม

### [zh-CN] 简体中文

- 主持人压低音乐（Talk-over）：在声道设置的“辅助”选项卡中把某个麦克风设为“主持人麦克风（压低音乐）”（电脑和 Android 主设备均可），它说话时所有音乐声道在 50 毫秒内降低 18 dB，停止说话约 2 秒后恢复。期间音乐卡片显示“已降低”，该麦克风的卡片显示“主持人麦”。按设备记住；“人声时降低音乐”照常工作。

### [vi] Tiếng Việt

- Nói đè nhạc cho MC: đánh dấu một micrô là micrô MC trong cài đặt kênh (thẻ Hỗ trợ, "Micrô MC (nói đè nhạc)", trên PC và thiết bị chính Android); khi micrô này nói, mọi kênh nhạc giảm 18 dB trong 50 ms rồi trở lại khoảng 2 giây sau khi ngừng. Thẻ nhạc hiện "Đang giảm" và thẻ micrô hiện "Micrô MC". Được ghi nhớ theo thiết bị; "Giảm nhạc khi có giọng" vẫn hoạt động như trước.

### [id] Bahasa Indonesia

- Talk-over untuk MC: tandai sebuah mikrofon sebagai mikrofon MC di pengaturan kanalnya (tab Alat bantu, "Mikrofon MC (talk-over)", di PC dan perangkat utama Android); selama mikrofon itu berbicara, semua kanal musik turun 18 dB dalam 50 ms lalu kembali sekitar 2 detik setelah berhenti. Kartu musik menampilkan "Dikecilkan" dan kartu mikrofon menampilkan "Mik MC". Diingat per perangkat; "Kecilkan saat ada suara" tetap bekerja seperti sebelumnya.

## [0.8.7] - 2026-12-02 22:55:31 +07:00

### [en] English

- Compressed (Opus) channels ride over lost packets: every Opus packet now also carries the one before it, so a single lost packet is rebuilt exactly from the next one, with no added delay, for microphones and music alike.
- Music channels on Opus get lost packets sent again too (as uncompressed music has since 0.8.5): the main device asks the phone for them and the channel waits up to 100 ms for them, within its stable buffer.
- "Automatic" audio transport switches a channel to Opus only when dropouts keep coming (in 3 of the last 6 five-second windows), no longer after a single Wi-Fi hiccup.
- The first two need 0.8.7 on the phone and on the main device; older phones and main devices keep working as before.

### [th] ไทย

- ช่องที่บีบอัดเสียง (Opus) ทนแพ็กเก็ตหายได้แล้ว: ทุกแพ็กเก็ต Opus แนบเสียงของแพ็กเก็ตก่อนหน้ามาด้วย แพ็กเก็ตที่หายไปหนึ่งอันจึงกู้คืนได้ครบจากแพ็กเก็ตถัดไป โดยไม่เพิ่มดีเลย์ ใช้ได้ทั้งไมค์และเพลง
- ช่องเพลงที่ใช้ Opus ขอแพ็กเก็ตที่หายให้ส่งซ้ำได้แล้ว (เหมือนเพลงแบบไม่บีบอัดตั้งแต่ 0.8.5): เครื่องหลักขอจากมือถือ และช่องจะรอได้นานสุด 100 ms ภายในบัฟเฟอร์แบบเสถียร
- การส่งเสียงแบบ "อัตโนมัติ" จะสลับช่องเป็น Opus เฉพาะเมื่อเสียงขาดบ่อยต่อเนื่อง (3 ใน 6 ช่วงล่าสุด ช่วงละ 5 วินาที) ไม่สลับเพราะ Wi-Fi สะดุดครั้งเดียวอีกแล้ว
- ทั้งสองข้อแรกต้องใช้ 0.8.7 ทั้งบนมือถือและเครื่องหลัก มือถือและเครื่องหลักรุ่นเก่ายังใช้งานได้เหมือนเดิม

### [zh-CN] 简体中文

- 压缩（Opus）声道可扛住丢包：每个 Opus 数据包现在都附带上一个数据包，单个丢失的数据包可由下一个完整恢复，不增加延迟，麦克风和音乐都适用。
- 使用 Opus 的音乐声道也会重发丢失的数据包（与 0.8.5 起的未压缩音乐相同）：主设备向手机请求，声道在稳定缓冲内最多等待 100 毫秒。
- “自动”音频传输仅在掉音持续出现时（最近 6 个 5 秒时段中有 3 个）才将声道切换为 Opus，不再因一次 Wi-Fi 卡顿就切换。
- 前两项需要手机和主设备都为 0.8.7；旧版手机和主设备照常工作。

### [vi] Tiếng Việt

- Kênh nén (Opus) vượt qua gói bị mất: mỗi gói Opus giờ mang theo cả gói trước đó, nên một gói bị mất được dựng lại chính xác từ gói kế tiếp, không thêm độ trễ, cho cả micrô lẫn nhạc.
- Kênh nhạc dùng Opus cũng được gửi lại các gói bị mất (như nhạc không nén từ 0.8.5): thiết bị chính yêu cầu điện thoại gửi lại và kênh chờ tối đa 100 ms trong bộ đệm ổn định.
- Truyền âm thanh "Tự động" chỉ chuyển kênh sang Opus khi tiếng bị ngắt liên tục (3 trong 6 khoảng 5 giây gần nhất), không còn chuyển chỉ vì Wi-Fi chập chờn một lần.
- Hai điểm đầu cần 0.8.7 trên cả điện thoại và thiết bị chính; điện thoại và thiết bị chính cũ vẫn hoạt động như trước.

### [id] Bahasa Indonesia

- Kanal terkompresi (Opus) tahan terhadap paket yang hilang: setiap paket Opus kini juga membawa paket sebelumnya, jadi satu paket yang hilang dibangun ulang persis dari paket berikutnya, tanpa tambahan jeda, untuk mikrofon maupun musik.
- Kanal musik dengan Opus juga mendapat kiriman ulang paket yang hilang (seperti musik tanpa kompresi sejak 0.8.5): perangkat utama memintanya dari ponsel dan kanal menunggu hingga 100 ms di dalam buffer stabilnya.
- Transpor audio "Otomatis" hanya mengalihkan kanal ke Opus bila suara terus terputus (di 3 dari 6 jendela 5 detik terakhir), tidak lagi karena satu gangguan Wi-Fi.
- Dua poin pertama butuh 0.8.7 di ponsel dan perangkat utama; ponsel dan perangkat utama lama tetap berfungsi seperti sebelumnya.

## [0.8.6] - 2026-12-02 20:27:07 +07:00

### [en] English

- The web microphone reconnects by itself: when its link to the PC drops (Wi-Fi lost, out of range, no answer for 4 seconds) it keeps the microphone open, shows "Reconnecting to PC…" and pairs again every 2 seconds for up to 2 minutes; the PC restores its settings and a mute carries over. Stop ends the retries.

### [th] ไทย

- เว็บไมค์เชื่อมต่อใหม่เองแล้ว: เมื่อการเชื่อมต่อกับ PC หลุด (Wi-Fi หลุด ออกนอกระยะ หรือไม่มีการตอบกลับ 4 วินาที) จะเปิดไมค์ค้างไว้ ขึ้นว่า "กำลังเชื่อมต่อ PC ใหม่…" และลองจับคู่ใหม่ทุก 2 วินาทีนานสุด 2 นาที PC จะคืนการตั้งค่าให้ และการปิดเสียงยังคงอยู่ แตะ «หยุด» เพื่อเลิกลอง

### [zh-CN] 简体中文

- 网页麦克风会自动重新连接：与电脑的连接中断时（Wi-Fi 断开、走出范围、4 秒无响应），它会保持麦克风开启，显示“正在重新连接电脑…”，并每 2 秒重新配对一次，最多 2 分钟；电脑会恢复其设置，静音状态保持不变。点按“停止”结束重试。

### [vi] Tiếng Việt

- Micro web tự kết nối lại: khi mất kết nối với PC (rớt Wi-Fi, ra ngoài vùng phủ, 4 giây không phản hồi), nó giữ micrô mở, hiện "Đang kết nối lại với PC…" và ghép đôi lại mỗi 2 giây trong tối đa 2 phút; PC khôi phục cài đặt và trạng thái tắt tiếng được giữ. Chạm Dừng để thôi thử.

### [id] Bahasa Indonesia

- Mikrofon web tersambung lagi sendiri: saat koneksi ke PC terputus (Wi-Fi hilang, keluar jangkauan, tidak ada jawaban 4 detik), mikrofon tetap terbuka, muncul "Menyambung ulang ke PC…" dan dipasangkan lagi setiap 2 detik hingga 2 menit; PC memulihkan pengaturannya dan status bisu tetap. Ketuk Hentikan untuk berhenti mencoba.

## [0.8.5] - 2026-12-02 19:00:10 +07:00

### [en] English

- Music plays through Wi-Fi hiccups: the Stable buffer of music channels can now grow to 400 ms, and after a Wi-Fi stall it could not cover it grows at once to that length, so the next one plays through. It still starts at 80 ms and shrinks back slowly.
- Lost packets are sent again: the main device (PC and Android) asks the phone for missing uncompressed packets and the phone resends them before their turn, so short Wi-Fi losses are no longer heard. Needs the 0.8.5 app on the phones; compressed (Opus) channels and the web microphone are unchanged.
- The signal light now says why a channel drops out and what to do: Wi-Fi losing packets, Wi-Fi holding packets up, the phone pausing (battery saver, app in the background) or its weak Wi-Fi. On the PC its tooltip also lists the last 10 seconds (dropouts, lost and resent packets, late packets, phone pauses).

### [th] ไทย

- เพลงเล่นผ่านช่วงที่ Wi-Fi สะดุดได้: บัฟเฟอร์แบบเสถียรของช่องเพลงขยายได้ถึง 400 ms และหลัง Wi-Fi ค้างนานเกินบัฟเฟอร์ จะขยายทันทีให้พอดีกับช่วงนั้น ครั้งต่อไปจึงไม่สะดุด ยังเริ่มที่ 80 ms และค่อย ๆ ลดลงเหมือนเดิม
- ส่งแพ็กเก็ตที่หายซ้ำ: เครื่องหลัก (PC และ Android) ขอแพ็กเก็ตเสียงที่หาย (แบบไม่บีบอัด) จากมือถือ และมือถือส่งให้ใหม่ก่อนถึงคิวเล่น เสียงขาดจาก Wi-Fi ทำแพ็กเก็ตหายสั้น ๆ จึงไม่ได้ยินแล้ว มือถือต้องใช้แอป 0.8.5 ช่องที่บีบอัด (Opus) และเว็บไมค์ยังเหมือนเดิม
- ไฟสัญญาณบอกแล้วว่าช่องเสียงขาดเพราะอะไรและควรแก้อย่างไร: Wi-Fi ทำแพ็กเก็ตหาย, Wi-Fi ส่งช้าเป็นช่วง, มือถือหยุดส่ง (ประหยัดแบต หรือแอปอยู่เบื้องหลัง) หรือสัญญาณ Wi-Fi ของมือถืออ่อน บน PC ชี้ที่ไฟจะเห็นตัวเลข 10 วินาทีล่าสุดด้วย (เสียงขาด, แพ็กเก็ตหายและส่งซ้ำได้, มาช้า, มือถือหยุดส่ง)

### [zh-CN] 简体中文

- 音乐能挺过 Wi-Fi 卡顿：音乐声道的“稳定”缓冲现在最多可增至 400 ms；在一次缓冲未能覆盖的 Wi-Fi 停顿之后，会立即增至该长度，下一次就能顺畅播放。仍从 80 ms 开始，并会慢慢减回。
- 丢失的数据包会重发：主设备（电脑和 Android）向手机请求缺失的未压缩数据包，手机在轮到播放前重新发送，短暂的 Wi-Fi 丢包不再被听到。手机需安装 0.8.5 应用；压缩（Opus）声道和网页麦克风不变。
- 信号灯现在会说明声道为何断续以及该怎么做：Wi-Fi 丢包、Wi-Fi 延迟数据包、手机暂停发送（省电模式、应用在后台）或手机 Wi-Fi 信号弱。在电脑上，其提示还会列出最近 10 秒的情况（断续、丢失与重发的数据包、迟到的数据包、手机暂停）。

### [vi] Tiếng Việt

- Nhạc phát qua được những lúc Wi-Fi chập chờn: bộ đệm Ổn định của kênh nhạc nay có thể tăng tới 400 ms, và sau một lần Wi-Fi khựng mà bộ đệm không che được, nó tăng ngay bằng độ dài đó để lần sau phát trơn tru. Vẫn bắt đầu ở 80 ms và giảm lại từ từ.
- Gói bị mất được gửi lại: thiết bị chính (PC và Android) xin điện thoại các gói không nén bị thiếu và điện thoại gửi lại trước khi đến lượt phát, nên mất gói Wi-Fi ngắn không còn nghe thấy. Điện thoại cần ứng dụng 0.8.5; kênh nén (Opus) và micro web không đổi.
- Đèn tín hiệu nay cho biết vì sao kênh bị ngắt và cách khắc phục: Wi-Fi làm mất gói, Wi-Fi giữ gói lại, điện thoại tạm dừng gửi (tiết kiệm pin, ứng dụng chạy nền) hoặc sóng Wi-Fi của điện thoại yếu. Trên PC, chú thích của đèn còn liệt kê 10 giây qua (số lần ngắt, gói mất và gửi lại, gói trễ, lần điện thoại tạm dừng).

### [id] Bahasa Indonesia

- Musik tetap jalan saat Wi-Fi tersendat: buffer Stabil saluran musik kini bisa membesar hingga 400 ms, dan setelah Wi-Fi macet yang tidak tertutup buffer, ia langsung membesar sepanjang itu sehingga berikutnya terputar mulus. Tetap mulai dari 80 ms dan mengecil lagi perlahan.
- Paket yang hilang dikirim ulang: perangkat utama (PC dan Android) meminta paket tanpa kompresi yang hilang ke ponsel dan ponsel mengirimnya lagi sebelum gilirannya diputar, sehingga paket Wi-Fi yang hilang sebentar tidak lagi terdengar. Ponsel perlu aplikasi 0.8.5; saluran terkompresi (Opus) dan mikrofon web tidak berubah.
- Lampu sinyal kini memberi tahu mengapa saluran putus dan apa yang harus dilakukan: Wi-Fi menghilangkan paket, Wi-Fi menahan paket, ponsel berhenti mengirim (penghemat baterai, aplikasi di latar belakang) atau sinyal Wi-Fi ponsel lemah. Di PC, tooltip-nya juga menampilkan 10 detik terakhir (putus, paket hilang dan dikirim ulang, paket terlambat, jeda dari ponsel).

## [0.8.4] - 2026-12-02 18:09:05 +07:00

### [en] English

- A phone that loses the main device (Wi-Fi dropped, out of range) reconnects by itself for up to 2 minutes, showing "Reconnecting…", instead of stopping after 4 seconds. Its channel comes back with its settings, and the old slot is freed.
- Steadier sound on busy Wi-Fi: phones mark their audio as voice traffic (Wi-Fi voice priority, DSCP EF) and keep Wi-Fi power saving off while sending (low-latency Wi-Fi on Android 10+).
- Signal light on every channel of the main device (PC and Android): green, yellow "Signal unstable" or red "Signal poor" from its dropouts in the last 10 seconds, with what to do about a poor signal. The phone that sends warns when its own Wi-Fi signal is weak.

### [th] ไทย

- มือถือที่หลุดจากเครื่องหลัก (Wi-Fi หลุด หรือเดินออกนอกระยะ) จะเชื่อมต่อใหม่เองนานสุด 2 นาที พร้อมขึ้นว่า "กำลังเชื่อมต่อใหม่…" แทนการหยุดหลัง 4 วินาที ช่องจะกลับมาพร้อมการตั้งค่าเดิม และช่องเก่าจะถูกปล่อยคืน
- เสียงนิ่งขึ้นบน Wi-Fi ที่มีคนใช้เยอะ: มือถือติดป้ายแพ็กเก็ตเสียงเป็นข้อมูลเสียงพูด (ลำดับความสำคัญเสียงของ Wi-Fi, DSCP EF) และปิดการประหยัดพลังงาน Wi-Fi ระหว่างส่งเสียง (Wi-Fi หน่วงต่ำบน Android 10 ขึ้นไป)
- ไฟสัญญาณในทุกช่องบนเครื่องหลัก (PC และ Android): เขียว, เหลือง "สัญญาณไม่นิ่ง" หรือแดง "สัญญาณแย่" ตามจำนวนครั้งที่เสียงขาดใน 10 วินาทีที่ผ่านมา พร้อมบอกวิธีแก้เมื่อสัญญาณแย่ ส่วนมือถือที่ส่งเสียงจะเตือนเมื่อสัญญาณ Wi-Fi ของตัวเองอ่อน

### [zh-CN] 简体中文

- 与主设备断开的手机（Wi-Fi 中断或走出范围）会在最多 2 分钟内自动重新连接，并显示“正在重新连接…”，而不是 4 秒后就停止。声道会带着原来的设置恢复，旧的声道位会被释放。
- 繁忙 Wi-Fi 上的声音更稳定：手机把音频标记为语音流量（Wi-Fi 语音优先级，DSCP EF），并在发送时关闭 Wi-Fi 省电（Android 10 及以上为低延迟 Wi-Fi）。
- 主设备（电脑和 Android）上每个声道都有信号灯：根据过去 10 秒的断续次数显示绿色、黄色“信号不稳定”或红色“信号差”，信号差时会说明怎么做。发送声音的手机在自身 Wi-Fi 信号弱时会提示。

### [vi] Tiếng Việt

- Điện thoại mất kết nối với thiết bị chính (Wi-Fi rớt, đi ra ngoài vùng phủ) tự kết nối lại trong tối đa 2 phút và hiện "Đang kết nối lại…", thay vì dừng sau 4 giây. Kênh trở lại với cài đặt cũ, và ô cũ được giải phóng.
- Âm thanh ổn định hơn trên Wi-Fi đông người: điện thoại đánh dấu âm thanh là lưu lượng thoại (ưu tiên thoại của Wi-Fi, DSCP EF) và tắt tiết kiệm pin Wi-Fi khi đang gửi (Wi-Fi độ trễ thấp trên Android 10 trở lên).
- Đèn tín hiệu trên mọi kênh của thiết bị chính (PC và Android): xanh, vàng "Tín hiệu chập chờn" hoặc đỏ "Tín hiệu kém" theo số lần ngắt tiếng trong 10 giây qua, kèm cách khắc phục khi tín hiệu kém. Điện thoại đang gửi sẽ cảnh báo khi sóng Wi-Fi của chính nó yếu.

### [id] Bahasa Indonesia

- Ponsel yang terputus dari perangkat utama (Wi-Fi putus, keluar jangkauan) tersambung lagi sendiri hingga 2 menit sambil menampilkan "Menyambung ulang…", alih-alih berhenti setelah 4 detik. Salurannya kembali dengan pengaturannya, dan slot lama dibebaskan.
- Suara lebih stabil di Wi-Fi yang ramai: ponsel menandai audionya sebagai lalu lintas suara (prioritas suara Wi-Fi, DSCP EF) dan mematikan hemat daya Wi-Fi saat mengirim (Wi-Fi latensi rendah di Android 10+).
- Lampu sinyal di setiap saluran perangkat utama (PC dan Android): hijau, kuning "Sinyal tidak stabil" atau merah "Sinyal buruk" dari putusnya suara dalam 10 detik terakhir, dengan cara mengatasi sinyal buruk. Ponsel pengirim memberi peringatan saat sinyal Wi-Fi-nya sendiri lemah.

## [0.8.3] - 2026-12-02 16:52:20 +07:00

### [en] English

- Echo is for microphones only: music and instrument channels no longer show an Echo slider, and an echo remembered for a phone used as a microphone is not played when it sends music.
- Audio transport on the main device (PC: Desktop settings; Android: Settings tab): Auto (default; uncompressed, and a phone whose sound keeps dropping out switches to compressed Opus by itself), Lowest latency (always uncompressed) or Save Wi-Fi (Opus: about a sixth of the data and half the packets, about 7 ms more delay), plus Music quality Standard / High for compressed music. Needs the 0.8.3 app on the phones; older phones and the web microphone stay uncompressed. Channels that arrive compressed show "Opus".

### [th] ไทย

- เอคโค่ใช้กับไมค์เท่านั้น: ช่องเพลงและเครื่องดนตรีไม่มีแถบเอคโค่แล้ว และค่าเอคโค่ที่จำไว้ตอนมือถือเป็นไมค์จะไม่ถูกใช้ตอนเครื่องนั้นส่งเพลง
- ตัวเลือกการส่งเสียงบนเครื่องหลัก (PC: ตั้งค่าโปรแกรม, Android: แท็บตั้งค่า): อัตโนมัติ (ค่าเริ่มต้น ไม่บีบอัด และมือถือเครื่องไหนเสียงขาดบ่อยจะเปลี่ยนเป็นบีบอัด Opus เอง) หน่วงต่ำสุด (ไม่บีบอัดเสมอ) หรือ ประหยัด Wi-Fi (Opus ข้อมูลเหลือราว 1 ใน 6 แพ็กเก็ตครึ่งหนึ่ง ดีเลย์เพิ่มราว 7 ms) และ คุณภาพเพลง มาตรฐาน / สูง สำหรับเพลงที่บีบอัด มือถือต้องใช้แอป 0.8.3 มือถือรุ่นเก่าและเว็บไมค์ยังส่งแบบไม่บีบอัด ช่องที่ส่งมาแบบบีบอัดจะขึ้นว่า "Opus"

### [zh-CN] 简体中文

- 回声仅用于麦克风：音乐和乐器声道不再显示“回声”滑块；手机作为麦克风时记住的回声，在它发送音乐时不会使用。
- 主设备上的“音频传输”（电脑：桌面设置；Android：设置标签页）：自动（默认；不压缩，声音经常断续的手机会自动改用 Opus 压缩）、最低延迟（始终不压缩）或节省 Wi-Fi（Opus：数据约为六分之一，包数减半，延迟增加约 7 ms），以及压缩音乐的“音乐质量”标准 / 高。手机需安装 0.8.3 应用；旧版手机和网页麦克风仍不压缩。以压缩方式传来的声道显示“Opus”。

### [vi] Tiếng Việt

- Echo chỉ dành cho micrô: kênh nhạc và nhạc cụ không còn thanh Echo, và echo đã nhớ khi điện thoại làm micrô sẽ không phát khi nó gửi nhạc.
- Truyền âm thanh trên thiết bị chính (PC: Cài đặt ứng dụng; Android: thẻ Cài đặt): Tự động (mặc định; không nén, điện thoại nào hay bị ngắt tiếng sẽ tự chuyển sang nén Opus), Độ trễ thấp nhất (luôn không nén) hoặc Tiết kiệm Wi-Fi (Opus: dữ liệu còn khoảng 1/6, số gói còn một nửa, trễ thêm khoảng 7 ms), cùng Chất lượng nhạc Tiêu chuẩn / Cao cho nhạc nén. Điện thoại cần ứng dụng 0.8.3; điện thoại cũ và micro web vẫn không nén. Kênh đến dạng nén hiện "Opus".

### [id] Bahasa Indonesia

- Echo hanya untuk mikrofon: saluran musik dan alat musik tidak lagi punya penggeser Echo, dan echo yang diingat saat ponsel menjadi mikrofon tidak diputar ketika ponsel itu mengirim musik.
- Pengiriman audio di perangkat utama (PC: Pengaturan desktop; Android: tab Pengaturan): Otomatis (bawaan; tanpa kompresi, dan ponsel yang suaranya sering putus beralih sendiri ke kompresi Opus), Latensi terendah (selalu tanpa kompresi) atau Hemat Wi-Fi (Opus: data sekitar seperenam dan paket separuhnya, jeda bertambah sekitar 7 ms), serta Kualitas musik Standar / Tinggi untuk musik terkompresi. Ponsel perlu aplikasi 0.8.3; ponsel lama dan mikrofon web tetap tanpa kompresi. Saluran yang datang terkompresi menampilkan "Opus".

## [0.8.2] - 2026-12-02 14:15:47 +07:00

### [en] English

- PC: fixed the dashboard possibly stopping with an error when a phone connects to or leaves a channel (from the new "Too loud" light in 0.8.0).
- PC: a setup guide on the first start: choose the speaker, Wi-Fi for the phones (Built-in Wi-Fi when the router is far), then the QR to scan. Skip closes it; Desktop settings > Setup guide opens it again. People upgrading do not see it by itself.
- Android main device: on a fresh install a "Get started" card on the Mixer tab shows the same three steps, each with a button to the tab where it is done; it goes away for good once the first phone connects, or with Skip.

### [th] ไทย

- PC: แก้ปัญหาหน้าโปรแกรมอาจหยุดทำงานพร้อมข้อผิดพลาดเมื่อมือถือเชื่อมต่อเข้าหรือออกจากช่อง (เกิดจากไฟ "ดังเกินไป" ที่เพิ่มใน 0.8.0)
- PC: คู่มือเริ่มต้นใช้งานตอนเปิดครั้งแรก: เลือกลำโพง, Wi-Fi สำหรับมือถือ (เปิด Wi-Fi ในตัวเมื่อเราเตอร์อยู่ไกล) แล้วแสดง QR ให้สแกน กด ข้าม เพื่อปิด และเปิดใหม่ได้ที่ ตั้งค่าโปรแกรม > คู่มือเริ่มต้นใช้งาน คนที่อัปเดตจากรุ่นเก่าจะไม่เห็นขึ้นมาเอง
- เครื่องหลัก Android: เมื่อติดตั้งใหม่ แท็บมิกเซอร์มีการ์ด "เริ่มต้นใช้งาน" บอก 3 ขั้นเดียวกัน แต่ละขั้นมีปุ่มพาไปแท็บที่ต้องตั้งค่า การ์ดจะหายไปถาวรเมื่อมือถือเครื่องแรกเชื่อมต่อ หรือเมื่อกด ข้าม

### [zh-CN] 简体中文

- 电脑：修复手机连接或离开声道时界面可能因错误而停止的问题（由 0.8.0 新增的“太响”提示引起）。
- 电脑：首次启动时的设置向导：选择扬声器、手机的 Wi-Fi（路由器较远时使用内置 Wi-Fi），然后显示二维码。“跳过”可关闭；在“桌面设置 > 设置向导”中可再次打开。从旧版本升级的用户不会自动看到。
- Android 主设备：全新安装时，“混音器”标签页上会出现“开始使用”卡片，列出同样的三步，每一步都有按钮跳到对应的标签页；第一部手机连接后或点“跳过”后永久消失。

### [vi] Tiếng Việt

- PC: sửa lỗi giao diện có thể dừng với thông báo lỗi khi điện thoại kết nối vào hoặc rời một kênh (do đèn "Quá to" mới trong 0.8.0).
- PC: hướng dẫn thiết lập ở lần mở đầu tiên: chọn loa, Wi-Fi cho điện thoại (Wi-Fi tích hợp khi router ở xa), rồi mã QR để quét. Bỏ qua để đóng; mở lại ở Cài đặt ứng dụng > Hướng dẫn thiết lập. Người nâng cấp từ bản cũ sẽ không tự thấy nó.
- Thiết bị chính Android: khi mới cài đặt, thẻ Bộ trộn có thẻ "Bắt đầu" với ba bước tương tự, mỗi bước có nút đến đúng thẻ cần thiết lập; thẻ biến mất hẳn khi điện thoại đầu tiên kết nối hoặc khi bấm Bỏ qua.

### [id] Bahasa Indonesia

- PC: memperbaiki tampilan yang bisa berhenti dengan galat saat ponsel tersambung ke atau keluar dari saluran (dari lampu "Terlalu keras" baru di 0.8.0).
- PC: panduan pengaturan saat pertama kali dibuka: pilih speaker, Wi-Fi untuk ponsel (Wi-Fi bawaan bila router jauh), lalu kode QR untuk dipindai. Lewati untuk menutup; buka lagi di Pengaturan desktop > Panduan pengaturan. Pengguna yang memperbarui dari versi lama tidak melihatnya otomatis.
- Perangkat utama Android: pada instalasi baru, tab Mixer menampilkan kartu "Mulai" dengan tiga langkah yang sama, masing-masing dengan tombol ke tab tempat mengaturnya; kartu hilang selamanya setelah ponsel pertama tersambung, atau dengan Lewati.

## [0.8.1] - 2026-12-02 13:55:50 +07:00

### [en] English

- Sound presets on the singer’s side too: phones (Your voice) and the web microphone show the same presets (Natural, Warm, Bright, Room, Hall, Karaoke) and My sound when the main device is 0.8 or newer. One tap asks the main device for bass, treble, reverb and echo together; the main device still applies them and remembers them per device.

### [th] ไทย

- เสียงสำเร็จรูปฝั่งคนร้องด้วย: มือถือ (เสียงของคุณ) และเว็บไมค์มีเสียงสำเร็จรูปชุดเดียวกัน (ธรรมชาติ อุ่น ใส ห้อง ฮอลล์ คาราโอเกะ) และ เสียงของฉัน เมื่อเครื่องหลักเป็นรุ่น 0.8 ขึ้นไป กดครั้งเดียวส่งค่าทุ้ม แหลม เสียงก้อง และเอคโค่ไปที่เครื่องหลักพร้อมกัน เครื่องหลักยังเป็นคนปรับเสียงและจำค่าแยกตามเครื่องเหมือนเดิม

### [zh-CN] 简体中文

- 歌手一侧也有音色预设：主设备为 0.8 或更新版本时，手机（你的声音）和网页麦克风显示同样的预设（自然、温暖、明亮、房间、大厅、卡拉 OK）和“我的音色”。一次点击就把低音、高音、混响和回声一起发给主设备；仍由主设备处理并按设备记住。

### [vi] Tiếng Việt

- Âm thanh có sẵn cả ở phía người hát: điện thoại (Giọng của bạn) và micro web có cùng các mức có sẵn (Tự nhiên, Ấm, Sáng, Phòng, Hội trường, Karaoke) và Âm thanh của tôi khi thiết bị chính là 0.8 trở lên. Một chạm gửi trầm, cao, vang và echo cùng lúc đến thiết bị chính; thiết bị chính vẫn xử lý và ghi nhớ theo từng thiết bị.

### [id] Bahasa Indonesia

- Preset suara juga di sisi penyanyi: ponsel (Suara Anda) dan mikrofon web menampilkan preset yang sama (Alami, Hangat, Cerah, Ruang, Aula, Karaoke) dan Suara saya bila perangkat utama versi 0.8 atau lebih baru. Satu ketukan meminta bass, treble, gema, dan echo sekaligus ke perangkat utama; perangkat utama tetap yang menerapkan dan mengingatnya per perangkat.

## [0.8.0] - 2026-12-02 13:12:36 +07:00

### [en] English

- Channel settings are grouped in three tabs on the PC and Android: Sound (bass, treble, reverb, key), Helpers (pop filter, feedback suppression, auto level, vocal removal) and Device (name, buffer, latency, disconnect/ban, reset, forget). The Helpers tab is marked while feedback is being stopped.
- PC main screen: one "Scan to connect" card holds the QR, the link, Built-in Wi-Fi (with its state) and the IP addresses. Desktop settings (low-latency mode, remembered devices) moved to the gear button in the header.
- Karaoke echo: an Echo slider (0–100 %) next to Reverb for every channel on the main device (PC and Android). The repeats come 200 ms apart and fade out like a karaoke box, without delaying the voice. Phones and web microphones get the same slider in "Your voice" when the main device is 0.8 or newer; it is remembered per device.
- Sound presets for microphones (Sound tab): Natural, Warm, Bright, Room, Hall and Karaoke set bass, treble, reverb and echo in one tap; "Save as My sound" keeps your own on this device.
- "Lower under voices" for music channels (Helpers tab): the music goes down 10 dB while someone sings or talks into a microphone and comes back about a second after; the card shows Lowered meanwhile. Remembered per device.
- Mute all mics on the main device (a break or an announcement): every microphone at once, music keeps playing; the same button unmutes them all.

### [th] ไทย

- หน้าตั้งค่าช่องแบ่งเป็น 3 แท็บ ทั้ง PC และ Android: เสียง (ทุ้ม แหลม เสียงก้อง คีย์) ตัวช่วย (กันลม กันเสียงหอน ปรับระดับอัตโนมัติ ตัดเสียงร้อง) และ เครื่อง (ชื่อ บัฟเฟอร์ ดีเลย์ ตัดการเชื่อมต่อ/แบน ล้างค่า ลืมเครื่อง) แท็บตัวช่วยมีเครื่องหมายขึ้นระหว่างที่กำลังกันหอน
- หน้าหลัก PC: การ์ด "สแกนเพื่อเชื่อมต่อ" ใบเดียวมีทั้ง QR ลิงก์ Wi-Fi ในตัว (พร้อมสถานะ) และที่อยู่ IP ส่วนตั้งค่าโปรแกรม (โหมดหน่วงต่ำ เครื่องที่จำไว้) ย้ายไปที่ปุ่มเฟืองบนส่วนหัว
- เอคโค่แบบคาราโอเกะ: มีแถบเลื่อน เอคโค่ (0–100 %) ต่อจาก เสียงก้อง ในทุกช่องบนเครื่องหลัก (PC และ Android) เสียงซ้ำห่างกัน 200 ms แล้วค่อยๆ จางแบบตู้คาราโอเกะ โดยเสียงร้องไม่ช้าลง มือถือและเว็บไมค์มีแถบเดียวกันใน "เสียงของคุณ" เมื่อเครื่องหลักเป็นรุ่น 0.8 ขึ้นไป และจำไว้แยกตามเครื่อง
- เสียงสำเร็จรูปสำหรับไมค์ (แท็บเสียง): ธรรมชาติ อุ่น ใส ห้อง ฮอลล์ และคาราโอเกะ กดครั้งเดียวได้ทั้งทุ้ม แหลม เสียงก้อง และเอคโค่ กด "บันทึกเป็นเสียงของฉัน" เพื่อเก็บค่าของตัวเองไว้ในเครื่อง
- "หรี่เพลงเมื่อมีคนร้อง/พูด" สำหรับช่องเพลง (แท็บตัวช่วย): เพลงเบาลง 10 dB ระหว่างที่มีคนร้องหรือพูดใส่ไมค์ แล้วกลับมาดังภายในประมาณ 1 วินาที การ์ดช่องขึ้นว่า หรี่อยู่ จำไว้แยกตามเครื่อง
- ปุ่มปิดไมค์ทั้งหมดบนเครื่องหลัก (ช่วงพักหรือประกาศ): ปิดทุกไมค์พร้อมกัน เพลงยังเล่นต่อ กดปุ่มเดิมอีกครั้งเพื่อเปิดทั้งหมด

### [zh-CN] 简体中文

- 电脑和 Android 上的通道设置分为三个标签页：声音（低音、高音、混响、调号）、辅助（防喷/防风、防啸叫、自动音量、消除人声）和设备（名称、缓冲、延迟、断开/封禁、重置、忘记）。正在防啸叫时“辅助”标签页上会有标记。
- 电脑主界面：一张“扫码连接”卡片包含二维码、链接、内置 Wi-Fi（含状态）和 IP 地址。桌面设置（低延迟模式、已记住的设备）移到页头的齿轮按钮。
- 卡拉 OK 回声：主设备（电脑和 Android）上每个通道的“混响”旁新增“回声”滑块（0–100 %）。回声间隔 200 ms，像卡拉 OK 机一样逐渐减弱，人声不会变慢。主设备为 0.8 或更新版本时，手机和网页麦克风的“你的声音”中也有同样的滑块；按设备记住。
- 麦克风音色预设（“声音”标签页）：自然、温暖、明亮、房间、大厅和卡拉 OK，一次设置低音、高音、混响和回声；“存为我的音色”可在本设备保存自己的设置。
- 音乐通道的“人声时降低音乐”（“辅助”标签页）：有人对麦克风唱歌或说话时音乐降低 10 dB，停止约 1 秒后恢复；期间卡片显示“已降低”。按设备记住。
- 主设备上的“全部麦克风静音”（休息或通知时）：一次静音所有麦克风，音乐继续播放；再按同一按钮全部取消静音。

### [vi] Tiếng Việt

- Cài đặt kênh trên PC và Android được chia thành ba thẻ: Âm thanh (trầm, cao, vang, tông), Hỗ trợ (lọc tiếng bụp & gió, chống hú, tự cân bằng âm lượng, loại bỏ giọng hát) và Thiết bị (tên, bộ đệm, độ trễ, ngắt kết nối/cấm, đặt lại, quên thiết bị). Thẻ Hỗ trợ có dấu hiệu khi đang chống hú.
- Màn hình chính PC: một thẻ "Quét để kết nối" chứa mã QR, liên kết, Wi-Fi tích hợp (kèm trạng thái) và địa chỉ IP. Cài đặt ứng dụng (chế độ độ trễ thấp, thiết bị đã nhớ) chuyển sang nút bánh răng ở phần đầu.
- Echo karaoke: thanh trượt Echo (0–100 %) cạnh Vang cho mọi kênh trên thiết bị chính (PC và Android). Các lần lặp cách nhau 200 ms và nhỏ dần như dàn karaoke, giọng hát không bị trễ. Điện thoại và micro web có cùng thanh trượt trong "Giọng của bạn" khi thiết bị chính là 0.8 trở lên; được ghi nhớ theo từng thiết bị.
- Âm thanh có sẵn cho micrô (thẻ Âm thanh): Tự nhiên, Ấm, Sáng, Phòng, Hội trường và Karaoke đặt trầm, cao, vang và echo chỉ với một chạm; "Lưu thành Âm thanh của tôi" giữ thiết lập riêng trên thiết bị này.
- "Giảm nhạc khi có giọng" cho kênh nhạc (thẻ Hỗ trợ): nhạc giảm 10 dB khi có người hát hoặc nói vào micrô và trở lại khoảng 1 giây sau; trong lúc đó thẻ kênh hiện Đang giảm. Được ghi nhớ theo từng thiết bị.
- Tắt mọi micrô trên thiết bị chính (khi nghỉ hoặc thông báo): tắt tất cả micrô cùng lúc, nhạc vẫn phát; bấm lại cùng nút để bật lại tất cả.

### [id] Bahasa Indonesia

- Pengaturan kanal di PC dan Android dikelompokkan dalam tiga tab: Suara (bass, treble, gema, kunci nada), Alat bantu (filter pop & angin, peredam feedback, level otomatis, penghapus vokal) dan Perangkat (nama, buffer, latensi, putuskan/blokir, reset, lupakan). Tab Alat bantu diberi tanda saat feedback sedang diredam.
- Layar utama PC: satu kartu "Pindai untuk terhubung" berisi kode QR, tautan, Wi-Fi bawaan (dengan statusnya) dan alamat IP. Pengaturan desktop (mode latensi rendah, perangkat yang diingat) pindah ke tombol roda gigi di bagian kepala.
- Echo karaoke: penggeser Echo (0–100 %) di samping Gema untuk setiap kanal di perangkat utama (PC dan Android). Pengulangan berjarak 200 ms dan memudar seperti mesin karaoke, tanpa menunda suara. Ponsel dan mikrofon web mendapat penggeser yang sama di "Suara Anda" bila perangkat utama versi 0.8 atau lebih baru; diingat per perangkat.
- Preset suara untuk mikrofon (tab Suara): Alami, Hangat, Cerah, Ruang, Aula, dan Karaoke mengatur bass, treble, gema, dan echo sekali ketuk; "Simpan sebagai Suara saya" menyimpan setelan Anda di perangkat ini.
- "Kecilkan saat ada suara" untuk kanal musik (tab Alat bantu): musik turun 10 dB saat ada yang bernyanyi atau berbicara ke mikrofon dan kembali sekitar 1 detik kemudian; kartu kanal menampilkan Dikecilkan. Diingat per perangkat.
- Bisukan semua mik di perangkat utama (saat jeda atau pengumuman): semua mikrofon sekaligus, musik tetap diputar; tombol yang sama mengaktifkan semuanya lagi.

## [0.7.9] - 2026-12-02 04:42:32 +07:00

### [en] English

- Privacy policy and Terms of use, in 13 languages, linked from About in the Android app, PC app and web microphone (pages on the web microphone site, no external requests).
- Disconnect and ban on the main device (PC: right-click a channel card; Android: long-press a channel): Disconnect now or block re-joining for 5, 10, 30 or 60 seconds (the phone or web mic shows a countdown and rejoins by itself; Allow back now ends it early), or Ban the device, which can still connect but is never heard until unbanned (kept in Remembered devices).
- PC: new title bar with separate Minimize and Hide to tray buttons; × quits (asks first while senders are connected or a recording runs). The "Close / minimize to system tray" switch is gone. Text can no longer be drag-selected by accident, and the header also drags the window.
- Version history shows the release date of each version. README, version history and release notes list English first, then Thai.

### [th] ไทย

- นโยบายความเป็นส่วนตัวและข้อตกลงการใช้งาน 13 ภาษา มีลิงก์ในหน้าเกี่ยวกับของแอป Android โปรแกรม PC และเว็บไมค์ (เป็นหน้าเว็บบนเว็บไมค์ ไม่เรียกข้อมูลจากที่อื่น)
- ตัดการเชื่อมต่อและแบนบนเครื่องหลัก (PC: คลิกขวาที่การ์ดช่อง Android: กดค้างที่ช่อง) ตัดการเชื่อมต่อทันที หรือห้ามเข้า 5 / 10 / 30 / 60 วินาที (มือถือหรือเว็บไมค์นับถอยหลังแล้วต่อกลับเอง กด ให้กลับเข้ามาเลย เพื่อปล่อยก่อนเวลาได้) หรือแบนเครื่อง ซึ่งยังเชื่อมต่อได้แต่เสียงไม่ออกจนกว่าจะปลดแบน (จำไว้ใน เครื่องที่จำไว้)
- PC: แถบหน้าต่างใหม่ แยกปุ่ม ย่อ กับ ซ่อนไป tray ปุ่ม × ปิดโปรแกรม (ถามก่อนถ้ามีเครื่องต่ออยู่หรือกำลังอัดเสียง) เอาสวิตช์ ปิด / ย่อหน้าต่างไป system tray ออก ลากคลุมตัวหนังสือโดยไม่ตั้งใจไม่ได้แล้ว และลากหน้าต่างจากส่วนหัวได้
- ประวัติเวอร์ชันแสดงวันที่ออกของแต่ละรุ่น README ประวัติเวอร์ชัน และบันทึกรุ่น เรียงภาษาอังกฤษก่อน แล้วตามด้วยภาษาไทย

### [zh-CN] 简体中文

- 隐私政策和使用条款（13 种语言），可从 Android 应用、电脑程序和网页麦克风的“关于”中打开（页面位于网页麦克风网站，不请求外部资源）。
- 主设备上的断开和封禁（电脑：右键点击声道卡片；Android：长按声道）：立即断开，或禁止 5 / 10 / 30 / 60 秒内重新加入（手机或网页麦克风显示倒计时并自动重新加入；“现在允许返回”可提前结束），或封禁设备——仍可连接但在解除封禁前不会发声（保存在“已记住的设备”中）。
- 电脑：新的标题栏将“最小化”和“隐藏到托盘”分开；× 退出程序（有设备连接或正在录音时会先确认）。移除“关闭/最小化到系统托盘”开关。不再会误拖选文字，拖动页头也可移动窗口。
- 版本历史显示每个版本的发布日期。README、版本历史和发行说明先列英语，再列泰语。

### [vi] Tiếng Việt

- Chính sách quyền riêng tư và Điều khoản sử dụng bằng 13 ngôn ngữ, mở từ Giới thiệu trong ứng dụng Android, ứng dụng PC và micro web (trang trên site micro web, không tải gì từ bên ngoài).
- Ngắt kết nối và cấm trên thiết bị chính (PC: nhấp chuột phải vào thẻ kênh; Android: nhấn giữ kênh): ngắt ngay hoặc chặn kết nối lại trong 5 / 10 / 30 / 60 giây (điện thoại hoặc micro web đếm ngược rồi tự kết nối lại; Cho quay lại ngay để kết thúc sớm), hoặc cấm thiết bị — vẫn kết nối được nhưng không phát ra tiếng cho đến khi bỏ cấm (lưu trong Thiết bị đã nhớ).
- PC: thanh tiêu đề mới tách nút Thu nhỏ và Ẩn xuống khay; × thoát ứng dụng (hỏi trước nếu đang có thiết bị kết nối hoặc đang ghi âm). Bỏ công tắc "Đóng / thu nhỏ xuống khay hệ thống". Không còn lỡ kéo bôi đen chữ, và kéo phần đầu cũng di chuyển được cửa sổ.
- Lịch sử phiên bản hiển thị ngày phát hành của từng bản. README, lịch sử phiên bản và ghi chú phát hành đặt tiếng Anh trước, rồi tiếng Thái.

### [id] Bahasa Indonesia

- Kebijakan privasi dan Ketentuan penggunaan dalam 13 bahasa, dibuka dari Tentang di aplikasi Android, aplikasi PC, dan mikrofon web (halaman di situs mikrofon web, tanpa permintaan eksternal).
- Putuskan dan blokir di perangkat utama (PC: klik kanan kartu saluran; Android: tekan lama saluran): putuskan sekarang atau larang bergabung kembali selama 5 / 10 / 30 / 60 detik (ponsel atau mikrofon web menampilkan hitung mundur lalu bergabung sendiri; Izinkan kembali sekarang untuk mengakhirinya lebih awal), atau blokir perangkat yang tetap bisa terhubung tetapi tidak terdengar sampai blokir dicabut (disimpan di Perangkat yang diingat).
- PC: bilah judul baru memisahkan tombol Perkecil dan Sembunyikan ke tray; × keluar dari aplikasi (bertanya dulu bila ada perangkat tersambung atau sedang merekam). Sakelar "Tutup / perkecil ke system tray" dihapus. Teks tidak lagi terpilih tanpa sengaja saat diseret, dan bagian kepala juga bisa menggeser jendela.
- Riwayat versi menampilkan tanggal rilis setiap versi. README, riwayat versi, dan catatan rilis mencantumkan bahasa Inggris dulu, lalu bahasa Thai.

## [0.7.8] - 2026-12-02 02:02:20 +07:00

### [en] English

- Feedback suppression: microphone channels on the main device (Android and PC) detect howling when a mic is near the speaker and notch just that frequency within about half a second, telling it apart from held notes and vibrato, with no added delay. On by default; the channel shows Stopping feedback while active.
- Auto level: microphone channels choose Off / Light (default) / Medium so quiet and loud singers end up closer in level, without lifting room noise or adding delay.
- Thai text uses the Sarabun font in the Android app, PC app and web microphone (bundled, never downloaded).

### [th] ไทย

- กันเสียงหอน: ช่องไมค์บนเครื่องหลัก (Android และ PC) ตรวจจับเสียงหอนเมื่อไมค์อยู่ใกล้ลำโพง แล้วกดเฉพาะความถี่นั้นลงเองภายในราวครึ่งวินาที แยกจากเสียงร้องลากยาวและลูกคอได้ ไม่เพิ่มดีเลย์ เปิดเป็นค่าเริ่มต้น ช่องขึ้นป้าย กำลังกันหอน ขณะทำงาน
- ปรับระดับเสียงอัตโนมัติ: ช่องไมค์เลือก ปิด / เบา (ค่าเริ่มต้น) / กลาง คนร้องเบากับคนร้องดังดังใกล้เคียงกัน ไม่ดึงเสียงรบกวนในห้องขึ้นมา ไม่เพิ่มดีเลย์
- ภาษาไทยใช้ฟอนต์ Sarabun ทั้งแอป Android โปรแกรม PC และเว็บไมค์ (ฝังในแอป ไม่โหลดจากอินเทอร์เน็ต)

### [zh-CN] 简体中文

- 防啸叫：主设备（Android 和电脑）的麦克风声道在麦克风靠近扬声器产生啸叫时，约半秒内自动只压低该频率，可区分长音和颤音，不增加延迟。默认开启，工作时声道显示“正在抑制啸叫”。
- 自动电平：麦克风声道可选 关 / 轻（默认）/ 中，让小声和大声的演唱者音量更接近，不会抬高环境噪声，也不增加延迟。
- 泰语文字在 Android 应用、电脑程序和网页麦克风中使用 Sarabun 字体（内置，不从网络下载）。

### [vi] Tiếng Việt

- Chống hú: kênh micro trên thiết bị chính (Android và PC) phát hiện tiếng hú khi micro gần loa và chỉ hạ đúng tần số đó trong khoảng nửa giây, phân biệt được với nốt ngân dài và luyến láy, không thêm độ trễ. Mặc định bật; kênh hiện Đang chống hú khi hoạt động.
- Tự cân mức: kênh micro chọn Tắt / Nhẹ (mặc định) / Vừa để người hát nhỏ và hát to có mức gần nhau, không kéo tiếng ồn phòng lên và không thêm độ trễ.
- Chữ tiếng Thái dùng phông Sarabun trong ứng dụng Android, ứng dụng PC và micro web (đóng gói sẵn, không tải từ mạng).

### [id] Bahasa Indonesia

- Peredam feedback: saluran mikrofon di perangkat utama (Android dan PC) mendeteksi dengung saat mikrofon dekat speaker dan menekan frekuensi itu saja dalam sekitar setengah detik, bisa membedakan nada panjang dan vibrato, tanpa menambah jeda. Aktif bawaan; saluran menampilkan Meredam feedback saat bekerja.
- Level otomatis: saluran mikrofon memilih Mati / Ringan (bawaan) / Sedang agar penyanyi pelan dan keras terdengar lebih setara, tanpa menaikkan derau ruangan atau menambah jeda.
- Teks bahasa Thai memakai font Sarabun di aplikasi Android, aplikasi PC, dan mikrofon web (dibundel, tidak diunduh).

## [0.7.7] - 2026-12-01 23:31:18 +07:00

### [en] English

- The Support the developer page is now in all 13 languages, and the web microphone's About title is translated.

### [th] ไทย

- หน้าสนับสนุนผู้พัฒนามีครบ 13 ภาษา และชื่อหน้าเกี่ยวกับของเว็บไมค์แปลตามภาษาที่เลือก

### [zh-CN] 简体中文

- “支持开发者”页面现已提供全部 13 种语言，网页麦克风“关于”的标题也已翻译。

### [vi] Tiếng Việt

- Trang Ủng hộ nhà phát triển nay có đủ 13 ngôn ngữ, và tiêu đề Giới thiệu của micro web đã được dịch.

### [id] Bahasa Indonesia

- Halaman Dukung pengembang kini tersedia dalam 13 bahasa, dan judul Tentang mikrofon web sudah diterjemahkan.

## [0.7.6] - 2026-12-01 23:15:21 +07:00

### [en] English

- One set of controls: a microphone channel's volume, bass/treble, reverb and mute are one shared setting, adjustable on the main device and on the singer's phone or web microphone; changing either side moves the other. The main device decides and does all the processing; the phone only sends setting requests (about 36 bytes per second when idle), without affecting the audio stream.
- Muting on the phone shows Mic off on the main device's channel; muting the channel on the main device mutes the phone, which shows Muted by the main device. Unmuting on either side unmutes both. With an older app on the other side, mute stays local as before.
- Android: the sender's own echo, reverb, equalizer and volume are removed; phones send their plain microphone (the noise gate stays) so nothing adds delay or load.
- PC: the QR panel is now called Scan to connect, since both the KaraokeLink app and a phone camera (for the web microphone) can scan it.

### [th] ไทย

- ตัวคุมชุดเดียว: ความดัง ทุ้ม/แหลม เสียงก้อง และปิดไมค์ของช่องไมค์เป็นค่าชุดเดียวกัน ปรับได้ทั้งบนเครื่องหลักและบนมือถือ/เว็บไมค์ของคนร้อง ปรับฝั่งไหนอีกฝั่งขยับตาม เครื่องหลักเป็นตัวตัดสินและประมวลผลเสียงทั้งหมด มือถือส่งแค่คำสั่งตั้งค่า (ราว 36 ไบต์ต่อวินาทีตอนไม่ได้ปรับ) ไม่กระทบการส่งเสียง
- ปิดไมค์บนมือถือแล้วช่องบนเครื่องหลักขึ้น ไมค์ปิด และปิดจากเครื่องหลักแล้วมือถือขึ้น ปิดโดยเครื่องหลัก กดเปิดฝั่งไหนก็เปิดทั้งสองฝั่ง ถ้าเป็นแอปรุ่นเก่าอีกฝั่งจะปิดเฉพาะฝั่งตัวเองเหมือนเดิม
- Android: เอาเสียงก้อง เสียงสะท้อน อีควอไลเซอร์ และความดังบนเครื่องส่งเสียงออก มือถือส่งเสียงไมค์ดิบ (ยังมี noise gate) เพื่อไม่เพิ่มดีเลย์และภาระเครื่อง
- PC: หัวข้อ QR เปลี่ยนเป็น สแกนเพื่อเชื่อมต่อ เพราะสแกนได้ทั้งจากแอป KaraokeLink และกล้องมือถือสำหรับเว็บไมค์

### [zh-CN] 简体中文

- 一套控制：麦克风声道的音量、低音/高音、混响和静音是一组共享设置，可在主设备以及演唱者的手机或网页麦克风上调节，任一方调整另一方随之变化。由主设备决定并完成全部处理，手机只发送设置请求（空闲时约每秒 36 字节），不影响音频传输。
- 在手机上静音时，主设备的该声道显示“麦克风已关”；在主设备上静音该声道时，手机会静音并显示“被主设备静音”。任一方取消静音即双方都取消。另一方为旧版应用时，静音仍只在本地生效。
- Android：移除发送设备自身的回声、混响、均衡器和音量，手机发送原始麦克风声音（保留噪声门），不增加延迟和负担。
- 电脑：二维码面板改名为“扫码连接”，因为 KaraokeLink 应用和手机相机（网页麦克风）都可以扫描。

### [vi] Tiếng Việt

- Một bộ điều khiển: âm lượng, trầm/cao, vang và tắt tiếng của kênh micro là một bộ cài đặt chung, chỉnh được trên máy chính và trên điện thoại hoặc micro web của người hát; chỉnh bên nào bên kia đổi theo. Máy chính quyết định và xử lý toàn bộ âm thanh; điện thoại chỉ gửi yêu cầu cài đặt (khoảng 36 byte/giây khi không chỉnh), không ảnh hưởng luồng âm thanh.
- Tắt micro trên điện thoại thì kênh trên máy chính hiện Micro tắt; tắt kênh trên máy chính thì điện thoại tắt tiếng và hiện Bị máy chính tắt tiếng. Bật lại ở bên nào cũng bật cả hai. Nếu bên kia dùng bản cũ, tắt tiếng vẫn chỉ ở phía mình như trước.
- Android: bỏ tiếng vang, vang phòng, bộ chỉnh âm và âm lượng riêng trên máy gửi; điện thoại gửi âm thanh micro gốc (vẫn có noise gate) để không thêm độ trễ hay tải.
- PC: khung QR đổi tên thành Quét để kết nối, vì cả ứng dụng KaraokeLink và máy ảnh điện thoại (cho micro web) đều quét được.

### [id] Bahasa Indonesia

- Satu set kontrol: volume, bass/treble, reverb, dan bisu saluran mikrofon adalah satu pengaturan bersama, bisa diatur di perangkat utama dan di ponsel atau mikrofon web penyanyi; mengubah satu sisi menggerakkan sisi lain. Perangkat utama yang menentukan dan memproses semua suara; ponsel hanya mengirim permintaan pengaturan (sekitar 36 byte per detik saat diam), tanpa memengaruhi aliran audio.
- Membisukan di ponsel menampilkan Mikrofon mati di saluran perangkat utama; membisukan saluran di perangkat utama membisukan ponsel yang menampilkan Dibisukan oleh perangkat utama. Menyalakan di sisi mana pun menyalakan keduanya. Jika sisi lain masih versi lama, bisu tetap lokal seperti sebelumnya.
- Android: gema, reverb, ekualiser, dan volume milik pengirim dihapus; ponsel mengirim suara mikrofon asli (noise gate tetap ada) agar tidak menambah jeda atau beban.
- PC: panel QR kini bernama Pindai untuk terhubung, karena aplikasi KaraokeLink maupun kamera ponsel (untuk mikrofon web) bisa memindainya.

## [0.7.5] - 2026-12-01 21:16:39 +07:00

### [en] English

- Latency measurement rebuilt so it actually works: after tapping, you get 5 seconds to hold the phone near the speaker (Cancel works); 8 longer, louder test sweeps detect round trips up to 1 second (Bluetooth speakers included); Android and web microphone senders briefly bypass their gate and effects while measuring; failures say why (no signal, too quiet, too noisy). The old probe ran only about 3 seconds with 10 ms chirps that senders' noise gates removed, so it rarely succeeded.

### [th] ไทย

- วัดดีเลย์แบบใหม่ ใช้งานได้จริง: กดแล้วมีเวลา 5 วินาทีให้ถือมือถือไว้ใกล้ลำโพง (ยกเลิกได้) ใช้เสียงกวาดความถี่ที่ยาวและดังขึ้น 8 ครั้ง วัดได้ถึง 1 วินาที (รองรับลำโพง Bluetooth) เครื่องส่งเสียง Android และเว็บไมค์ปิดตัวตัดเสียงและเอฟเฟกต์ชั่วคราวระหว่างวัด ถ้าวัดไม่ได้บอกสาเหตุ (ไม่มีเสียง เบาเกินไป เสียงดังเกินไป) ตัววัดเดิมใช้เวลาแค่ราว 3 วินาที และเสียงทดสอบสั้นจนถูกตัดทิ้ง จึงแทบไม่เคยวัดได้

### [zh-CN] 简体中文

- 重新设计延迟测量，真正可用：点按后有 5 秒时间把手机拿到扬声器附近（可取消）；8 次更长、更响的测试扫频，可测最长 1 秒的往返延迟（支持蓝牙音箱）；测量时 Android 和网页麦克风发送设备会暂时绕过噪声门和效果；失败时说明原因（无信号、太小声、太吵）。旧方法只有约 3 秒，10 ms 的短音常被发送端的噪声门去掉，因此几乎无法测出。

### [vi] Tiếng Việt

- Làm lại tính năng đo độ trễ để dùng được thật: sau khi nhấn có 5 giây để đưa điện thoại lại gần loa (có thể hủy); 8 lần âm quét thử dài và to hơn đo được khứ hồi đến 1 giây (kể cả loa Bluetooth); thiết bị gửi Android và micro web tạm bỏ qua cổng chặn ồn và hiệu ứng khi đo; nếu thất bại sẽ cho biết lý do (không có tín hiệu, quá nhỏ, quá ồn). Cách cũ chỉ chạy khoảng 3 giây với tiếng chirp 10 ms bị cổng chặn ồn của thiết bị gửi cắt mất nên hầu như không đo được.

### [id] Bahasa Indonesia

- Pengukuran latensi dibangun ulang agar benar-benar berfungsi: setelah diketuk ada 5 detik untuk mendekatkan ponsel ke speaker (bisa dibatalkan); 8 sapuan uji yang lebih panjang dan keras mendeteksi pulang-pergi hingga 1 detik (termasuk speaker Bluetooth); pengirim Android dan mikrofon web sementara melewati gerbang derau dan efek saat mengukur; kegagalan disertai alasannya (tidak ada sinyal, terlalu pelan, terlalu bising). Cara lama hanya sekitar 3 detik dengan bunyi 10 ms yang dibuang gerbang derau pengirim, sehingga jarang berhasil.

## [0.7.4] - 2026-12-01 19:26:51 +07:00

### [en] English

- Pop & wind filter: microphone channels on the main device (Android and PC, including web microphones) soften p/b pops and breath noise by removing rumble and briefly ducking sudden low-frequency bursts, without changing the voice or adding delay, plus a safety soft clip. On by default; can be turned off in Channel settings.
- PC: Built-in Wi-Fi now picks its mode by itself: with internet it uses Windows Mobile hotspot (the laptop stays on its Wi-Fi while broadcasting its own, and phones also get internet), without internet Wi-Fi Direct. Choose 5 GHz (default) or 2.4 GHz. It shows On only once the network really broadcasts; if the adapter can't, it says so and offers the other mode.

### [th] ไทย

- กันลม/เสียงป๊อป: ช่องไมค์บนเครื่องหลัก (Android และ PC รวมเว็บไมค์) ลดเสียงพรึบพรับจากคำว่า พ/บ และเสียงลมหายใจ โดยตัดเสียงต่ำมากและกดเสียงต่ำที่พุ่งขึ้นทันทีชั่วครู่ เสียงร้องไม่เปลี่ยน ไม่เพิ่มดีเลย์ และมีตัวกันเสียงแตก เปิดเป็นค่าเริ่มต้น ปิดได้ในหน้า ตั้งค่าช่อง
- PC: Wi-Fi ในตัวเลือกโหมดเอง ถ้า PC ต่อเน็ตอยู่จะใช้ Mobile hotspot ของ Windows (โน้ตบุ๊กต่อ Wi-Fi บ้านและปล่อย Wi-Fi พร้อมกันได้ มือถือที่ต่อเข้ามาใช้เน็ตได้ด้วย) ถ้าไม่มีเน็ตใช้ Wi-Fi Direct เลือกคลื่น 5 GHz (ค่าเริ่มต้น) หรือ 2.4 GHz ได้ และขึ้น เปิดอยู่ ก็ต่อเมื่อปล่อย Wi-Fi ได้จริง ถ้าการ์ดไม่รองรับจะบอกและมีปุ่มสลับโหมด

### [zh-CN] 简体中文

- 防风/防喷麦：主设备（Android 和电脑，包括网页麦克风）的麦克风声道会减弱 p/b 喷麦声和呼吸声：去除低频隆隆声并短暂压低突然的低频冲击，不改变人声、不增加延迟，并带有防破音软削波。默认开启，可在“声道设置”中关闭。
- 电脑：内置 Wi-Fi 会自动选择模式：有网络时使用 Windows 移动热点（笔记本保持连接自己的 Wi-Fi 同时发射热点，手机也能上网），无网络时使用 Wi-Fi Direct。可选择 5 GHz（默认）或 2.4 GHz。只有在网络真正发射后才显示“已开启”；网卡不支持时会说明并提供切换模式按钮。

### [vi] Tiếng Việt

- Lọc gió/tiếng bụp: kênh micro trên thiết bị chính (Android và PC, cả micro web) giảm tiếng bụp p/b và tiếng thở bằng cách cắt tiếng ù thấp và hạ nhanh các cú dội âm trầm đột ngột, không đổi giọng, không thêm độ trễ, kèm chống vỡ tiếng. Mặc định bật; có thể tắt trong Cài đặt kênh.
- PC: Wi-Fi tích hợp tự chọn chế độ: có Internet thì dùng Điểm phát sóng di động của Windows (laptop vẫn kết nối Wi-Fi của mình trong khi phát Wi-Fi riêng, điện thoại cũng có Internet), không có Internet thì dùng Wi-Fi Direct. Chọn 5 GHz (mặc định) hoặc 2.4 GHz. Chỉ hiện Đang bật khi mạng thật sự phát; nếu card không hỗ trợ sẽ báo và có nút đổi chế độ.

### [id] Bahasa Indonesia

- Filter angin/letupan: saluran mikrofon di perangkat utama (Android dan PC, termasuk mikrofon web) meredam letupan p/b dan suara napas dengan membuang dengung rendah dan menekan sesaat lonjakan nada rendah tiba-tiba, tanpa mengubah suara atau menambah jeda, plus pengaman agar tidak pecah. Aktif bawaan; bisa dimatikan di Pengaturan saluran.
- PC: Wi-Fi bawaan kini memilih mode sendiri: dengan internet memakai Hotspot seluler Windows (laptop tetap tersambung ke Wi-Fi-nya sambil memancarkan Wi-Fi sendiri, dan ponsel juga dapat internet), tanpa internet memakai Wi-Fi Direct. Pilih 5 GHz (bawaan) atau 2.4 GHz. Status Aktif hanya muncul saat jaringan benar-benar memancar; jika adaptor tidak mampu, aplikasi memberi tahu dan menawarkan mode lain.

## [0.7.3] - 2026-12-01 18:01:15 +07:00

### [en] English

- PC: the installer adds a firewall rule so KaraokeLink receives phones on the PC's built-in Wi-Fi (192.168.137.x) even though Windows treats that network as Public; other public Wi-Fi stays blocked. Windows asks for permission once during installation; if declined, the app still offers to open the firewall settings.
- Android: fixed the QR scanner's camera preview showing sideways.

### [th] ไทย

- PC: ตัวติดตั้งเพิ่มกฎไฟร์วอลล์ให้ KaraokeLink รับเสียงจากมือถือใน Wi-Fi ในตัวของ PC (192.168.137.x) แม้ Windows นับวงนั้นเป็นเครือข่ายสาธารณะ Wi-Fi สาธารณะอื่นยังถูกบล็อกเหมือนเดิม Windows ขอสิทธิ์หนึ่งครั้งตอนติดตั้ง ถ้าไม่อนุญาต แอปยังมีปุ่มพาไปตั้งค่าไฟร์วอลล์
- Android: แก้ภาพกล้องตอนสแกน QR ที่แสดงตะแคง

### [zh-CN] 简体中文

- 电脑：安装程序会添加防火墙规则，让 KaraokeLink 接收连接电脑内置 Wi-Fi（192.168.137.x）的手机，即使 Windows 将其视为公用网络；其他公用 Wi-Fi 仍被阻止。安装时 Windows 会请求一次权限；若拒绝，应用仍可打开防火墙设置。
- Android：修复扫描二维码时相机画面横向显示的问题。

### [vi] Tiếng Việt

- PC: trình cài đặt thêm quy tắc tường lửa để KaraokeLink nhận điện thoại trên Wi-Fi tích hợp của PC (192.168.137.x) dù Windows coi mạng đó là Công cộng; Wi-Fi công cộng khác vẫn bị chặn. Windows hỏi quyền một lần khi cài; nếu từ chối, ứng dụng vẫn có nút mở cài đặt tường lửa.
- Android: sửa lỗi hình máy ảnh khi quét mã QR bị xoay ngang.

### [id] Bahasa Indonesia

- PC: penginstal menambahkan aturan firewall agar KaraokeLink menerima ponsel di Wi-Fi bawaan PC (192.168.137.x) walaupun Windows menganggapnya jaringan Publik; Wi-Fi publik lain tetap diblokir. Windows meminta izin sekali saat instalasi; jika ditolak, aplikasi tetap bisa membuka pengaturan firewall.
- Android: memperbaiki pratinjau kamera pemindai QR yang tampil miring.

## [0.7.2] - 2026-12-01 17:34:03 +07:00

### [en] English

- Built-in Wi-Fi: the main device can create its own Wi-Fi so senders connect directly instead of through a distant router, with a Share internet switch (off by default). PC: custom name and password with a Wi-Fi QR; without internet sharing it uses Wi-Fi Direct and works with no internet at all, with sharing it uses Windows Mobile hotspot. Android: without sharing the app creates its own Wi-Fi as before; with sharing it opens the phone's hotspot settings and detects the hotspot by itself.
- Android: senders on a Wi-Fi without internet always send audio over that Wi-Fi while music apps keep using mobile data, and the main device's IP and QR now update when Wi-Fi changes.
- Developer docs (architecture, protocol, testing, latency) rewritten in English to match the current system. No app changes.

### [th] ไทย

- Wi-Fi ในตัว: เครื่องหลักสร้าง Wi-Fi ของตัวเองให้เครื่องส่งเสียงต่อตรงได้ ไม่ต้องพึ่งเราเตอร์ที่อยู่ไกล มีสวิตช์ แชร์อินเทอร์เน็ต (ปิดเป็นค่าเริ่มต้น) PC: ตั้งชื่อและรหัสเองได้ พร้อม QR Wi-Fi ถ้าไม่แชร์เน็ตใช้ Wi-Fi Direct ได้แม้ไม่มีเน็ต ถ้าแชร์เน็ตใช้ Mobile hotspot ของ Windows Android: ถ้าไม่แชร์เน็ตแอปสร้าง Wi-Fi ให้เองเหมือนเดิม ถ้าแชร์เน็ตแอปพาไปเปิดฮอตสปอตของมือถือแล้วตรวจเจอเอง
- Android: เครื่องส่งเสียงที่ต่อ Wi-Fi ไม่มีเน็ต ส่งเสียงผ่าน Wi-Fi ในวงเสมอ ส่วนแอปเพลงยังใช้เน็ตมือถือได้ และ IP กับ QR บนเครื่องหลักอัปเดตเองเมื่อเปลี่ยน Wi-Fi
- เอกสารสำหรับนักพัฒนา (สถาปัตยกรรม โปรโตคอล การทดสอบ และดีเลย์) เขียนใหม่เป็นภาษาอังกฤษให้ตรงกับระบบปัจจุบัน แอปไม่มีการเปลี่ยนแปลง

### [zh-CN] 简体中文

- 内置 Wi-Fi：主设备可创建自己的 Wi-Fi，让发送设备直接连接，不必经过远处的路由器，并提供“共享互联网”开关（默认关闭）。电脑：可自定义名称和密码并显示 Wi-Fi 二维码；不共享时使用 Wi-Fi Direct，即使没有网络也能用；共享时使用 Windows 移动热点。Android：不共享时应用照旧自行创建 Wi-Fi；共享时打开手机热点设置并自动检测。
- Android：连接无互联网 Wi-Fi 的发送设备始终通过该 Wi-Fi 传送声音，音乐应用仍使用移动数据；主设备的 IP 和二维码会在 Wi-Fi 变化时自动更新。
- 开发者文档（架构、协议、测试、延迟）已用英文重写，与当前系统一致。应用本身无变化。

### [vi] Tiếng Việt

- Wi-Fi tích hợp: thiết bị chính có thể tự phát Wi-Fi để thiết bị gửi kết nối trực tiếp thay vì qua bộ định tuyến ở xa, kèm công tắc Chia sẻ Internet (mặc định tắt). PC: tự đặt tên và mật khẩu, có mã QR Wi-Fi; không chia sẻ thì dùng Wi-Fi Direct, chạy được cả khi không có Internet; có chia sẻ thì dùng Điểm phát sóng di động của Windows. Android: không chia sẻ thì ứng dụng tự tạo Wi-Fi như trước; có chia sẻ thì mở cài đặt điểm phát sóng của điện thoại và tự nhận ra.
- Android: thiết bị gửi kết nối Wi-Fi không có Internet luôn gửi âm thanh qua Wi-Fi đó trong khi ứng dụng nhạc vẫn dùng dữ liệu di động; IP và mã QR của thiết bị chính tự cập nhật khi đổi Wi-Fi.
- Tài liệu cho nhà phát triển (kiến trúc, giao thức, kiểm thử, độ trễ) được viết lại bằng tiếng Anh cho khớp với hệ thống hiện tại. Ứng dụng không thay đổi.

### [id] Bahasa Indonesia

- Wi-Fi bawaan: perangkat utama bisa membuat Wi-Fi sendiri agar pengirim terhubung langsung, bukan lewat router yang jauh, dengan sakelar Bagikan internet (bawaan mati). PC: nama dan kata sandi bisa diatur dengan kode QR Wi-Fi; tanpa berbagi memakai Wi-Fi Direct dan tetap jalan tanpa internet, dengan berbagi memakai Hotspot seluler Windows. Android: tanpa berbagi aplikasi membuat Wi-Fi sendiri seperti sebelumnya; dengan berbagi aplikasi membuka pengaturan hotspot ponsel dan mendeteksinya sendiri.
- Android: pengirim di Wi-Fi tanpa internet selalu mengirim suara lewat Wi-Fi itu sementara aplikasi musik tetap memakai data seluler, dan IP serta QR perangkat utama kini diperbarui saat Wi-Fi berubah.
- Dokumen pengembang (arsitektur, protokol, pengujian, latensi) ditulis ulang dalam bahasa Inggris agar sesuai dengan sistem saat ini. Tidak ada perubahan aplikasi.

## [0.7.1] - 2026-12-01 16:30:16 +07:00

### [en] English

- Per-channel buffer mode: Channel settings on the main device (Android and PC) offer Buffer: Auto / Low latency / Stable. Auto gives music channels Stable (80 ms minimum), so music no longer drops out when Wi-Fi hiccups, while microphone channels keep following the Low latency switch. The mode is remembered per device, separately for microphone and music.

### [th] ไทย

- โหมดบัฟเฟอร์รายช่อง: ในหน้า ตั้งค่าช่อง บนเครื่องหลัก (Android และ PC) เลือก บัฟเฟอร์ ได้ อัตโนมัติ / หน่วงต่ำ / เสถียร แบบอัตโนมัติให้ช่องเพลงใช้ เสถียร (บัฟเฟอร์ขั้นต่ำ 80 ms) เพลงจึงไม่ขาดตอนเมื่อ Wi-Fi กระตุก ส่วนช่องไมค์ยังทำตามสวิตช์โหมดหน่วงต่ำเหมือนเดิม เครื่องหลักจำโหมดของแต่ละเครื่องแยกตอนเป็นไมค์และตอนเป็นเพลง

### [zh-CN] 简体中文

- 按声道的缓冲模式：主设备（Android 和电脑）的“声道设置”中可选择“缓冲：自动 / 低延迟 / 稳定”。自动模式下音乐声道使用“稳定”（最少 80 ms），Wi-Fi 波动时音乐不再断续；麦克风声道仍跟随低延迟开关。每台设备的模式会被记住，麦克风和音乐分开保存。

### [vi] Tiếng Việt

- Chế độ bộ đệm theo kênh: Cài đặt kênh trên thiết bị chính (Android và PC) có Bộ đệm: Tự động / Độ trễ thấp / Ổn định. Tự động cho kênh nhạc dùng Ổn định (tối thiểu 80 ms) nên nhạc không còn bị ngắt khi Wi-Fi chập chờn; kênh micro vẫn theo công tắc Độ trễ thấp. Chế độ được nhớ theo từng thiết bị, riêng cho micro và nhạc.

### [id] Bahasa Indonesia

- Mode buffer per saluran: Pengaturan saluran di perangkat utama (Android dan PC) menyediakan Buffer: Otomatis / Latensi rendah / Stabil. Otomatis memberi saluran musik mode Stabil (minimum 80 ms) sehingga musik tidak lagi terputus saat Wi-Fi tersendat, sementara saluran mikrofon tetap mengikuti sakelar Latensi rendah. Mode diingat per perangkat, terpisah untuk mikrofon dan musik.

## [0.7.0] - 2026-12-01 15:23:43 +07:00

### [en] English

- Key change: music channels on the main device (Android and PC) can be moved up or down ±6 semitones in Channel settings without changing the tempo. A shifted channel gets about 20–35 ms of extra delay; microphone channels are not affected. The key is remembered per device.
- Recording: a Record button next to master volume on the main device saves everything that goes to the speaker as an M4A file and shows the elapsed time. The PC saves to Music\KaraokeLink (with Open folder), Android 10+ to Music/KaraokeLink and Android 9 to the app's own folder. It stops and saves by itself when storage is nearly full.
- Android: scan a QR code to connect. A sender taps Scan QR code and scans the QR on the Android main device's Connect tab or the PC's web microphone QR, and connects at once. The camera permission is asked only when scanning; codes are read on the phone and images never leave it.

### [th] ไทย

- เปลี่ยนคีย์เพลง: ช่องเพลงบนเครื่องหลัก (Android และ PC) ปรับคีย์ขึ้น/ลงได้ ±6 ครึ่งเสียงในหน้า ตั้งค่าช่อง โดยความเร็วเพลงไม่เปลี่ยน ช่องที่เปลี่ยนคีย์ช้าลงราว 20–35 ms ส่วนช่องไมค์ไม่ได้รับผลกระทบ เครื่องหลักจำคีย์ของแต่ละเครื่องไว้
- อัดเสียง: ปุ่ม อัดเสียง ข้างความดังรวมบนเครื่องหลัก บันทึกเสียงที่ออกลำโพงทั้งหมดเป็นไฟล์ M4A แสดงเวลาที่อัด PC เก็บใน Music\KaraokeLink (มีปุ่มเปิดโฟลเดอร์) Android 10 ขึ้นไปเก็บใน Music/KaraokeLink ส่วน Android 9 เก็บในโฟลเดอร์ของแอป ถ้าพื้นที่ใกล้เต็มจะหยุดและบันทึกไฟล์ให้เอง
- Android: สแกน QR เพื่อเชื่อมต่อ เครื่องส่งเสียงกด สแกน QR แล้วสแกน QR ในแท็บ เชื่อมต่อ ของเครื่องหลัก Android หรือ QR เว็บไมค์บน PC ก็เชื่อมต่อได้ทันที ขอสิทธิ์กล้องเฉพาะตอนสแกน อ่าน QR ในเครื่อง ไม่ส่งภาพออกไปไหน

### [zh-CN] 简体中文

- 变调：主设备（Android 和电脑）上的音乐声道可在“声道设置”中升降 ±6 个半音，速度不变。变调的声道会多出约 20–35 ms 延迟，麦克风声道不受影响。每台设备的音调会被记住。
- 录音：主设备的总音量旁新增“录音”按钮，把扬声器播放的全部声音保存为 M4A 文件并显示录音时长。电脑保存在 Music\KaraokeLink（可打开文件夹），Android 10 及以上保存在 Music/KaraokeLink，Android 9 保存在应用自己的文件夹。存储空间快满时会自动停止并保存。
- Android：扫码连接。发送设备点按“扫描二维码”，扫描 Android 主设备“连接”页中的二维码或电脑上的网页麦克风二维码，即可立即连接。仅在扫描时请求相机权限，二维码在手机上识别，图像不会离开手机。

### [vi] Tiếng Việt

- Đổi tông: kênh nhạc trên thiết bị chính (Android và PC) có thể nâng/hạ ±6 nửa cung trong Cài đặt kênh mà không đổi tốc độ. Kênh đổi tông trễ thêm khoảng 20–35 ms; kênh micro không bị ảnh hưởng. Tông được nhớ theo từng thiết bị.
- Ghi âm: nút Ghi âm cạnh âm lượng tổng trên thiết bị chính lưu toàn bộ âm thanh ra loa thành tệp M4A và hiển thị thời gian. PC lưu vào Music\KaraokeLink (có nút mở thư mục), Android 10+ vào Music/KaraokeLink, Android 9 vào thư mục riêng của ứng dụng. Tự dừng và lưu khi bộ nhớ gần đầy.
- Android: quét mã QR để kết nối. Thiết bị gửi nhấn Quét mã QR rồi quét mã QR ở thẻ Kết nối của thiết bị chính Android hoặc mã QR micro web trên PC là kết nối ngay. Chỉ xin quyền máy ảnh khi quét; mã được đọc trên điện thoại và hình ảnh không rời khỏi máy.

### [id] Bahasa Indonesia

- Ganti kunci nada: saluran musik di perangkat utama (Android dan PC) bisa dinaikkan/diturunkan ±6 semitone di Pengaturan saluran tanpa mengubah tempo. Saluran yang digeser mendapat tambahan jeda sekitar 20–35 ms; saluran mikrofon tidak terpengaruh. Kunci nada diingat per perangkat.
- Rekam: tombol Rekam di samping volume utama pada perangkat utama menyimpan semua suara ke speaker sebagai file M4A dan menampilkan durasinya. PC menyimpan ke Music\KaraokeLink (dengan Buka folder), Android 10+ ke Music/KaraokeLink, dan Android 9 ke folder aplikasi sendiri. Berhenti dan menyimpan sendiri saat penyimpanan hampir penuh.
- Android: pindai kode QR untuk terhubung. Pengirim mengetuk Pindai kode QR lalu memindai QR di tab Hubungkan perangkat utama Android atau QR mikrofon web di PC, dan langsung terhubung. Izin kamera hanya diminta saat memindai; kode dibaca di ponsel dan gambar tidak pernah keluar dari ponsel.

## [0.6.3] - 2026-12-01 13:16:12 +07:00

### [en] English

- Support the developer in About now opens the Support KaraokeLink page with USDT (BEP20, TRC20) instead of Ko-fi. KaraokeLink stays free.

### [th] ไทย

- ปุ่ม สนับสนุนผู้พัฒนา ในหน้าเกี่ยวกับ เปิดหน้า สนับสนุน KaraokeLink ที่มีช่องทางบริจาค USDT (BEP20, TRC20) แทน Ko-fi KaraokeLink ยังใช้ฟรีเหมือนเดิม

### [zh-CN] 简体中文

- “关于”中的“支持开发者”现在打开 支持 KaraokeLink 页面（USDT：BEP20、TRC20），不再使用 Ko-fi。KaraokeLink 仍然免费。

### [vi] Tiếng Việt

- Nút Ủng hộ nhà phát triển trong Giới thiệu nay mở trang Ủng hộ KaraokeLink với USDT (BEP20, TRC20) thay cho Ko-fi. KaraokeLink vẫn miễn phí.

### [id] Bahasa Indonesia

- Dukung pengembang di Tentang kini membuka halaman Dukung KaraokeLink dengan USDT (BEP20, TRC20), bukan Ko-fi. KaraokeLink tetap gratis.

## [0.6.2] - 2026-12-01 00:57:31 +07:00

### [en] English

- Support the developer button in About in the Android app, PC app and web microphone; it opens the developer's Ko-fi page (the README also lists USDT). KaraokeLink stays free.

### [th] ไทย

- เพิ่มปุ่ม สนับสนุนผู้พัฒนา ในหน้าเกี่ยวกับของแอป Android โปรแกรม PC และเว็บไมค์ เปิดหน้า Ko-fi ของผู้พัฒนา (README มีช่องทาง USDT ด้วย) KaraokeLink ยังใช้ฟรีเหมือนเดิม

### [zh-CN] 简体中文

- Android 应用、电脑程序和网页麦克风的“关于”中新增“支持开发者”按钮，打开开发者的 Ko-fi 页面（README 中也列出了 USDT）。KaraokeLink 仍然免费。

### [vi] Tiếng Việt

- Thêm nút Ủng hộ nhà phát triển trong Giới thiệu của ứng dụng Android, ứng dụng PC và micro web; nút mở trang Ko-fi của nhà phát triển (README cũng có USDT). KaraokeLink vẫn miễn phí.

### [id] Bahasa Indonesia

- Tombol Dukung pengembang di Tentang pada aplikasi Android, aplikasi PC, dan mikrofon web; membuka halaman Ko-fi pengembang (README juga mencantumkan USDT). KaraokeLink tetap gratis.

## [0.6.1] - 2026-12-01 00:35:00 +07:00

### [en] English

- Version history in the apps is now split by version (0.6.0, 0.5.x, 0.4.x), and each release's notes list only what is new in it.

### [th] ไทย

- ประวัติเวอร์ชันในแอปและบันทึกรุ่นแยกตามเวอร์ชันแล้ว (0.6.0, 0.5.x, 0.4.x) บันทึกรุ่นแต่ละครั้งแสดงเฉพาะสิ่งที่ใหม่ในรุ่นนั้น

### [zh-CN] 简体中文

- 应用内的版本历史现按版本分开（0.6.0、0.5.x、0.4.x），每次发行说明只列出该版本的新内容。

### [vi] Tiếng Việt

- Lịch sử phiên bản trong ứng dụng nay được tách theo phiên bản (0.6.0, 0.5.x, 0.4.x), và ghi chú mỗi bản phát hành chỉ liệt kê nội dung mới của bản đó.

### [id] Bahasa Indonesia

- Riwayat versi di aplikasi kini dipisah per versi (0.6.0, 0.5.x, 0.4.x), dan catatan setiap rilis hanya mencantumkan yang baru di rilis itu.

## [0.6.0] - 2026-12-01 00:14:51 +07:00

### [en] English

- Channel settings on the main device (Android and PC): give a channel its own name, adjust bass and treble ±12 dB and reverb (one shared reverb, each channel chooses how much it sends). Works for microphone, music and web microphone channels, with Reset channel.
- Remove vocals for stereo music channels: strongly reduces vocals in the centre of the song while keeping the bass. On/off per channel.
- Measure latency on microphone channels: the main device plays a test sound from the speaker for about 3 s, the channel's microphone picks it up, and the real round-trip delay is shown in ms. The channel is muted while measuring.
- Sender names: senders send their name, which appears on their channel, and can change it in the Android app or the web microphone. The main device remembers name, volume, bass/treble, reverb and vocal removal for up to 64 devices and restores them on the next connection; Forget this device clears them.
- 8 more languages in the Android app, PC app and web microphone (13 in total): Russian, Japanese, Korean, Spanish, Portuguese (Brazil), French, German and Hindi. Version history and release notes show English in the new languages.

### [th] ไทย

- ตั้งค่าช่อง บนเครื่องหลัก (Android และ PC): ตั้งชื่อช่องเอง ปรับเสียงทุ้มและเสียงแหลม ±12 dB และเสียงก้อง (เสียงก้องหนึ่งชุดใช้ร่วมกัน แต่ละช่องเลือกปริมาณที่ส่งเข้าได้) ใช้ได้ทั้งช่องไมค์ ช่องเพลง และเว็บไมค์ มีปุ่ม รีเซ็ตช่อง
- ตัดเสียงร้อง สำหรับช่องเพลงสเตอริโอ: ลดเสียงร้องที่อยู่ตรงกลางเพลงลงมาก แต่เก็บเสียงเบสไว้ เปิด/ปิดแยกทีละช่องได้
- วัดดีเลย์ ที่ช่องไมค์: เครื่องหลักเปิดเสียงทดสอบออกลำโพงราว 3 วินาที ไมค์ของช่องนั้นรับเสียงกลับมา แล้วแสดงดีเลย์จริงทั้งรอบเป็น ms ระหว่างวัด ช่องนั้นจะถูกปิดเสียงชั่วคราว
- ชื่อเครื่องส่งเสียง: เครื่องส่งเสียงส่งชื่อมาแสดงบนช่องให้อัตโนมัติ เปลี่ยนชื่อตัวเองได้ทั้งในแอป Android และเว็บไมค์ เครื่องหลักจำชื่อ ความดัง ทุ้ม/แหลม เสียงก้อง และตัดเสียงร้อง ของแต่ละเครื่องได้สูงสุด 64 เครื่อง ต่อเข้ามาครั้งหน้าได้ค่าเดิมทันที และกด ลืมเครื่องนี้ ได้
- เพิ่ม 8 ภาษาในแอป Android โปรแกรม PC และเว็บไมค์ (รวม 13 ภาษา): รัสเซีย ญี่ปุ่น เกาหลี สเปน โปรตุเกส (บราซิล) ฝรั่งเศส เยอรมัน และฮินดี ประวัติเวอร์ชันและบันทึกรุ่นในภาษาใหม่แสดงเป็นภาษาอังกฤษ

### [zh-CN] 简体中文

- 主设备上的声道设置（Android 和 PC）：可自定义声道名称，调节低音和高音 ±12 dB 以及混响（共用一套混响，每个声道可选择发送量）。适用于麦克风、音乐和网页麦克风声道，并提供“重置声道”。
- 立体声音乐声道可“去除人声”：大幅减弱歌曲中间的人声，同时保留低音。每个声道可单独开关。
- 麦克风声道可“测量延迟”：主设备从扬声器播放约 3 秒测试音，由该声道的麦克风收音，显示真实往返延迟（ms）。测量期间该声道暂时静音。
- 发送设备名称：发送设备会自动把名称显示在声道上，可在 Android 应用或网页麦克风中修改。主设备最多记住 64 台设备的名称、音量、低音/高音、混响和去除人声设置，下次连接时立即恢复，也可“忘记此设备”。
- Android 应用、电脑程序和网页麦克风新增 8 种语言（共 13 种）：俄语、日语、韩语、西班牙语、葡萄牙语（巴西）、法语、德语和印地语。新语言中的版本历史和发行说明显示英语。

### [vi] Tiếng Việt

- Cài đặt kênh trên thiết bị chính (Android và PC): đặt tên riêng cho kênh, chỉnh âm trầm và âm cao ±12 dB và vang (một bộ vang dùng chung, mỗi kênh chọn mức gửi vào). Dùng cho kênh micro, nhạc và micro web, có nút Đặt lại kênh.
- Loại bỏ giọng hát cho kênh nhạc stereo: giảm mạnh giọng hát ở giữa bài nhưng giữ âm trầm. Bật/tắt riêng từng kênh.
- Đo độ trễ trên kênh micro: thiết bị chính phát âm thanh thử ra loa khoảng 3 giây, micro của kênh đó thu lại và hiển thị độ trễ khứ hồi thực tế bằng ms. Kênh bị tắt tiếng trong lúc đo.
- Tên thiết bị gửi: thiết bị gửi tự gửi tên để hiện trên kênh và có thể đổi tên trong ứng dụng Android hoặc micro web. Thiết bị chính nhớ tên, âm lượng, trầm/cao, vang và loại bỏ giọng hát của tối đa 64 thiết bị, khôi phục ngay ở lần kết nối sau; có nút Quên thiết bị này.
- Thêm 8 ngôn ngữ cho ứng dụng Android, ứng dụng PC và micro web (tổng 13): tiếng Nga, Nhật, Hàn, Tây Ban Nha, Bồ Đào Nha (Brazil), Pháp, Đức và Hindi. Lịch sử phiên bản và ghi chú phát hành hiển thị tiếng Anh ở các ngôn ngữ mới.

### [id] Bahasa Indonesia

- Pengaturan saluran di perangkat utama (Android dan PC): beri nama sendiri untuk saluran, atur bass dan treble ±12 dB serta reverb (satu reverb bersama, tiap saluran memilih seberapa banyak yang dikirim). Berlaku untuk saluran mikrofon, musik, dan mikrofon web, dengan Reset saluran.
- Hapus vokal untuk saluran musik stereo: sangat mengurangi vokal di tengah lagu sambil tetap menjaga bass. Aktif/nonaktif per saluran.
- Ukur latensi pada saluran mikrofon: perangkat utama memutar suara uji dari speaker sekitar 3 detik, mikrofon saluran itu menangkapnya, lalu jeda pulang-pergi sebenarnya ditampilkan dalam ms. Saluran dibisukan selama pengukuran.
- Nama pengirim: pengirim mengirim namanya yang tampil di salurannya dan bisa mengubahnya di aplikasi Android atau mikrofon web. Perangkat utama mengingat nama, volume, bass/treble, reverb, dan hapus vokal hingga 64 perangkat dan langsung memulihkannya saat terhubung lagi; Lupakan perangkat ini menghapusnya.
- 8 bahasa baru di aplikasi Android, aplikasi PC, dan mikrofon web (total 13): Rusia, Jepang, Korea, Spanyol, Portugis (Brasil), Prancis, Jerman, dan Hindi. Riwayat versi dan catatan rilis ditampilkan dalam bahasa Inggris pada bahasa baru.

## [0.5.x] - 2026-11-30 20:24:55 +07:00 – 2026-11-30 23:41:15 +07:00

### [en] English

- Android: in-app updates. The app checks GitHub for a new release at most twice a day (or with Check for updates in About KaraokeLink), shows an Update banner on the start screen, downloads the APK, checks its SHA-256 and that it is signed with the same certificate as the installed app, then hands it to Android's installer. Nothing is shown while acting as main device or sender.
- PC: in-app updates. The installed version checks for a new release shortly after launch and every 24 hours (or with Check for updates in About & help) and shows an Update button that downloads with progress, verifies the signature, installs and restarts the app. Receiving audio stops for a moment and senders reconnect by themselves. The portable EXE shows a link to the download page instead. The first version with in-app updates has to be installed manually once.
- Music & instruments is now sent in stereo to main devices on this version (about twice a microphone's Wi-Fi use; a 0.5.0 main device still gets mono), and Silence this phone while sending (on by default) sets the sender's media volume to 0 after checking that the music still reaches the main device. Phones that also mute the captured audio get their volume back and a tip to use earphones; the volume is always restored when sending stops.
- New roles: the Main device is an Android phone or Windows PC connected to the speaker that mixes up to 8 channels; a Sender sends one channel, either Microphone or Music & instruments. Microphones, music and web microphones share the 8 channels.
- Android: completely redesigned app (Jetpack Compose, dark theme). The start screen offers Use as main device or Use as sender. The main device is a mixer with a level meter, 0–200% volume and mute per channel, plus master volume, Low latency mode, a Connect tab (IP address, main device Wi-Fi and Wi-Fi QR code) and a Settings tab.
- Android: the Music & instruments sender sends audio from other apps on the phone, such as a music or piano app (Android 10+, asks to share the screen on every connection, uses only the audio, some apps block capture). It needs a 0.5 main device; with a 0.4 main device the app asks you to update it.
- Android: removed the web music player, YouTube search, full screen and touch lock; play music from a Music & instruments sender or an app on the PC instead. Mute mic / Mute music pauses the sound while staying connected, and Disconnect is separate.
- PC: redesigned interface (React and shadcn) built around an 8-channel mixer. Each channel card shows its kind (Microphone or Music & instruments) and source (Android or Browser) with its own 0–200% volume and mute, plus master volume, an All sound switch that mutes every channel without disconnecting, and a Receive audio switch. The in-app music box is gone; play music from any app on the PC.
- PC: Low-latency mode is on by default, each channel shows its approximate buffer, the web microphone QR code is shown in full, and opening the app again brings the running window to the front.
- Web microphone: redesigned page; on Android Chrome the voice is read straight from the microphone so it reaches the PC sooner, and a Diagnostics section sits at the bottom. It is still a microphone sender for a PC main device (iPhone pairs through the encrypted relay as before).
- Every platform shares the same dark theme and the new monochrome logo. Update the main device and every sender to the same version.

### [th] ไทย

- Android: อัปเดตในแอป ตรวจหารุ่นใหม่จาก GitHub วันละไม่เกิน 2 ครั้ง (หรือกด ตรวจหาอัปเดต ใน เกี่ยวกับ KaraokeLink) แสดงแถบ อัปเดต ในหน้าแรก ดาวน์โหลด APK ตรวจ SHA-256 และใบรับรองการเซ็นว่าตรงกับแอปที่ติดตั้ง แล้วส่งให้ตัวติดตั้งของ Android ไม่แสดงระหว่างเป็นเครื่องหลักหรือกำลังส่งเสียง
- PC: อัปเดตในโปรแกรม เวอร์ชันที่ติดตั้งด้วยตัวติดตั้งจะตรวจหารุ่นใหม่เองหลังเปิดโปรแกรมและทุก 24 ชั่วโมง (หรือกด ตรวจหาอัปเดต ใน เกี่ยวกับและวิธีใช้) แล้วแสดงปุ่ม อัปเดต ที่ดาวน์โหลดพร้อมแสดงความคืบหน้า ตรวจลายเซ็น ติดตั้ง และเปิดโปรแกรมใหม่ให้ การรับเสียงหยุดชั่วครู่และเครื่องส่งเสียงจะเชื่อมต่อกลับเอง EXE ที่เปิดใช้ทันทีจะแสดงลิงก์ไปหน้าดาวน์โหลดแทน รุ่นแรกที่มีการอัปเดตในโปรแกรมต้องติดตั้งเองหนึ่งครั้ง
- เพลง/เครื่องดนตรี ส่งแบบสเตอริโอไปยังเครื่องหลักรุ่นนี้ (ใช้ Wi-Fi ราว 2 เท่าของไมค์ เครื่องหลัก 0.5.0 ยังรับแบบโมโน) และมีสวิตช์ ปิดเสียงลำโพงเครื่องนี้ขณะส่ง (เปิดเป็นค่าเริ่มต้น) ที่ตั้งเสียงเครื่องส่งเป็น 0 หลังตรวจว่าเพลงยังส่งถึงเครื่องหลัก ถ้าเครื่องนั้นปิดเสียงที่จับได้ไปด้วยจะคืนระดับเสียงและแนะนำให้ใช้หูฟัง ระดับเสียงเดิมกลับมาเสมอเมื่อหยุดส่ง
- บทบาทใหม่: เครื่องหลัก คือมือถือ Android หรือ PC Windows ที่ต่อลำโพงและผสมเสียงได้สูงสุด 8 ช่อง ส่วน เครื่องส่งเสียง ส่งเสียงหนึ่งช่องเป็น ไมค์ หรือ เพลง/เครื่องดนตรี ไมค์ เพลง และเว็บไมค์ใช้ 8 ช่องร่วมกัน
- Android: ออกแบบแอปใหม่ทั้งหมด (Jetpack Compose ธีมมืด) หน้าแรกเลือก ใช้เป็นเครื่องหลัก หรือ ใช้เป็นเครื่องส่งเสียง เครื่องหลักเป็นมิกเซอร์ แต่ละช่องมีมาตรวัดเสียง ปรับความดัง 0–200% และปิดเสียงแยกได้ พร้อมความดังรวม โหมดหน่วงต่ำ แท็บ เชื่อมต่อ (IP, Wi-Fi ของเครื่องหลัก และ QR Wi-Fi) และแท็บ ตั้งค่า
- Android: เครื่องส่งเสียงแบบ เพลง/เครื่องดนตรี ส่งเสียงจากแอปอื่นในมือถือ เช่น แอปเพลงหรือแอปเปียโน (Android 10 ขึ้นไป ต้องอนุญาตแชร์หน้าจอทุกครั้งที่เชื่อมต่อ ใช้เฉพาะเสียง บางแอปไม่อนุญาตให้จับเสียง) เครื่องหลักต้องเป็น 0.5 ขึ้นไป ถ้าเป็น 0.4 แอปจะแจ้งให้อัปเดตเครื่องหลัก
- Android: เอาเครื่องเล่นเพลงบนเว็บ การค้นหา YouTube เต็มจอ และล็อกการสัมผัสออก ให้เปิดเพลงจากเครื่องส่งเสียงแบบ เพลง/เครื่องดนตรี หรือจากแอปบน PC แทน ปุ่มปิดเสียงไมค์/เพลงพักเสียงโดยยังเชื่อมต่ออยู่ และ ตัดการเชื่อมต่อ แยกต่างหาก
- PC: ออกแบบหน้าจอใหม่ (React และ shadcn) เป็นมิกเซอร์ 8 ช่อง การ์ดแต่ละช่องแสดงชนิด (ไมค์ หรือ เพลง/เครื่องดนตรี) และที่มา (Android หรือ เบราว์เซอร์) ปรับระดับเสียง 0–200% และปิดเสียงแยกได้ มีระดับเสียงรวม สวิตช์ เสียงทั้งหมด ที่ปิดเสียงทุกช่องโดยไม่ตัดการเชื่อมต่อ และสวิตช์ เปิดรับเสียง เอาช่องเปิดเพลงในแอปออก เปิดเพลงจากแอปใดก็ได้บน PC แทน
- PC: โหมดหน่วงต่ำเปิดเป็นค่าเริ่มต้น แต่ละช่องแสดงบัฟเฟอร์โดยประมาณ แสดง QR เว็บไมค์ครบทั้งรูป และเปิดโปรแกรมซ้ำจะเรียกหน้าต่างเดิมขึ้นมาแทนการเปิดซ้อน
- เว็บไมค์: ออกแบบหน้าใหม่ บน Chrome Android รับเสียงตรงจากไมโครโฟน เสียงถึง PC เร็วขึ้น และมีหัวข้อ ข้อมูลวินิจฉัย ท้ายหน้า ยังเป็นเครื่องส่งเสียงแบบไมค์สำหรับเครื่องหลัก PC (iPhone จับคู่ผ่านรีเลย์ที่เข้ารหัสเหมือนเดิม)
- ทุกแพลตฟอร์มใช้ธีมมืดแบบเดียวกันและโลโก้ขาวดำใหม่ อัปเดตเครื่องหลักและเครื่องส่งเสียงทุกเครื่องให้เป็นเวอร์ชันเดียวกัน

### [zh-CN] 简体中文

- Android：应用内更新。每天最多两次从 GitHub 检查新版本（也可在 关于 KaraokeLink 中点 检查更新），在首页显示 更新 横幅，下载 APK 后校验 SHA-256 以及签名证书与已安装应用一致，再交给 Android 安装程序。作为主设备或发送设备运行时不会显示。
- 电脑：应用内更新。用安装程序安装的版本会在启动后不久以及每 24 小时检查新版本（也可在 关于和帮助 中点 检查更新），并显示 更新 按钮：下载时显示进度，验证签名后安装并重新启动应用。接收音频会短暂停止，发送设备会自动重新连接。免安装的 EXE 则显示下载页面链接。第一个支持应用内更新的版本需要手动安装一次。
- 音乐/乐器 现以立体声发送到本版本的主设备（Wi-Fi 用量约为麦克风的 2 倍；0.5.0 主设备仍接收单声道），并新增 发送时让本机静音（默认开启）：确认音乐仍能送到主设备后，把发送设备的媒体音量设为 0。若手机连采集到的声音也一起静音，会恢复音量并建议使用耳机；停止发送时总会恢复原音量。
- 新角色：主设备 是连接音箱的 Android 手机或 Windows 电脑，最多混合 8 个声道；发送设备 发送一个声道，可以是 麦克风 或 音乐/乐器。麦克风、音乐和网页麦克风共用 8 个声道。
- Android：全新设计的应用（Jetpack Compose 深色主题）。首页可选择 用作主设备 或 用作发送设备。主设备是混音器，每个声道有电平表、0–200% 音量和静音，并提供总音量、低延迟模式、连接 页（IP、主设备 Wi-Fi 和 Wi-Fi 二维码）以及 设置 页。
- Android：音乐/乐器 发送设备会发送手机上其他应用的声音，例如音乐或钢琴应用（Android 10+，每次连接都需允许共享屏幕，只使用音频，部分应用禁止采集）。主设备需为 0.5 或更高版本；若主设备是 0.4，应用会提示更新主设备。
- Android：移除了网页音乐播放器、YouTube 搜索、全屏和触控锁定，请改用 音乐/乐器 发送设备或电脑上的应用播放音乐。麦克风静音/音乐静音 只暂停声音并保持连接，断开连接 为单独按钮。
- 电脑端：全新界面（React 和 shadcn），以 8 声道混音器为中心。每个声道卡片显示类型（麦克风 或 音乐/乐器）和来源（Android 或 浏览器），可单独调节 0–200% 音量和静音；另有总音量、可在不断开连接的情况下静音所有声道的 全部声音 开关，以及 接收音频 开关。移除了应用内的音乐输入框，请用电脑上的任意应用播放音乐。
- 电脑端：低延迟模式默认开启，每个声道显示大致缓冲，网页麦克风二维码完整显示，再次打开程序会把正在运行的窗口调到前面。
- 网页麦克风：重新设计页面；在 Android Chrome 上直接从麦克风读取声音，更快到达电脑，页面底部新增 诊断信息。它仍是配合电脑主设备使用的麦克风发送设备（iPhone 仍通过加密中继配对）。
- 所有平台使用相同的深色主题和新的黑白标志。请把主设备和所有发送设备更新到同一版本。

### [vi] Tiếng Việt

- Android: cập nhật trong ứng dụng. Ứng dụng kiểm tra bản phát hành mới trên GitHub tối đa hai lần mỗi ngày (hoặc nhấn Kiểm tra cập nhật trong Giới thiệu KaraokeLink), hiện thanh Cập nhật ở màn hình đầu, tải APK, kiểm tra SHA-256 và chứng chỉ ký trùng với ứng dụng đã cài, rồi chuyển cho trình cài đặt của Android. Không hiện khi đang là máy chính hoặc máy gửi.
- PC: cập nhật ngay trong ứng dụng. Bản đã cài kiểm tra phiên bản mới ngay sau khi mở và mỗi 24 giờ (hoặc bấm Kiểm tra cập nhật trong Giới thiệu & trợ giúp), rồi hiện nút Cập nhật để tải về có hiển thị tiến độ, kiểm tra chữ ký, cài đặt và mở lại ứng dụng. Việc nhận âm thanh dừng trong giây lát và các máy gửi âm thanh tự kết nối lại. Bản chạy ngay (EXE) hiện liên kết đến trang tải về thay vào đó. Phiên bản đầu tiên có cập nhật trong ứng dụng cần được cài thủ công một lần.
- Nhạc/nhạc cụ giờ được gửi dạng stereo đến máy chính phiên bản này (dùng Wi-Fi khoảng gấp đôi micrô; máy chính 0.5.0 vẫn nhận mono), và có Tắt tiếng máy này khi gửi (bật sẵn) đặt âm lượng phương tiện của máy gửi về 0 sau khi kiểm tra nhạc vẫn đến máy chính. Máy tắt tiếng cả âm thanh được thu sẽ được trả lại âm lượng kèm gợi ý dùng tai nghe; âm lượng luôn được trả lại khi dừng gửi.
- Vai trò mới: Máy chính là điện thoại Android hoặc PC Windows nối với loa, trộn tối đa 8 kênh; Máy gửi âm thanh gửi một kênh là Micrô hoặc Nhạc/nhạc cụ. Micrô, nhạc và micro web dùng chung 8 kênh.
- Android: thiết kế lại toàn bộ ứng dụng (Jetpack Compose, giao diện tối). Màn hình đầu cho chọn Dùng làm máy chính hoặc Dùng làm máy gửi âm thanh. Máy chính là bộ trộn, mỗi kênh có đồng hồ mức, âm lượng 0–200% và tắt tiếng, kèm âm lượng tổng, Chế độ độ trễ thấp, thẻ Kết nối (IP, Wi-Fi máy chính và mã QR Wi-Fi) và thẻ Cài đặt.
- Android: máy gửi Nhạc/nhạc cụ gửi âm thanh từ ứng dụng khác trên điện thoại, như ứng dụng nghe nhạc hay piano (Android 10+, hỏi quyền chia sẻ màn hình mỗi lần kết nối, chỉ dùng âm thanh, một số ứng dụng chặn thu). Cần máy chính 0.5; với máy chính 0.4 ứng dụng sẽ nhắc cập nhật máy chính.
- Android: bỏ trình phát nhạc web, tìm kiếm YouTube, toàn màn hình và khóa cảm ứng; hãy phát nhạc từ máy gửi Nhạc/nhạc cụ hoặc ứng dụng trên PC. Tắt tiếng micrô / Tắt tiếng nhạc chỉ tạm dừng âm thanh mà vẫn giữ kết nối, còn Ngắt kết nối là nút riêng.
- PC: giao diện mới (React và shadcn) xoay quanh bộ trộn 8 kênh. Thẻ mỗi kênh hiển thị loại (Micrô hoặc Nhạc/nhạc cụ) và nguồn (Android hoặc Trình duyệt) với âm lượng 0–200% và tắt tiếng riêng, kèm âm lượng tổng, công tắc Toàn bộ âm thanh để tắt tiếng mọi kênh mà không ngắt kết nối, và công tắc Nhận âm thanh. Đã bỏ ô mở nhạc trong ứng dụng; hãy phát nhạc bằng bất kỳ ứng dụng nào trên PC.
- PC: Chế độ độ trễ thấp bật sẵn, mỗi kênh hiển thị bộ đệm ước tính, mã QR micro web hiển thị đầy đủ, và mở ứng dụng lần nữa sẽ đưa cửa sổ đang chạy lên trước.
- Micro web: thiết kế lại trang; trên Chrome Android giọng được đọc thẳng từ micro nên tới PC sớm hơn, và có mục Chẩn đoán ở cuối trang. Đây vẫn là máy gửi micrô cho máy chính PC (iPhone vẫn ghép đôi qua relay mã hóa như trước).
- Mọi nền tảng dùng chung giao diện tối và logo đơn sắc mới. Hãy cập nhật máy chính và mọi máy gửi lên cùng một phiên bản.

### [id] Bahasa Indonesia

- Android: pembaruan dalam aplikasi. Aplikasi memeriksa rilis baru di GitHub paling banyak dua kali sehari (atau lewat Periksa pembaruan di Tentang KaraokeLink), menampilkan banner Perbarui di layar awal, mengunduh APK, memeriksa SHA-256 dan sertifikat tanda tangan yang sama dengan aplikasi terpasang, lalu menyerahkannya ke penginstal Android. Tidak tampil saat menjadi perangkat utama atau pengirim.
- PC: pembaruan di dalam aplikasi. Versi yang dipasang dengan installer memeriksa rilis baru sesaat setelah dibuka dan setiap 24 jam (atau lewat Periksa pembaruan di Tentang & bantuan), lalu menampilkan tombol Perbarui yang mengunduh dengan progres, memverifikasi tanda tangan, memasang, dan membuka ulang aplikasi. Penerimaan suara berhenti sebentar dan pengirim suara tersambung kembali sendiri. Versi portabel (EXE) menampilkan tautan ke halaman unduhan sebagai gantinya. Versi pertama dengan pembaruan di dalam aplikasi harus dipasang manual sekali.
- Musik/instrumen kini dikirim dalam stereo ke perangkat utama versi ini (pemakaian Wi-Fi sekitar dua kali mikrofon; perangkat utama 0.5.0 tetap menerima mono), dan Senyapkan ponsel ini saat mengirim (aktif secara bawaan) mengatur volume media pengirim ke 0 setelah memeriksa musik tetap sampai ke perangkat utama. Ponsel yang ikut membisukan audio yang direkam mendapat volumenya kembali dan saran memakai earphone; volume selalu dikembalikan saat berhenti mengirim.
- Peran baru: Perangkat utama adalah ponsel Android atau PC Windows yang terhubung ke speaker dan mencampur hingga 8 kanal; Pengirim suara mengirim satu kanal, berupa Mikrofon atau Musik/instrumen. Mikrofon, musik, dan mikrofon web berbagi 8 kanal.
- Android: aplikasi didesain ulang sepenuhnya (Jetpack Compose, tema gelap). Layar awal menawarkan Gunakan sebagai perangkat utama atau Gunakan sebagai pengirim suara. Perangkat utama adalah mixer dengan meter level, volume 0–200% dan bisukan per kanal, ditambah volume utama, Mode latensi rendah, tab Hubungkan (IP, Wi-Fi perangkat utama, dan kode QR Wi-Fi) serta tab Pengaturan.
- Android: pengirim Musik/instrumen mengirim suara dari aplikasi lain di ponsel, seperti aplikasi musik atau piano (Android 10+, meminta izin berbagi layar setiap kali terhubung, hanya memakai audio, sebagian aplikasi memblokir perekaman). Memerlukan perangkat utama 0.5; dengan perangkat utama 0.4 aplikasi meminta Anda memperbaruinya.
- Android: pemutar musik web, pencarian YouTube, layar penuh, dan kunci sentuh dihapus; putar musik dari pengirim Musik/instrumen atau aplikasi di PC. Bisukan mikrofon / Bisukan musik menjeda suara sambil tetap terhubung, dan Putuskan adalah tombol terpisah.
- PC: antarmuka baru (React dan shadcn) yang berpusat pada mixer 8 kanal. Kartu setiap kanal menampilkan jenis (Mikrofon atau Musik/instrumen) dan sumber (Android atau Browser) dengan volume 0–200% dan bisukan sendiri, ditambah volume utama, sakelar Semua suara yang membisukan semua kanal tanpa memutus koneksi, dan sakelar Terima suara. Kotak buka musik di aplikasi dihapus; putar musik dari aplikasi apa pun di PC.
- PC: Mode latensi rendah aktif secara bawaan, setiap kanal menampilkan perkiraan buffer, kode QR mikrofon web tampil utuh, dan membuka aplikasi lagi akan menampilkan jendela yang sedang berjalan.
- Mikrofon web: halaman didesain ulang; di Chrome Android suara dibaca langsung dari mikrofon sehingga lebih cepat sampai ke PC, dan ada bagian Diagnostik di bawah halaman. Ini tetap pengirim mikrofon untuk perangkat utama PC (iPhone tetap dipasangkan lewat relay terenkripsi).
- Semua platform memakai tema gelap yang sama dan logo monokrom baru. Perbarui perangkat utama dan semua pengirim ke versi yang sama.

## [0.4.x] - 2026-11-22 01:41:17 +07:00 – 2026-11-30 19:13:37 +07:00

### [en] English

- Android: one player takes up to 8 microphone phones at once; each connects and stops on its own.
- Android: finds players and the PC on the same Wi-Fi automatically and shows maker, model and IP; Connect by IP is the fallback.
- Android: the player can create its own Wi-Fi hotspot and show a Wi-Fi QR code for microphone phones to scan.
- Android: Low latency mode is on by default; turn it off in Sound settings if voices crackle or drop out.
- Android: the player keeps microphones and the hotspot connected with the screen off or another app open; stop it from the notification.
- Android: full-screen music page without reloading, and Lock touch against accidental taps.
- Android: the Home screen has User manual, Version history and About KaraokeLink.
- PC: new Windows host (installer or portable EXE) that plays Android and web microphones through the speaker you choose, with one combined microphone volume.
- PC: starts Host automatically, remembers language and speaker, and can keep running in the system tray.
- Web microphone: nothing to install; scan the QR code on the PC and tap Start microphone. Android Chrome pairs directly on the LAN; iPhone/Safari pairs through an end-to-end encrypted relay and needs internet for a few seconds. Audio always stays on your local network, and web and Android microphones share the 8 places.
- The Android app, PC app and web microphone are available in Thai, English, Simplified Chinese, Vietnamese and Indonesian.
- Every release has the APK, the Windows installer, the portable EXE and SHA256SUMS.txt under one shared version number.

### [th] ไทย

- Android: เครื่องเล่น 1 เครื่องรับไมค์พร้อมกันได้สูงสุด 8 เครื่อง แต่ละเครื่องเชื่อมต่อและหยุดได้แยกกัน
- Android: ค้นหาเครื่องเล่นและ PC ใน Wi-Fi เดียวกันให้อัตโนมัติ แสดงยี่ห้อ รุ่น และ IP ถ้าหาไม่เจอใช้ เชื่อมต่อด้วย IP ได้
- Android: เครื่องเล่นสร้าง Wi-Fi hotspot ของตัวเองได้ พร้อม QR ให้เครื่องไมค์สแกนเข้า Wi-Fi
- Android: โหมดหน่วงต่ำเปิดเป็นค่าเริ่มต้น ถ้าเสียงแตกหรือขาดหายให้ปิดใน ตั้งค่าเสียง
- Android: เครื่องเล่นคงการเชื่อมต่อไมค์และ hotspot ไว้เมื่อปิดจอหรือสลับแอป หยุดได้จากการแจ้งเตือน
- Android: ขยายหน้าเพลงเต็มจอได้โดยไม่โหลดใหม่ และมี ล็อกการสัมผัส กันแตะพลาด
- Android: หน้าแรกมี คู่มือการใช้งาน ประวัติเวอร์ชัน และเกี่ยวกับ KaraokeLink
- PC: เพิ่มโปรแกรม Windows (ตัวติดตั้ง หรือ EXE เปิดใช้ได้ทันที) รับเสียงไมค์ Android และเว็บไมค์ออกลำโพงที่เลือก พร้อมปรับระดับเสียงไมค์รวม
- PC: เปิด Host ให้อัตโนมัติ จำภาษาและลำโพงที่เลือก และทำงานต่อใน system tray ได้
- เว็บไมค์: ไม่ต้องลงแอป สแกน QR บน PC แล้วกด เริ่มไมโครโฟน Chrome บน Android จับคู่ตรงในวง LAN ส่วน iPhone/Safari จับคู่ผ่านรีเลย์ที่เข้ารหัสต้นทางถึงปลายทาง ต้องใช้อินเทอร์เน็ตไม่กี่วินาที เสียงอยู่ในวง LAN เสมอ และใช้โควตา 8 ไมค์ร่วมกับ Android
- แอป Android, โปรแกรม PC และเว็บไมค์ ใช้ได้ 5 ภาษา: ไทย อังกฤษ จีนตัวย่อ เวียดนาม อินโดนีเซีย
- แต่ละรุ่นมี APK, ตัวติดตั้ง Windows, EXE เปิดใช้ทันที และ SHA256SUMS.txt ใช้เลขเวอร์ชันเดียวกัน

### [zh-CN] 简体中文

- Android：一台播放器最多可同时连接 8 部麦克风手机，每部可单独连接和停止。
- Android：在同一 Wi-Fi 中自动找到播放器和电脑，并显示品牌、型号和 IP；找不到时可用“通过 IP 连接”。
- Android：播放器可以自己创建 Wi-Fi 热点，并显示 Wi-Fi 二维码供麦克风手机扫码连接。
- Android：低延迟模式默认开启；如果人声有爆音或断续，可在“声音设置”中关闭。
- Android：熄屏或切换到其他应用时，播放器仍保持麦克风和热点连接；可在通知中停止。
- Android：音乐页面可全屏且不重新加载，并提供“锁定触控”防止误触。
- Android：首页提供用户手册、版本历史和关于 KaraokeLink。
- PC：新增 Windows 主机（安装程序或免安装 EXE），通过你选择的扬声器播放 Android 和网页麦克风的声音，并可调整麦克风总音量。
- PC：自动启动主机，记住语言和扬声器，并可在系统托盘中继续运行。
- 网页麦克风：无需安装，扫描电脑上的二维码并点“启动麦克风”。Android 上的 Chrome 在局域网内直接配对；iPhone/Safari 通过端到端加密的中继配对，需要联网几秒钟。音频始终留在本地网络中，网页麦克风与 Android 麦克风共用 8 个名额。
- Android 应用、PC 程序和网页麦克风支持泰语、英语、简体中文、越南语和印度尼西亚语。
- 每个版本都包含 APK、Windows 安装程序、免安装 EXE 和 SHA256SUMS.txt，并使用同一个版本号。

### [vi] Tiếng Việt

- Android: một máy phát nhận tối đa 8 điện thoại micro cùng lúc; mỗi máy kết nối và dừng riêng.
- Android: tự tìm máy phát và PC trong cùng Wi-Fi, hiện hãng, mẫu máy và IP; nếu không thấy thì dùng Kết nối bằng IP.
- Android: máy phát có thể tự tạo điểm phát Wi-Fi và hiện mã QR Wi-Fi để điện thoại micro quét.
- Android: Chế độ độ trễ thấp bật sẵn; nếu tiếng bị rè hoặc ngắt quãng, hãy tắt trong Cài đặt âm thanh.
- Android: máy phát giữ kết nối micro và điểm phát khi tắt màn hình hoặc mở ứng dụng khác; dừng từ thông báo.
- Android: trang nhạc toàn màn hình mà không tải lại, và Khóa cảm ứng để tránh chạm nhầm.
- Android: Trang chủ có Hướng dẫn sử dụng, Lịch sử phiên bản và Giới thiệu KaraokeLink.
- PC: thêm ứng dụng Windows (bộ cài hoặc EXE chạy trực tiếp) phát tiếng micro Android và micro web qua loa bạn chọn, có âm lượng micro tổng.
- PC: tự bật máy chủ, nhớ ngôn ngữ và loa đã chọn, có thể chạy tiếp trong khay hệ thống.
- Micro web: không cần cài đặt; quét mã QR trên PC rồi nhấn Bật micro. Chrome trên Android ghép đôi trực tiếp trong mạng LAN; iPhone/Safari ghép đôi qua relay mã hóa đầu cuối và cần Internet vài giây. Âm thanh luôn ở trong mạng nội bộ, micro web và micro Android dùng chung 8 chỗ.
- Ứng dụng Android, ứng dụng PC và micro web có tiếng Thái, Anh, Trung giản thể, Việt và Indonesia.
- Mỗi bản phát hành có APK, bộ cài Windows, EXE chạy trực tiếp và SHA256SUMS.txt với cùng một số phiên bản.

### [id] Bahasa Indonesia

- Android: satu pemutar menerima hingga 8 ponsel mikrofon sekaligus; masing-masing terhubung dan berhenti sendiri.
- Android: menemukan pemutar dan PC di Wi-Fi yang sama secara otomatis serta menampilkan merek, model, dan IP; jika tidak ketemu, gunakan Hubungkan lewat IP.
- Android: pemutar bisa membuat hotspot Wi-Fi sendiri dan menampilkan kode QR Wi-Fi untuk dipindai ponsel mikrofon.
- Android: Mode latensi rendah aktif secara bawaan; matikan di Pengaturan suara jika suara pecah atau putus-putus.
- Android: pemutar tetap menjaga koneksi mikrofon dan hotspot saat layar mati atau aplikasi lain dibuka; hentikan dari notifikasi.
- Android: halaman musik layar penuh tanpa memuat ulang, dan Kunci sentuhan agar tidak tersentuh tanpa sengaja.
- Android: layar Beranda memiliki Panduan pengguna, Riwayat versi, dan Tentang KaraokeLink.
- PC: aplikasi Windows baru (pemasang atau EXE portabel) yang memutar mikrofon Android dan mikrofon web lewat speaker pilihan Anda, dengan satu volume gabungan mikrofon.
- PC: Host berjalan otomatis, bahasa dan speaker diingat, dan aplikasi bisa tetap berjalan di system tray.
- Mikrofon web: tanpa instalasi; pindai kode QR di PC lalu ketuk Mulai mikrofon. Chrome di Android dipasangkan langsung di LAN; iPhone/Safari dipasangkan lewat relay terenkripsi ujung ke ujung dan perlu internet beberapa detik. Audio selalu tetap di jaringan lokal, dan mikrofon web berbagi 8 tempat dengan mikrofon Android.
- Aplikasi Android, aplikasi PC, dan mikrofon web tersedia dalam bahasa Thai, Inggris, Mandarin Sederhana, Vietnam, dan Indonesia.
- Setiap rilis berisi APK, pemasang Windows, EXE portabel, dan SHA256SUMS.txt dengan satu nomor versi yang sama.

## [0.3.1] - 2026-11-22 01:20:32 +07:00

### เก็บรายละเอียดหน้าตาและการใช้งาน

- ปรับโทนสี พื้นผิว ปุ่ม และระยะห่างให้สอดคล้องกัน โดยให้ปุ่มหลักเด่นกว่าตัวเลือกเสริม
- รวมสถานะไมค์ไว้จุดเดียว และจัดปุ่มหยุด/เปลี่ยนเครื่องเล่นไว้ด้วยกัน
- จัดหน้ามิกเซอร์ อุปกรณ์ไมค์ และข้อมูลการเชื่อมต่อเป็นแผงด้านล่างแบบเดียวกัน พร้อมปุ่มปิดและเสร็จแล้ว
- แยกระดับเสียง อุปกรณ์ และการตั้งค่าขั้นสูงให้สแกนหาได้ง่าย
- ปรับคู่มือเริ่มต้นเป็นแผงด้านล่าง และให้ปุ่มถัดไปเต็มความกว้างในขั้นตอนแรก
- เพิ่มการทดสอบเปิด/ปิดและหมุนจอขณะตั้งค่าโดยไม่รีเซ็ตเพลงหรือไมค์
- ปิดแผงตั้งค่าของโหมดเดิมอัตโนมัติเมื่อเปลี่ยนหน้าที่เครื่อง

## [0.3.0] - 2026-11-22 00:47:36 +07:00

### ออกแบบ UI/UX ใหม่

- แยกเครื่องเล่นเพลงและเครื่องไมค์ด้วยการ์ดหลักสองใบ สี และไอคอนที่ชัดเจน
- ใช้ปุ่มขนาดสัมผัสอย่างน้อย 48 dp ตัวหนังสืออ่านง่าย และดีไซน์พื้นหลังเข้มแบบเดียวกันทั้งแอป
- แสดงสถานะพร้อมใช้งาน กำลังเชื่อมต่อ และข้อผิดพลาดด้วยคำแนะนำที่เข้าใจง่าย
- หน้าไมค์ยุบรายการค้นหาเมื่อเชื่อมต่อแล้ว พร้อมปุ่มหยุดและเปลี่ยนเครื่องเล่น
- แสดงค่าระดับเสียงเป็นเปอร์เซ็นต์ และแยกการตั้งค่าขั้นสูงออกจากหน้าหลัก

### คู่มือผู้ใช้ใหม่

- เพิ่มคู่มือเริ่มต้นสามขั้นตอน พร้อมภาพประกอบ เครื่องเล่น → เครื่องไมค์
- เปิดครั้งแรกอัตโนมัติ ข้าม/ย้อนกลับได้ และเปิดซ้ำจากปุ่มวิธีใช้ทุกหน้า
- เพิ่มปุ่มค้นหาเครื่องเล่นซ้ำ คำแนะนำเมื่อหาไม่เจอ และวิธีเชื่อมต่อด้วย IP
- ปรับคู่มือให้รองรับการหมุนจอ โดยไม่หยุดเพลงหรือไมค์ที่กำลังทำงาน

## [0.2.0] - 2026-11-22 00:23:42 +07:00

### ปรับปรุงเสียงร้อง

- เรียงแพ็กเก็ตเสียงที่มาสลับลำดับ แทนการทิ้งทันที
- ปรับบัฟเฟอร์รับเสียงตามการขาดช่วงและขนาด callback รวมถึงขาออก Bluetooth
- ชดเชยความต่างของนาฬิกาเสียงระหว่างเครื่อง ลดบัฟเฟอร์หมด/สะสมเมื่อใช้ต่อเนื่อง
- ผ่อนเสียงอย่างต่อเนื่องเมื่อแพ็กเก็ตหายระยะสั้น และปิด noise gate เป็นค่าเริ่มต้นเพื่อไม่ตัดปลายคำ

### ใช้ไมค์ขณะปิดหน้าจอ

- ส่งเสียงต่อผ่าน foreground microphone service เมื่อเชื่อมต่อเครื่องเล่นแล้ว
- แสดงสถานะไมค์พร้อมปุ่มหยุดในการแจ้งเตือน และปุ่มหยุดในแอป
- รักษาการเชื่อมต่อเมื่อสลับแอปหรือสร้าง Activity ใหม่ พร้อมคืน CPU/Wi-Fi locks เมื่อหยุด
- ไม่เริ่มบันทึกเองหลังรีบูตหรือ process ถูกปิด

### การเผยแพร่

- ใช้ชื่อรุ่นตาม Semantic Versioning เช่น KaraokeLink v0.2.0
- แจก APK แบบ release ที่เซ็นด้วยกุญแจถาวร พร้อม SHA-256 checksum
- ออกรุ่นอัตโนมัติเมื่อ push main และการตรวจสอบทั้งหมดผ่าน

## [0.1.0] - 2026-11-21 23:14:42 +07:00 — Preview

- เปิดเพลงในแอป ค้นหาเพลง และใช้โทรศัพท์อีกเครื่องเป็นไมค์ผ่าน LAN
- แก้หน้าเครื่องเล่นกลับหน้าแรกเมื่อเริ่มเพลงหรือกลับจากเบราว์เซอร์