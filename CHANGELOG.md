# Changelog

## [Unreleased]

### [th] ไทย

- เว็บไมค์: บน Chrome Android รับเสียงไมค์ตรงจากไมโครโฟนโดยไม่ผ่านระบบเสียงของเบราว์เซอร์ เสียงถึง PC เร็วขึ้น (Safari/iPhone ใช้วิธีเดิม) และมีหัวข้อ ข้อมูลวินิจฉัย ท้ายหน้า แสดงเส้นทางรับเสียง เวลาไป-กลับถึง PC และความหน่วงในเครื่อง
- PC: เอาช่องเปิดเพลงในแอปออก เปิดเพลงจากแอปหรือเบราว์เซอร์ใดก็ได้บน PC แทน ส่วนจัดการไมค์ขยายเต็มพื้นที่ การ์ดไมค์ 8 ช่องใหญ่ขึ้นอ่านง่าย มีสวิตช์เปิด/ปิด Host และสวิตช์เสียงไมค์ที่ปิดเสียงไมค์ทุกตัวบน PC ได้โดยไม่ตัดการเชื่อมต่อ (เปิดโปรแกรมใหม่เสียงไมค์จะกลับมาเปิดเสมอ)
- Android: ปุ่ม ปิดเสียงไมค์ บนหน้าไมค์ พักเสียงโดยยังเชื่อมต่อเครื่องเล่นอยู่ แตะ เปิดเสียงไมค์ เพื่อร้องต่อได้ทันที ส่วน ตัดการเชื่อมต่อ ใช้เลิกใช้ไมค์และเลือกเครื่องเล่นใหม่
- PC: ไมค์หน่วงต่ำเปิดเป็นค่าเริ่มต้น ลดดีเลย์เสียงไมค์ออกลำโพง PC โดยเฉพาะเว็บไมค์ และกลับมาหน่วงต่ำเร็วขึ้นหลังเครือข่ายกระตุก ถ้าเสียงแตกให้ปิดในการตั้งค่า แต่ละไมค์แสดงบัฟเฟอร์โดยประมาณ
- PC: แสดง QR เว็บไมค์ครบทั้งรูป
- PC: ปรับปุ่ม เกี่ยวกับและวิธีใช้ ให้เข้าชุดกับตัวเลือกภาษา
- PC: เปิดโปรแกรมซ้ำจะเรียกหน้าต่างเดิมขึ้นมา (รวมถึงตอนซ่อนอยู่ใน tray) แทนการเปิดซ้อนอีกตัว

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

### [en] English

- Web mic: on Android Chrome the voice is read straight from the microphone instead of through the browser audio engine, so it reaches the PC sooner (Safari/iPhone keep the previous path); a Diagnostics section at the bottom shows the capture path, round trip to the PC and on-phone delay
- PC: removed the in-app music box; play music from any app or browser on the PC instead. The microphones panel now fills the space with larger, easier-to-read cards for all 8 slots, plus a Host on/off switch and a Microphone sound switch that mutes every microphone on the PC without disconnecting anyone (microphones are audible again after the app restarts).
- Android: Mute mic on the microphone screen now silences you while staying connected to the player; tap Unmute mic to sing again instantly. Disconnect ends the session so you can pick another player.
- PC: Low-latency microphones is on by default, cutting the delay from microphone to PC speaker (especially for web microphones) and recovering faster after network hiccups; turn it off in settings if voices crackle. Each microphone shows its approximate buffer.
- PC: the web microphone QR code is now shown in full.
- PC: the About & help button now matches the language picker.
- PC: opening the app again brings the running window to the front (even from the tray) instead of starting a second copy.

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

### [zh-CN] 简体中文

- 网页麦克风：在 Android Chrome 上直接从麦克风读取声音，不再经过浏览器音频引擎，声音更快到达电脑（Safari/iPhone 保持原方式）；页面底部新增 诊断信息，显示采集路径、到电脑往返时间和手机端延迟
- 电脑端：移除应用内打开音乐的输入框，改为用电脑上的任意应用或浏览器播放音乐。麦克风面板占满空出的区域，8 个麦克风卡片更大更易读；新增主机开关，以及可在电脑上将所有麦克风静音而不断开连接的麦克风声音开关（重启程序后麦克风声音恢复开启）。
- Android：麦克风页面的“麦克风静音”现在只静音并保持与播放器的连接，点按“取消静音”即可立即继续演唱；“断开连接”才会结束使用并可选择其他播放器。
- PC：麦克风低延迟模式默认开启，缩短麦克风到电脑扬声器的延迟（网页麦克风尤其明显），网络抖动后也能更快恢复低延迟；如有爆音可在设置中关闭。每个麦克风会显示大致的缓冲时长。
- PC：网页麦克风二维码现在完整显示。
- PC：“关于和帮助”按钮的样式与语言选择保持一致。
- PC：再次打开程序时会把正在运行的窗口（包括隐藏在托盘中的）调到前面，不会再开第二个。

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

- Micro web: trên Chrome Android, giọng được đọc thẳng từ micro thay vì qua bộ xử lý âm thanh của trình duyệt nên tới PC sớm hơn (Safari/iPhone giữ cách cũ); mục Chẩn đoán ở cuối trang cho biết đường thu âm, thời gian khứ hồi tới PC và độ trễ trên điện thoại
- PC: bỏ ô mở nhạc trong ứng dụng; hãy phát nhạc bằng bất kỳ ứng dụng hoặc trình duyệt nào trên PC. Khu vực micro chiếm toàn bộ chỗ trống với thẻ lớn, dễ đọc cho cả 8 micro, thêm công tắc bật/tắt máy chủ và công tắc Âm thanh micro để tắt tiếng mọi micro trên PC mà không ngắt kết nối (mở lại ứng dụng thì micro có tiếng trở lại).
- Android: nút Tắt tiếng micrô trên màn hình micrô nay chỉ tắt tiếng mà vẫn giữ kết nối với máy phát; nhấn Bật tiếng micrô để hát tiếp ngay. Ngắt kết nối mới kết thúc để chọn máy phát khác.
- PC: Micro độ trễ thấp bật sẵn, giảm độ trễ từ micro tới loa PC (nhất là micro trình duyệt) và phục hồi nhanh hơn sau khi mạng chập chờn; tắt trong cài đặt nếu tiếng bị rè. Mỗi micro hiển thị bộ đệm ước tính.
- PC: mã QR micro web nay hiển thị đầy đủ.
- PC: nút Giới thiệu & trợ giúp nay đồng bộ với ô chọn ngôn ngữ.
- PC: mở ứng dụng lần nữa sẽ đưa cửa sổ đang chạy lên trước (kể cả khi đang ẩn trong khay) thay vì mở thêm một bản.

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

- Mik web: di Chrome Android suara dibaca langsung dari mikrofon, tidak lewat mesin audio peramban, sehingga lebih cepat sampai ke PC (Safari/iPhone tetap memakai cara lama); bagian Diagnostik di bawah halaman menampilkan jalur perekaman, waktu pulang-pergi ke PC dan jeda di ponsel
- PC: kotak buka musik di dalam aplikasi dihapus; putar musik dari aplikasi atau browser apa pun di PC. Panel mikrofon kini memenuhi ruang dengan kartu yang lebih besar dan mudah dibaca untuk 8 slot, ditambah sakelar Host aktif/mati dan sakelar Suara mikrofon yang membisukan semua mikrofon di PC tanpa memutus koneksi (mikrofon bersuara lagi setelah aplikasi dibuka ulang).
- Android: Bisukan mikrofon di layar mikrofon kini hanya membisukan suara dan tetap terhubung ke pemutar; ketuk Bunyikan mikrofon untuk langsung bernyanyi lagi. Putuskan mengakhiri sesi agar Anda bisa memilih pemutar lain.
- PC: Mikrofon latensi rendah aktif secara bawaan, memangkas jeda dari mikrofon ke speaker PC (terutama mikrofon web) dan pulih lebih cepat setelah jaringan tersendat; matikan di pengaturan jika suara pecah. Setiap mikrofon menampilkan perkiraan buffer.
- PC: kode QR mikrofon web kini tampil utuh.
- PC: tombol Tentang & bantuan kini serasi dengan pemilih bahasa.
- PC: membuka aplikasi lagi akan menampilkan jendela yang sedang berjalan (termasuk yang tersembunyi di tray), bukan membuka salinan kedua.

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

## [0.3.1]

### เก็บรายละเอียดหน้าตาและการใช้งาน

- ปรับโทนสี พื้นผิว ปุ่ม และระยะห่างให้สอดคล้องกัน โดยให้ปุ่มหลักเด่นกว่าตัวเลือกเสริม
- รวมสถานะไมค์ไว้จุดเดียว และจัดปุ่มหยุด/เปลี่ยนเครื่องเล่นไว้ด้วยกัน
- จัดหน้ามิกเซอร์ อุปกรณ์ไมค์ และข้อมูลการเชื่อมต่อเป็นแผงด้านล่างแบบเดียวกัน พร้อมปุ่มปิดและเสร็จแล้ว
- แยกระดับเสียง อุปกรณ์ และการตั้งค่าขั้นสูงให้สแกนหาได้ง่าย
- ปรับคู่มือเริ่มต้นเป็นแผงด้านล่าง และให้ปุ่มถัดไปเต็มความกว้างในขั้นตอนแรก
- เพิ่มการทดสอบเปิด/ปิดและหมุนจอขณะตั้งค่าโดยไม่รีเซ็ตเพลงหรือไมค์
- ปิดแผงตั้งค่าของโหมดเดิมอัตโนมัติเมื่อเปลี่ยนหน้าที่เครื่อง

## [0.3.0]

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

## [0.2.0]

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

## [0.1.0] — Preview

- เปิดเพลงในแอป ค้นหาเพลง และใช้โทรศัพท์อีกเครื่องเป็นไมค์ผ่าน LAN
- แก้หน้าเครื่องเล่นกลับหน้าแรกเมื่อเริ่มเพลงหรือกลับจากเบราว์เซอร์