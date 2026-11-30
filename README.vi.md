# KaraokeLink

🌐 [ไทย](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · **[Tiếng Việt](README.vi.md)** · [Bahasa Indonesia](README.id.md)

[![Build](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml/badge.svg)](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml)
[![Release](https://img.shields.io/github/v/release/saycodedevelop/FREEMIC)](https://github.com/saycodedevelop/FREEMIC/releases/latest)

Biến điện thoại thành micro karaoke không dây cho những buổi hát ở nhà hay tiệc tùng.
Một điện thoại Android hoặc một PC Windows phát nhạc ra loa, và tối đa **8 điện thoại** cùng hát qua chung một Wi-Fi.
Không cần tài khoản, không có máy chủ riêng của chúng tôi: tiếng micro chỉ ở trong mạng nội bộ của bạn.

Phát triển bởi **saycode development**

**[Tải bản mới nhất](https://github.com/saycodedevelop/FREEMIC/releases/latest)** · [Lịch sử phiên bản](CHANGELOG.md)

| Dùng trên | Tải về / mở |
|---|---|
| 📱 Điện thoại Android 9 trở lên (máy phát nhạc và micro) | `KaraokeLink-<version>.apk` từ [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 💻 PC Windows x64 (máy phát nhạc) | Bộ cài `…-windows-x64-setup.exe` hoặc `…-windows-x64.exe` chạy trực tiếp, từ [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 🎤 Micro web cho iPhone hoặc Android (không cần cài, dùng với PC) | [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/) · mở bằng cách quét mã QR trong ứng dụng PC |

## Ảnh màn hình

<table><tr>
<td><img src="docs/screenshots/home.png" width="185" alt="Chọn máy phát nhạc hoặc micro"></td>
<td><img src="docs/screenshots/microphone.png" width="185" alt="Màn hình micro khi đã kết nối"></td>
<td><img src="docs/screenshots/mixer.png" width="185" alt="Bộ trộn âm thanh"></td>
<td><img src="docs/screenshots/getting-started.png" width="185" alt="Hướng dẫn bắt đầu ba bước"></td>
</tr></table>

Màn hình ứng dụng Android với dữ liệu mẫu và giao diện tiếng Thái.

## Bắt đầu

**1. Điện thoại Android làm máy phát nhạc + điện thoại Android làm micro**

1. Cài cùng một APK trên mọi điện thoại và kết nối tất cả vào cùng một Wi-Fi.
2. Trên điện thoại nối với loa, nhấn **Mở máy phát nhạc**, tìm bài hát (hoặc dán liên kết HTTPS) rồi bấm phát video.
3. Trên điện thoại của từng người hát, nhấn **Dùng điện thoại này làm micrô**, cho phép micro và thông báo, chọn máy phát rồi chờ **Micrô sẵn sàng**.

**2. PC Windows làm máy phát nhạc + điện thoại làm micro**

1. Cài và mở KaraokeLink trên PC; máy chủ (Host) tự bật. Khi Windows Firewall hỏi, hãy cho phép trên mạng Riêng tư (Private).
2. Điện thoại Android có ứng dụng: nhấn **Dùng điện thoại này làm micrô** rồi chọn **KaraokeLink PC**.
3. Điện thoại không cài ứng dụng (iPhone hoặc Android): quét mã QR trên màn hình PC để mở micro web.
4. Phát nhạc trên PC bằng bất kỳ ứng dụng hoặc trình duyệt nào (YouTube, Spotify…). Windows trộn nhạc với micro.

**3. Micro web trên iPhone hoặc Android (cần ứng dụng PC)**

1. Kết nối điện thoại vào cùng Wi-Fi với PC và quét mã QR của PC (iPhone dùng Camera, Android dùng Chrome).
2. Nhấn **Bật micro** và cho phép micro (trên Chrome Android, cho phép thêm quyền truy cập Mạng cục bộ).
3. Giữ trang mở và ở phía trước trong lúc hát.

Trên Android, lần đầu sẽ có hướng dẫn 3 bước. Có thể bỏ qua và mở lại bất cứ lúc nào bằng nút **?** ở phía trên.

---

_Nhấn vào một mục bên dưới để xem chi tiết._

<details>
<summary><b>Tìm máy phát nhạc và kết nối bằng IP</b></summary>

Điện thoại micro tự tìm máy phát và PC trong cùng Wi-Fi (mDNS, UDP broadcast, và nếu không ai trả lời thì quét unicast ngắn trong dải mạng Wi-Fi). Danh sách hiện hãng, mẫu máy và IP của từng máy. Tìm PC theo cách này có thể mất vài giây.

Nếu không thấy máy phát:

1. Kiểm tra máy phát đang mở và hai thiết bị dùng cùng Wi-Fi, rồi nhấn **Tìm lại**.
2. Trên máy phát Android, nhấn vào ô trạng thái để xem IP. Trên PC, IP nằm ở mục **Kết nối bằng IP**.
3. Trên điện thoại micro, mở **Kết nối bằng IP** và nhập địa chỉ đó.

Wi-Fi khách, chế độ cách ly AP/client, một số điểm phát di động và VPN sẽ chặn các thiết bị nói chuyện với nhau.

</details>

<details>
<summary><b>Micro web (iPhone và Android)</b></summary>

Micro web là trang [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/). Nó **chỉ dùng với ứng dụng PC Windows** (không dùng với máy phát Android). Mở bằng cách quét mã QR trong ứng dụng PC: mã chứa địa chỉ mạng nội bộ của PC và một khóa dùng một lần. Trang có Bắt đầu, Tắt tiếng, Dừng, thanh chỉnh độ khuếch đại, đồng hồ mức âm và năm ngôn ngữ.

- **Android (Chrome):** trang kết nối thẳng tới PC trong mạng LAN. Lần đầu Chrome xin quyền **Mạng cục bộ (Local Network)**; hãy cho phép cùng với micro.
- **iPhone (Safari):** Safari không cho trang truy cập thẳng PC trong LAN, nên việc ghép đôi đi qua relay công cộng [ntfy.sh](https://ntfy.sh). Tin nhắn ghép đôi được mã hóa đầu cuối (AES-256-GCM) bằng khóa trong mã QR, nên relay chỉ thấy dữ liệu không đọc được. Cả điện thoại và PC cần Internet trong vài giây đó. Hỗ trợ iPhone là tính năng mới.
- **Cả hai cách** chỉ cần Internet để mở trang và ghép đôi. Âm thanh đi thẳng từ điện thoại tới PC qua mạng nội bộ (WebRTC, có mã hóa), không qua máy chủ STUN/TURN.
- ntfy.sh giới hạn dùng ẩn danh theo IP công cộng (hiện khoảng 250 tin nhắn mỗi ngày). Mỗi lần ghép đôi iPhone dùng 3 tin nhắn, nên một gia đình dùng chung một đường Internet ghép được khoảng 80 lần iPhone mỗi ngày. Ghép đôi trực tiếp trên Android không tốn hạn mức này.
- Giữ trang ở phía trước khi hát; khóa màn hình hoặc chuyển ứng dụng có thể làm trình duyệt dừng micro. Khi đang hoạt động, trang sẽ xin trình duyệt giữ màn hình sáng.
- Mỗi lần bật lại Host sẽ tạo mã QR mới. Nếu PC vừa khởi động lại, hãy quét lại.

</details>

<details>
<summary><b>Ứng dụng PC Windows</b></summary>

- **Yêu cầu:** Windows x64. Bộ cài (`…-windows-x64-setup.exe`) tự lo Microsoft Edge WebView2; bản chạy trực tiếp `…-windows-x64.exe` cần máy đã có WebView2.
- **Tường lửa:** khi Windows hỏi, cho phép KaraokeLink trên mạng **Riêng tư (Private)** và đặt Wi-Fi của PC là mạng Riêng tư. Ứng dụng dùng UDP 40100 (điều khiển), 40101 (tìm kiếm), 40102 (âm thanh micro Android), TCP 40103 (ghép đôi micro web) và UDP 5353 (mDNS). Âm thanh micro web dùng WebRTC trên các cổng UDP động.
- **Host** tự bật khi mở ứng dụng. Tắt công tắc **Chạy máy chủ** để giải phóng loa và mạng; máy chủ giữ trạng thái tắt cho đến khi bạn bật lại.
- **Loa cho micro:** chọn loa phát tiếng micro (được ghi nhớ). Nhấn **Làm mới thiết bị** sau khi cắm loa USB. Loa cần hỗ trợ âm thanh 48 kHz. Có thể đổi khi Host đang chạy; có thể mất tiếng trong chốc lát.
- **Âm lượng micro tổng** (0–200%) chỉnh mức của tất cả micro cùng lúc. Mỗi người hát tự chỉnh âm lượng và hiệu ứng trên điện thoại của mình.
- **Công tắc Âm thanh micro:** tắt để tắt tiếng mọi micro trên PC ngay lập tức mà không ngắt kết nối ai (hiện nhãn **Đã tắt tiếng trên PC**). Sau khi mở lại ứng dụng, micro luôn có tiếng.
- **Nhạc:** phát nhạc bằng bất kỳ ứng dụng hoặc trình duyệt nào trên PC. Windows trộn nhạc và micro.
- **Khay hệ thống:** khi bật **Đóng / thu nhỏ vào khay hệ thống** (mặc định), đóng hoặc thu nhỏ sẽ ẩn cửa sổ và Host vẫn chạy. Nhấn biểu tượng ở khay hoặc chọn **Hiện KaraokeLink** để mở lại, chọn **Thoát** để tắt hẳn.
- **Chỉ một bản:** mở KaraokeLink lần nữa sẽ đưa cửa sổ đang chạy lên trước (kể cả khi đang ẩn trong khay) thay vì mở bản thứ hai.
- PC không tạo điểm phát Wi-Fi; hãy dùng router hoặc Điểm phát sóng di động của Windows. PC chỉ nhận âm thanh nên không cần quyền micro.

Chi tiết thêm (tiếng Anh): [desktop/README.md](desktop/README.md)

</details>

<details>
<summary><b>Tối đa 8 micro và lý do giới hạn</b></summary>

Một máy phát (điện thoại Android hoặc PC) nhận tối đa **8 micro** cùng lúc. Trên PC, micro Android và micro web dùng chung 8 chỗ này. Máy phát hiện số micro đang kết nối (ví dụ **3/8**); micro thứ 9 sẽ được báo là máy phát đã đầy. Mỗi micro kết nối và dừng riêng.

Vì sao là 8: mỗi micro gửi liên tục 200 gói mỗi giây, mỗi gói 504 byte (5 ms âm thanh mono 48 kHz), tức khoảng 0,8 Mbps âm thanh và khoảng 1 Mbps trên Wi-Fi khi tính cả phần đầu gói. Tám micro là khoảng 8 Mbps lưu lượng liên tục, nhạy với độ trễ. Nhiều hơn nữa thì Wi-Fi gia đình thông thường dễ bị rè và trễ hơn. Khi nhiều người cùng hát, hãy ở gần router, dùng 5 GHz nếu có và tránh mạng khách đông người.

</details>

<details>
<summary><b>Tắt màn hình và chạy nền (Android)</b></summary>

- **Điện thoại micro:** sau khi kết nối, có thể tắt màn hình hoặc mở ứng dụng khác và vẫn hát tiếp. Thông báo cho biết micro đang hoạt động. Nhấn **Tắt tiếng micrô** trong ứng dụng để tạm tắt giọng mà vẫn giữ kết nối (nhấn lần nữa để hát tiếp). Muốn kết thúc, nhấn **Ngắt kết nối** trong ứng dụng hoặc **Dừng micrô** trong thông báo.
- **Điện thoại máy phát:** dịch vụ nền giữ micro, mạng và điểm phát của ứng dụng khi tắt màn hình hoặc mở ứng dụng khác. Dừng bằng **Dừng máy phát nhạc** trong thông báo hoặc xác nhận về Trang chủ. Một số trang nhạc tự tạm dừng khi chạy nền; muốn nhạc phát tiếp, hãy dùng **Khóa cảm ứng** thay vì tắt màn hình.
- Cả micro và máy phát đều không tự chạy lại sau khi khởi động lại máy hoặc khi Android đóng ứng dụng.

</details>

<details>
<summary><b>Điểm phát của máy phát và mã QR Wi-Fi (Android)</b></summary>

Không có Wi-Fi chung? Để máy phát tự tạo: **Cài đặt âm thanh → Điểm phát Wi-Fi của máy phát nhạc → Tạo Wi-Fi từ máy phát nhạc**. Cho phép quyền được yêu cầu (Thiết bị lân cận trên Android 13+, Vị trí trên Android cũ hơn). Màn hình sẽ hiện tên Wi-Fi, mật khẩu và **mã QR Wi-Fi**.

Trên từng điện thoại micro, mở cài đặt Wi-Fi, nhấn nút quét QR, quét mã rồi xác nhận. Nếu được hỏi, hãy giữ kết nối dù không có Internet. Sau đó quay lại KaraokeLink và chọn máy phát. Mã được tạo ngay trên điện thoại; KaraokeLink không cần quyền camera.

- Điểm phát này không chia sẻ Internet. Nhạc trực tuyến trên máy phát có thể cần dữ liệu di động, và một số máy sẽ ngắt Wi-Fi hiện tại.
- Muốn chia sẻ Internet hoặc dùng 5 GHz, hãy dùng **Mở cài đặt điểm phát hệ thống**.
- Điểm phát của điện thoại có thể nhận ít hơn 8 thiết bị.
- Điểm phát tắt khi bạn dừng máy phát hoặc về Trang chủ.

</details>

<details>
<summary><b>Chế độ độ trễ thấp (máy phát Android)</b></summary>

**Chế độ độ trễ thấp** bật sẵn (trong **Cài đặt âm thanh** của máy phát). Bộ đệm nhận bắt đầu ở 15 ms thay vì 30 ms và bộ đệm đầu ra dùng 2 burst thay vì 4. Bộ đệm vẫn tự tăng khi mạng không ổn định. Đây là kích thước bộ đệm, không phải tổng độ trễ từ miệng tới loa.

Ứng dụng PC cũng có tùy chọn **Micro độ trễ thấp** trong phần cài đặt (bật sẵn); hãy tắt nếu tiếng trên loa PC bị rè.

Nếu tiếng bị rè hoặc ngắt quãng, hãy tắt chế độ này. Khi so sánh độ trễ, đặt **Thêm độ trễ micrô** về 0 và tắt vọng/vang trên micro. Mẹo khác: [hướng dẫn kiểm tra độ trễ (tiếng Thái)](docs/LATENCY.md).

</details>

<details>
<summary><b>Toàn màn hình và khóa cảm ứng (máy phát Android)</b></summary>

- **Toàn màn hình** (góc dưới bên phải trang nhạc) phóng to trang mà không tải lại bài hát. Nút toàn màn hình của video cũng dùng được. Nhấn Quay lại để thoát; micro vẫn kết nối.
- **Khóa cảm ứng** phủ một lớp đen lên màn hình, chạm và nút Quay lại đều không có tác dụng. Nhấn giữ **Nhấn giữ để mở khóa** để thoát. Nút nguồn vẫn tắt màn hình được.

</details>

<details>
<summary><b>Âm thanh, mạng và giới hạn</b></summary>

- Trên điện thoại micro: âm lượng, vọng (echo) và vang (reverb), cùng **Cài đặt giọng hát nâng cao** (cổng nhiễu, tắt sẵn; độ trễ và phản hồi của echo; trầm, trung, cao). Chọn micro trong máy, có dây hoặc USB ở **Cài đặt micrô và thiết bị** trước khi kết nối.
- Trên máy phát Android: **Cài đặt âm thanh** có **Bộ trộn âm thanh** (âm lượng micrô tổng và âm lượng nhạc trên trang hỗ trợ), chọn loa và thông tin mạng.
- Hát trực tiếp nên dùng loa có dây hoặc USB. **Bluetooth gây trễ** tùy thiết bị và không loại bỏ được; **Thêm độ trễ micrô** chỉ có thể thêm độ trễ.
- Máy phát làm dịu các trục trặc mạng (sắp xếp lại gói, bộ đệm thích ứng, làm mờ khi mất gói ngắn, bù lệch đồng hồ), nhưng Wi-Fi đông vẫn có thể gây mất tiếng.
- Số RTT và hàng đợi trong cài đặt nâng cao mô tả mạng, không phải độ trễ từ miệng tới loa.
- **Âm thanh micro Android không được mã hóa** trong LAN (UDP thường). Hãy dùng trong mạng tin cậy. Âm thanh micro web được WebRTC (DTLS) mã hóa.
- Wi-Fi khách, cách ly AP/client và VPN có thể chặn việc tìm thiết bị và âm thanh.
- Nhạc đến từ các trang web mở trong ứng dụng; một số trang giới hạn phát trong ứng dụng, khi chạy nền hoặc toàn màn hình. Chỉ mở được liên kết HTTPS.

</details>

<details>
<summary><b>Quyền riêng tư</b></summary>

- Không cần tài khoản, không đăng nhập và không có cơ sở dữ liệu riêng của chúng tôi.
- Tiếng micro chỉ đi trong mạng nội bộ của bạn, từ điện thoại tới máy phát.
- Internet được dùng cho các trang nhạc bạn mở, để tải trang micro web (do GitHub Pages phục vụ) và, với iPhone/Safari, cho vài giây ghép đôi được mã hóa qua ntfy.sh.
- Ứng dụng PC chỉ nhận âm thanh và không bao giờ xin quyền micro.

</details>

<details>
<summary><b>Ngôn ngữ</b></summary>

Ứng dụng Android, ứng dụng PC và micro web có tiếng Thái, Anh, Trung giản thể, Việt và Indonesia.

- **Android:** theo ngôn ngữ điện thoại (dùng tiếng Anh nếu không hỗ trợ). Chọn **Ngôn ngữ** ở Trang chủ hoặc dùng cài đặt ngôn ngữ ứng dụng của Android 13+. Hãy đổi trước khi bắt đầu.
- **PC:** chọn ngôn ngữ ở đầu cửa sổ (Theo hệ thống hoặc một trong năm ngôn ngữ); lựa chọn được ghi nhớ.
- **Micro web:** theo ngôn ngữ trình duyệt; đổi bằng ô chọn ở đầu trang.

</details>

<details>
<summary><b>Giới thiệu, Hướng dẫn sử dụng và Lịch sử phiên bản trong ứng dụng</b></summary>

- **Android:** ở Trang chủ, bên dưới hai vai trò: **Hướng dẫn sử dụng**, **Lịch sử phiên bản** và **Giới thiệu KaraokeLink** (số phiên bản và liên kết).
- **PC:** nút **Giới thiệu & trợ giúp** ở đầu cửa sổ, với các thẻ Giới thiệu, Hướng dẫn sử dụng và Lịch sử phiên bản.
- **Micro web:** các liên kết ở cuối trang.

Lịch sử phiên bản ở cả ba nơi được đọc từ [CHANGELOG.md](CHANGELOG.md) và hiển thị theo ngôn ngữ của ứng dụng.

</details>

<details>
<summary><b>Cài đặt và nâng cấp</b></summary>

- Tải từ [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest): `KaraokeLink-<version>.apk`, `KaraokeLink-<version>-windows-x64-setup.exe`, `KaraokeLink-<version>-windows-x64.exe` và `SHA256SUMS.txt` để kiểm tra.
- APK là bản release ký bằng khóa cố định. Bản xem trước cũ dùng khóa khác nên cần gỡ một lần; sau đó các bản mới cài đè bình thường.
- Dùng cùng một phiên bản trên PC và mọi điện thoại.

</details>

<details>
<summary><b>Dành cho nhà phát triển</b></summary>

**Android** (`app/`): JDK 17 hoặc 21 (Gradle 8.11 không chạy trên JDK 25), Android SDK 35, NDK 27.0.12077973 và CMake 3.22.1. Đặt `JAVA_HOME` và `ANDROID_HOME`, rồi chạy:

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
```

Debug APK: `app/build/outputs/apk/debug/app-debug.apk`.

**PC Windows** (`desktop/`, Tauri 2): Rust stable (MSVC), Visual Studio C++ Build Tools kèm Windows SDK, WebView2 và Node.js LTS.

```powershell
cd desktop
npm ci
npm run dev        # bản dựng phát triển
npm test           # kiểm thử giao thức và âm thanh native (Rust)
npm run test:ui    # kiểm thử giao diện
npm run build      # EXE phát hành + bộ cài NSIS
```

Dựng cả hai từ thư mục gốc: `powershell -File scripts/build.ps1` (`-Target Android` hoặc `-Target Desktop` để dựng một).

**Micro web** (`web-mic/`): Node 24+, `npm test` và `npm run build` (sao chép `public/` sang `dist/`).

**Quy trình phát hành:** mỗi lần push lên `main` sẽ chọn một số phiên bản chung, dựng và kiểm thử Android và Windows song song, và chỉ khi tất cả đều đạt mới tạo một GitHub Release gồm APK đã ký, hai tệp EXE, `SHA256SUMS.txt` và ghi chú năm ngôn ngữ lấy từ phần `[Unreleased]` của [CHANGELOG.md](CHANGELOG.md). Pull request chỉ dựng và kiểm thử. Micro web được triển khai lên GitHub Pages bằng workflow riêng.

Tài liệu: [Kiến trúc](docs/ARCHITECTURE.md) · [Giao thức LAN (tiếng Thái)](docs/PROTOCOL.md) · [Kiểm thử trên máy thật](docs/TESTING.md) · [Quy trình phát hành (tiếng Anh)](docs/RELEASING.md) · [Kiểm tra độ trễ (tiếng Thái)](docs/LATENCY.md) · [Hướng dẫn người dùng (tiếng Thái)](docs/USER_GUIDE.md) · [Ứng dụng PC (tiếng Anh)](desktop/README.md) · [Micro web (tiếng Anh)](web-mic/README.md)

</details>
