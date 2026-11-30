# Changelog

## [Unreleased]

### [th] ไทย

- PC: แสดง QR เว็บไมค์ครบทั้งรูป ปรับปุ่มเกี่ยวกับ & ความช่วยเหลือให้เข้ากับตัวเลือกภาษา และเปิดโปรแกรมซ้ำจะเรียกหน้าต่างเดิม (รวมที่ซ่อนใน tray) แทนการเปิดโปรแกรมซ้อน
- รองรับเว็บไมค์บน iPhone/Safari: เมื่อเบราว์เซอร์เชื่อม PC ใน LAN ตรงไม่ได้ จะจับคู่ผ่านรีเลย์สาธารณะ ntfy.sh ที่เข้ารหัสต้นทางถึงปลายทางด้วยกุญแจใน QR (AES-256-GCM, กันส่งซ้ำและข้อความเก่า) โดยไม่มีฐานข้อมูลของเราเอง ใช้อินเทอร์เน็ตเพียงไม่กี่วินาทีตอนจับคู่ เสียงยังส่งตรงใน LAN และหากรีเลย์ใช้ไม่ได้ การจับคู่ LAN บน Android ยังทำงานตามปกติ
- รองรับไมค์พร้อมกันสูงสุด 8 เครื่องต่อเครื่องเล่น (Android และ PC ซึ่งแชร์โควตากับเว็บไมค์) จำกัดไว้เพื่อไม่ให้ Wi-Fi แน่นจนเสียงดีเลย์ เพิ่มหน้าเกี่ยวกับ คู่มือผู้ใช้ และประวัติเวอร์ชันพร้อมเลขเวอร์ชันใน APK, EXE และเว็บไมค์ ย้ายเว็บไมค์ไป GitHub Pages และจับคู่กับ PC ตรงใน LAN โดยไม่ใช้ฐานข้อมูลกลาง
- เพิ่มเว็บไมค์ 5 ภาษา สแกน QR จาก PC แล้วกดเริ่มไมค์ได้โดยไม่ติดตั้งแอป ใช้ HTTPS จับคู่และส่งเสียง WebRTC ตรงใน LAN แชร์โควตา 2 ไมค์กับ Android; จัดหน้า PC เป็นสัดส่วน ล็อกขนาดหน้าต่าง แสดง QR มิเตอร์และเวลาใช้งาน พร้อมตัวเลือกย่อ/ปิดเข้า system tray และเมนูออกจากโปรแกรม
- แก้ JavaScript ชนชื่อระหว่างไฟล์ภาษากับหน้าควบคุม ทำให้หน้าจอ PC ไม่เริ่มและปุ่มไม่ทำงาน เปิด Host อัตโนมัติครั้งเดียวเมื่อเปิดแอป ใช้ลำโพงที่จำไว้หรือค่าเริ่มต้น พร้อมแสดงข้อผิดพลาดและรองรับการกดหยุด/ลองเปิดใหม่ ทดสอบโหลดทุก script ร่วมกันตาม HTML จริง
- เพิ่มตัวเลือกภาษาบน PC ครบห้าภาษาและจดจำค่า เลือกลำโพงเสียงไมค์ได้ขณะ Host ทำงาน และเพิ่ม unicast สำรองบน Android เพื่อค้นหา PC โดยไม่กรอก IP เมื่อ broadcast/mDNS ไม่ตอบ พร้อมยืนยัน Host ซ้ำก่อนรายชื่อหมดอายุ
- เพิ่ม PC Host ด้วย Tauri 2 สำหรับ Windows ใช้ไอคอน Android เดิม และเผยแพร่ APK, EXE และตัวติดตั้งใน Release เดียวกันด้วยเวอร์ชันร่วม หลัง build และทดสอบทั้งสองแพลตฟอร์มผ่าน
- เพิ่มปุ่มขยายหน้าเว็บเต็มจอโดยไม่โหลดเพลงใหม่ รองรับเต็มจอวิดีโอและท่าย้อนกลับ Android รุ่นใหม่ พร้อมล็อกการสัมผัสที่ต้องกดค้างเพื่อปลดล็อก
- เพิ่มบริการเครื่องเล่นเบื้องหลังเพื่อรักษาการเชื่อมต่อไมค์และ hotspot เมื่อปิดจอหรือสลับแอป โดยหยุดผ่านการแจ้งเตือนหรือยืนยันกลับหน้าแรก เพลงบางเว็บไซต์ยังขึ้นกับนโยบายการเล่นเบื้องหลัง

- เพิ่ม QR เชื่อมต่อ Wi-Fi ในหน้า hotspot ของเครื่องเล่น ให้เครื่องไมค์สแกนผ่านการตั้งค่า Wi-Fi โดยไม่ต้องพิมพ์รหัสผ่าน พร้อมอัปเดต/ซ่อนโค้ดตามสถานะ hotspot

- เพิ่ม hotspot Wi-Fi จากเครื่องเล่น แสดงชื่อและรหัสผ่าน พร้อมทางลัดการตั้งค่า hotspot ของระบบ และจัดการสิทธิ์ตามรุ่น Android
- เพิ่มโหมดหน่วงต่ำที่เปิดเป็นค่าเริ่มต้น ลดบัฟเฟอร์รับเริ่มต้นเป็น 15 ms และขาออกเป็น 2 bursts พร้อมสลับกลับโหมดเสถียรได้ ผูก UDP ของไมค์กับ Wi-Fi แม้เครือข่ายไม่แชร์อินเทอร์เน็ต

- ค้นหาเครื่องเล่นด้วย Android NSD/mDNS ควบคู่กับ UDP broadcast และยืนยันด้วย unicast พร้อมแสดงยี่ห้อ รุ่น และ IP ของเครื่องเล่น
- แยกพอร์ตค้นหาและเซสชันของไมค์ 2 เครื่อง ให้เชื่อมต่อพร้อมกันและหยุดแต่ละเครื่องได้อย่างอิสระ
- เปิดระบบเครือข่ายกลับมาก่อนเชื่อมต่อซ้ำหลังล้มเหลว และคืนช่องไมค์ที่หมดเวลาทันทีเมื่อมีคำขอเชื่อมต่อใหม่
- เพิ่มการทดสอบวงจร NSD, UDP จริงสำหรับไมค์สองเครื่อง, การลองเชื่อมต่อซ้ำ และการตัดการเชื่อมต่อแยกเครื่อง
- รองรับภาษาไทย อังกฤษ จีนตัวย่อ เวียดนาม และอินโดนีเซียในปุ่ม คู่มือ การแจ้งเตือน และข้อความเชื่อมต่อ โดยใช้ภาษาตามมือถือหรือเลือกเองจากหน้าแรกและการตั้งค่า Android 13 ขึ้นไป
- เพิ่ม README ครบห้าภาษาพร้อมลิงก์สลับภาษา และสร้าง Release จากรายการเปลี่ยนแปลงที่แปลครบทั้งห้าภาษา

### [en] English

- PC: show the whole web microphone QR code, restyle About & help to match the language picker, and focus the running window (including one hidden in the tray) instead of starting a second copy when launched again.
- Support the web microphone on iPhone/Safari: when the browser cannot reach the PC directly on the LAN it pairs through the public ntfy.sh relay, end-to-end encrypted with the QR key (AES-256-GCM, replay and stale-message protection) and with no database of our own. Internet is needed only for the few seconds of pairing, audio still flows directly over the LAN, and Android LAN pairing keeps working if the relay is unreachable.
- Support up to 8 simultaneous microphones per player (Android, and PC shared with browser microphones), capped to keep Wi-Fi from congesting and adding delay. Add About, User manual and version history with the version number to the APK, EXE and web microphone. Move the web microphone to GitHub Pages and pair it with the PC directly over the LAN with no central database.
- Add a five-language browser microphone opened by scanning the PC QR code: HTTPS pairing and direct LAN WebRTC audio share the two microphone slots with Android. Reorganize the PC dashboard with fixed window dimensions, QR, meters, uptime, and optional minimize/close to tray with Show and Quit actions.
- Fix a classic-script global name collision that prevented the PC dashboard and buttons from initializing. Start Host automatically once on launch with the remembered or default speaker, show startup errors, and respect manual Stop/retry. Test all scripts together in actual HTML order.
- Add persistent five-language selection and microphone speaker selection to PC. Switch output while retaining host networking; add bounded Android Wi-Fi unicast discovery when broadcast/mDNS do not answer, and re-probe confirmed players before list expiry.
- Add a Tauri 2 Windows PC host using the Android icon; publish APK, application EXE and installer in one release with a shared version after both platform builds and tests pass.
- Add full-page browser expansion without reloading, video full screen, modern Android Back handling, and a touch lock requiring a long press to unlock.
- Add a foreground player service that retains microphone connections and hotspot while screen-off or backgrounded; stop through the notification or confirmed Home action. Website background playback still depends on the site.

- Show a locally generated Wi-Fi QR code on the player hotspot screen so microphones can join using the system Wi-Fi scanner; update or hide the code with hotspot state.

- Add a player-created local Wi-Fi hotspot with credentials, system hotspot settings, and Android-version-specific permissions.
- Enable low latency by default with a 15 ms initial receive reserve and two-burst output buffer, with a stable-mode fallback; bind microphone UDP to Wi-Fi even without Internet access.

- Discover players with Android NSD/mDNS alongside UDP broadcast and confirm them by unicast; show the player's manufacturer, model, and IP.
- Give two microphones independent discovery ports and sessions for simultaneous connections and separate disconnects.
- Reopen transport before retrying a failed connection, and reclaim expired microphone slots immediately on a new connection request.
- Add regression coverage for NSD lifecycle, two microphones over real UDP, retries, and independent disconnects.
- Support Thai, English, Simplified Chinese, Vietnamese, and Indonesian across controls, guidance, notifications, and connection messages; follow the phone language or choose an override on Home or in Android 13+ app settings.
- Add five README translations with language links and generate releases from changes translated into all five languages.

### [zh-CN] 简体中文

- PC：完整显示网页麦克风二维码，调整“关于和帮助”按钮样式与语言选择一致；再次启动时显示已运行的窗口（包括隐藏在托盘中的），不再重复打开程序。
- 网页麦克风支持 iPhone/Safari：浏览器无法在局域网内直接连接电脑时，会通过公共中继 ntfy.sh 配对，并用二维码中的密钥端到端加密（AES-256-GCM，防重放和过期消息），不使用我们自己的数据库。仅在配对的几秒钟内需要联网，音频仍通过局域网直连；中继不可用时 Android 的局域网配对照常工作。
- 每台播放器最多同时支持 8 个麦克风（Android，以及与网页麦克风共用名额的 PC），设置上限以免 Wi-Fi 拥堵造成延迟。在 APK、EXE 和网页麦克风中新增关于、用户手册和版本历史并显示版本号。网页麦克风迁移到 GitHub Pages，通过局域网直接与 PC 配对，无需中央数据库。
- 新增五种语言的网页麦克风：扫描 PC 二维码后点击开始，无需安装应用；通过 HTTPS 配对，音频使用局域网 WebRTC 直连，与 Android 共用两个麦克风位置。重整 PC 面板，固定窗口大小，显示二维码、音量表和运行时间，并支持可选的最小化或关闭到托盘，以及显示和退出菜单。
- 修复语言脚本与控制界面的全局名称冲突，解决 PC 页面和按钮无法初始化的问题。启动应用时使用已保存或默认扬声器自动启动主机一次，显示启动错误，并支持手动停止和重试；按真实 HTML 顺序共同加载全部脚本进行测试。
- PC 新增可记忆的五种语言和麦克风扬声器选择，切换输出时保留主机网络；Android 在广播或 mDNS 无响应时通过受限的 Wi-Fi 单播搜索 PC，并在列表过期前重新验证已发现的主机。
- 新增使用 Android 原图标的 Tauri 2 Windows PC 主机；两个平台构建与测试通过后，以相同版本号在一个 Release 中发布 APK、应用 EXE 和安装程序。
- 增加不重新加载的网页全屏、视频全屏、新版 Android 返回手势处理，以及需长按解锁的触控锁。
- 增加播放器前台服务，在熄屏或后台保留麦克风连接和热点，可通过通知或确认返回主页停止；网页后台播放仍取决于网站。

- 在播放器热点页面显示本地生成的 Wi-Fi 二维码，麦克风可使用系统 Wi-Fi 扫码连接；二维码随热点状态更新或隐藏。

- 增加播放器本地 Wi-Fi 热点，显示连接信息，提供系统热点设置入口，并按 Android 版本处理权限。
- 默认启用低延迟模式，初始接收缓冲为 15 ms、输出缓冲为两个 burst，可切换回稳定模式；即使 Wi-Fi 没有互联网，也将麦克风 UDP 绑定到 Wi-Fi。

- 使用 Android NSD/mDNS 和 UDP 广播搜索播放器，通过单播确认，并显示播放器的品牌、型号和 IP。
- 为两台麦克风分配独立搜索端口和会话，支持同时连接及单独断开。
- 连接失败后重试前重新开启网络传输，并在收到新连接请求时立即回收已超时的麦克风位置。
- 增加 NSD 生命周期、真实 UDP 双麦克风连接、重试及独立断开的回归测试。
- 控件、指南、通知和连接信息支持泰语、英语、简体中文、越南语和印度尼西亚语；可跟随手机语言，或在主页及 Android 13 以上的应用设置中选择语言。
- 提供五种语言的 README 和切换链接，并根据五种语言的更新日志生成发布说明。

### [vi] Tiếng Việt

- PC: hiển thị đầy đủ mã QR micro web, chỉnh nút Giới thiệu & trợ giúp cho đồng bộ với ô chọn ngôn ngữ, và khi mở lại sẽ hiện cửa sổ đang chạy (kể cả trong khay) thay vì mở thêm một bản.
- Hỗ trợ micro web trên iPhone/Safari: khi trình duyệt không kết nối thẳng được PC trong LAN, nó ghép đôi qua relay công cộng ntfy.sh, mã hóa đầu cuối bằng khóa trong QR (AES-256-GCM, chống phát lại và tin nhắn cũ), không có cơ sở dữ liệu riêng. Chỉ cần Internet trong vài giây ghép đôi, âm thanh vẫn truyền thẳng qua LAN và ghép đôi LAN trên Android vẫn hoạt động nếu relay không truy cập được.
- Hỗ trợ tối đa 8 micrô cùng lúc cho mỗi máy phát (Android và PC, dùng chung với micrô web), giới hạn để Wi-Fi không bị nghẽn gây trễ. Thêm Giới thiệu, Hướng dẫn sử dụng và lịch sử phiên bản kèm số phiên bản trong APK, EXE và micrô web. Chuyển micrô web sang GitHub Pages và ghép đôi trực tiếp với PC qua LAN, không cần cơ sở dữ liệu trung tâm.
- Thêm micro web năm ngôn ngữ: quét QR trên PC rồi nhấn bắt đầu, không cần cài ứng dụng; ghép đôi HTTPS và truyền âm thanh WebRTC trực tiếp trong LAN, dùng chung hai vị trí micro với Android. Sắp xếp lại bảng PC, cố định kích thước cửa sổ, hiển thị QR, mức âm và thời gian chạy; tùy chọn thu nhỏ/đóng vào khay với menu Hiện và Thoát.
- Sửa xung đột tên toàn cục giữa các script khiến giao diện PC và nút không khởi tạo. Tự bật máy chủ một lần khi mở ứng dụng bằng loa đã lưu hoặc mặc định, hiển thị lỗi và hỗ trợ dừng/thử lại thủ công; kiểm thử mọi script cùng nhau theo đúng thứ tự HTML.
- Thêm lựa chọn năm ngôn ngữ và loa micro được ghi nhớ trên PC, đổi đầu ra mà giữ kết nối mạng máy chủ; Android tìm PC bằng unicast Wi-Fi có giới hạn khi broadcast/mDNS không phản hồi và xác minh lại trước khi danh sách hết hạn.
- Thêm máy chủ Windows PC bằng Tauri 2 dùng biểu tượng Android; phát hành APK, EXE và bộ cài trong cùng Release với cùng phiên bản sau khi cả hai nền tảng dựng và kiểm thử thành công.
- Thêm mở rộng trang web không tải lại, toàn màn hình video, xử lý Quay lại trên Android mới và khóa cảm ứng cần nhấn giữ để mở.
- Thêm dịch vụ tiền cảnh giữ kết nối micro và điểm phát khi tắt màn hình/chạy nền; dừng từ thông báo hoặc xác nhận về trang chủ. Nhạc web chạy nền vẫn tùy trang.

- Hiển thị mã QR Wi-Fi tạo cục bộ trên màn hình điểm phát để micro kết nối bằng trình quét Wi-Fi của hệ thống; cập nhật hoặc ẩn mã theo trạng thái điểm phát.

- Thêm điểm phát Wi-Fi cục bộ từ máy phát nhạc với thông tin kết nối, lối tắt cài đặt hệ thống và quyền theo phiên bản Android.
- Mặc định bật độ trễ thấp với bộ đệm nhận ban đầu 15 ms và đầu ra hai burst, có thể trở về chế độ ổn định; gắn UDP micro với Wi-Fi ngay cả khi mạng không có Internet.

- Tìm máy phát nhạc bằng Android NSD/mDNS cùng UDP broadcast, xác nhận bằng unicast và hiển thị hãng, mẫu máy cùng IP.
- Hai micro có cổng tìm kiếm và phiên riêng để kết nối đồng thời và ngắt từng máy độc lập.
- Mở lại truyền tải mạng trước khi thử kết nối lại sau lỗi và thu hồi ngay vị trí micro đã hết thời gian khi có yêu cầu kết nối mới.
- Thêm kiểm thử hồi quy cho vòng đời NSD, hai micro qua UDP thật, thử lại và ngắt kết nối độc lập.
- Hỗ trợ tiếng Thái, Anh, Trung giản thể, Việt và Indonesia cho điều khiển, hướng dẫn, thông báo và kết nối; theo ngôn ngữ điện thoại hoặc chọn tại trang chủ hay cài đặt ứng dụng Android 13 trở lên.
- Thêm README năm ngôn ngữ với liên kết chuyển ngôn ngữ và tạo ghi chú phát hành từ nhật ký đã dịch đủ năm ngôn ngữ.

### [id] Bahasa Indonesia

- PC: tampilkan kode QR mikrofon web secara utuh, samakan gaya tombol Tentang & bantuan dengan pemilih bahasa, dan saat dibuka lagi tampilkan jendela yang sedang berjalan (termasuk yang tersembunyi di tray) alih-alih membuka salinan kedua.
- Dukung mikrofon web di iPhone/Safari: jika browser tidak dapat menjangkau PC langsung di LAN, pemasangan dilakukan lewat relay publik ntfy.sh dengan enkripsi ujung ke ujung memakai kunci di QR (AES-256-GCM, perlindungan pemutaran ulang dan pesan usang) tanpa basis data milik kami. Internet hanya diperlukan beberapa detik saat pemasangan, audio tetap langsung melalui LAN, dan pemasangan LAN Android tetap berjalan jika relay tidak terjangkau.
- Dukung hingga 8 mikrofon sekaligus per pemutar (Android, serta PC yang berbagi kuota dengan mikrofon web), dibatasi agar Wi-Fi tidak padat dan menambah jeda. Tambahkan Tentang, Panduan pengguna, dan riwayat versi beserta nomor versi di APK, EXE, dan mikrofon web. Pindahkan mikrofon web ke GitHub Pages dan pasangkan langsung dengan PC melalui LAN tanpa basis data pusat.
- Tambahkan mikrofon web lima bahasa: pindai QR PC lalu mulai tanpa memasang aplikasi; pemasangan HTTPS dan audio WebRTC langsung di LAN berbagi dua slot dengan Android. Rapikan panel PC dengan ukuran jendela tetap, QR, meter dan waktu aktif; opsi perkecil/tutup ke tray dengan menu Tampilkan dan Keluar.
- Perbaiki benturan nama global antar-script yang membuat dasbor PC dan tombol gagal dimulai. Mulai Host otomatis sekali saat aplikasi dibuka memakai speaker tersimpan atau default, tampilkan kesalahan, dan hormati Stop/coba lagi manual; uji semua script bersama sesuai urutan HTML asli.
- Tambahkan pilihan lima bahasa dan speaker mikrofon yang diingat pada PC; ganti output sambil mempertahankan jaringan host. Android mencari PC lewat unicast Wi-Fi terbatas saat broadcast/mDNS tidak menjawab dan memeriksa ulang host sebelum daftar kedaluwarsa.
- Tambahkan host Windows PC dengan Tauri 2 menggunakan ikon Android; terbitkan APK, EXE aplikasi, dan pemasang dalam satu Release dengan versi yang sama setelah build dan pengujian kedua platform berhasil.
- Tambahkan perluasan halaman tanpa memuat ulang, layar penuh video, penanganan Kembali Android terbaru, dan kunci sentuhan yang memerlukan tekan lama untuk membuka.
- Tambahkan layanan pemutar latar depan yang mempertahankan koneksi mikrofon dan hotspot saat layar mati/berada di latar belakang; hentikan lewat notifikasi atau konfirmasi Beranda. Pemutaran web di latar belakang tetap bergantung pada situs.

- Tampilkan kode QR Wi-Fi yang dibuat secara lokal pada layar hotspot agar mikrofon dapat bergabung lewat pemindai Wi-Fi sistem; perbarui atau sembunyikan kode sesuai status hotspot.

- Tambahkan hotspot Wi-Fi lokal dari pemutar dengan informasi koneksi, pintasan pengaturan sistem, dan izin sesuai versi Android.
- Aktifkan latensi rendah secara bawaan dengan buffer penerima awal 15 ms dan keluaran dua burst serta pilihan mode stabil; ikat UDP mikrofon ke Wi-Fi meskipun tanpa Internet.

- Temukan pemutar dengan Android NSD/mDNS bersama siaran UDP, konfirmasi lewat unicast, serta tampilkan merek, model, dan IP.
- Berikan port pencarian dan sesi terpisah untuk dua mikrofon agar dapat terhubung bersamaan dan diputus secara mandiri.
- Buka kembali transport jaringan sebelum mencoba ulang koneksi yang gagal dan segera kosongkan slot mikrofon kedaluwarsa saat ada permintaan koneksi baru.
- Tambahkan pengujian regresi untuk siklus NSD, dua mikrofon melalui UDP nyata, percobaan ulang, dan pemutusan terpisah.
- Dukung bahasa Thai, Inggris, Mandarin Sederhana, Vietnam, dan Indonesia pada kontrol, panduan, notifikasi, dan pesan koneksi; ikuti bahasa ponsel atau pilih di beranda maupun pengaturan aplikasi Android 13 ke atas.
- Tambahkan README dalam lima bahasa beserta tautan pilihan bahasa dan buat catatan rilis dari perubahan yang telah diterjemahkan ke kelima bahasa.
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