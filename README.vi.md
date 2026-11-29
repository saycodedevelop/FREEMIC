# KaraokeLink

🌐 [ไทย](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · **[Tiếng Việt](README.vi.md)** · [Bahasa Indonesia](README.id.md)

Biến điện thoại thành micro không dây và phát karaoke trên máy khác qua cùng Wi-Fi. Một máy phát nhạc hỗ trợ **tối đa 8 micro cùng lúc**. Cài cùng APK trên mọi máy. Yêu cầu Android 9 trở lên.

**[Tải bản mới nhất](https://github.com/saycodedevelop/FREEMIC/releases/latest)** · [Nhật ký thay đổi đa ngôn ngữ](CHANGELOG.md)

| Dùng trên | Tải / mở |
|---|---|
| 📱 Điện thoại Android (máy phát + micro) | [APK](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 💻 PC Windows (phát micro qua loa PC) | [Bộ cài hoặc EXE](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 🎤 Micro web (không cần cài) | [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/) · Quét QR từ ứng dụng PC |

Tối đa **8 micro** cùng lúc mỗi máy phát · ứng dụng có **Hướng dẫn · Giới thiệu · Lịch sử phiên bản**

## Giao diện

![Chọn máy phát nhạc hoặc micro](docs/screenshots/home.png)

[Micro](docs/screenshots/microphone.png) · [Bộ trộn](docs/screenshots/mixer.png) · [Hướng dẫn](docs/screenshots/getting-started.png)

Ảnh dựng bằng Android với trạng thái mô phỏng và chữ tiếng Thái. [Hướng dẫn sử dụng (tiếng Thái)](docs/USER_GUIDE.md).

## Bắt đầu

1. Cài APK trên máy phát nhạc và từng máy micro; kết nối tất cả vào cùng Wi-Fi.
2. Trên điện thoại nối loa, chọn **Mở trình phát nhạc**, rồi tìm bài hát hoặc dán liên kết HTTPS.
3. Trên từng máy dùng để hát, chọn **Dùng điện thoại này làm mic**, cấp quyền micro/thông báo và chọn cùng máy phát nhạc.

Có thể bỏ qua hướng dẫn lần đầu và mở lại bằng nút **?** trên mọi màn hình.

---

_Nhấn vào mục bên dưới để mở chi tiết._

<details>
<summary><b>Tìm máy phát nhạc và kết nối micro</b></summary>

Ứng dụng dùng Android NSD/mDNS cùng UDP broadcast và xác nhận máy phát nhạc bằng thăm dò unicast. Kết quả hiển thị hãng, mẫu máy và IP. Số micro đã kết nối hiển thị trên tổng 8 (ví dụ **2/8**); dừng một micro không ngắt các máy còn lại. Giới hạn giúp Wi-Fi không bị nghẽn: mỗi micro dùng khoảng 1 Mbps, nên ở gần bộ định tuyến hoặc dùng 5 GHz khi nhiều người hát.

Nếu không tìm thấy, chạm trạng thái máy phát nhạc để xem IP, rồi chọn **Kết nối bằng IP** trên micro. Wi-Fi khách, cách ly AP/thiết bị, một số điểm phát sóng và VPN có thể chặn liên lạc; mạng phải cho phép các thiết bị truy cập nhau.

</details>

<details>
<summary><b>Hát khi màn hình micro tắt</b></summary>

Micro đã kết nối tiếp tục gửi âm thanh khi tắt màn hình hoặc chuyển ứng dụng. Dừng từ thông báo hoặc nút **Dừng micro** trong ứng dụng. Không tự ghi âm lại sau khi khởi động lại máy hoặc tiến trình bị đóng.

Máy phát nhạc giữ âm thanh và kết nối micro khi chạy nền; nhạc của một số trang có thể tạm dừng theo chính sách của trang.

</details>

<details>
<summary><b>Âm thanh và mạng</b></summary>

- Mỗi micro có gain và hiệu ứng riêng. Noise gate mặc định tắt; có thể bật trong cài đặt nâng cao.
- Có sắp xếp lại gói tin, bộ đệm thích ứng, giảm âm khi mất gói ngắn và bù trôi đồng hồ âm thanh.
- Nên dùng loa có dây hoặc USB để hát trực tiếp. Bluetooth có độ trễ tùy thiết bị và có thể giật âm.
- Âm lượng nhạc HTML5 chỉ điều chỉnh được trên trang hỗ trợ. Android trộn nhạc và âm thanh micro.
- RTT và hàng đợi không đo độ trễ từ miệng đến loa. Thêm độ trễ không loại bỏ độ trễ Bluetooth.
- Âm thanh micro trong LAN hiện chưa mã hóa; hãy dùng mạng tin cậy.

</details>

<details>
<summary><b>Ngôn ngữ</b></summary>

Hỗ trợ tiếng Thái, Anh, Trung giản thể, Việt và Indonesia. Ứng dụng theo ngôn ngữ điện thoại, dùng tiếng Anh nếu không hỗ trợ. Chọn **Ngôn ngữ** tại trang chủ hoặc dùng cài đặt ngôn ngữ ứng dụng trên Android 13 trở lên. Đổi ngôn ngữ trước khi bắt đầu phiên. Ghi chú phát hành có đủ năm ngôn ngữ.

</details>

<details>
<summary><b>Điểm phát của máy phát nhạc và độ trễ thấp</b></summary>

Trên máy phát nhạc, mở **Cài đặt âm thanh → Điểm phát Wi-Fi của máy phát nhạc → Tạo Wi-Fi từ máy phát nhạc**. Cấp quyền và kết nối từng micro vào tên Wi-Fi cùng mật khẩu được hiển thị. Quay lại ứng dụng micro và chọn máy phát nhạc. Hỗ trợ tối đa 8 micro; điểm phát trên điện thoại có thể giới hạn số thiết bị ít hơn. Dịch vụ giữ điểm phát khi Activity được tạo lại và giải phóng khi phiên phát nhạc dừng.

Điểm phát cục bộ không chia sẻ Internet; nhạc trực tuyến có thể cần dữ liệu di động và một số máy ngắt Wi-Fi trước đó. Dùng cài đặt hệ thống để chia sẻ Internet hoặc chọn 5 GHz.

**Chế độ độ trễ thấp** mặc định bật, giảm bộ đệm nhận ban đầu từ 30 xuống 15 ms và bộ đệm đầu ra từ bốn xuống hai burst; vẫn thích ứng với jitter và kích thước callback. Đây không phải độ trễ từ miệng đến loa đo thực tế. Tắt chế độ nếu âm thanh rè hoặc ngắt. Khi so sánh, đặt độ trễ thêm bằng 0 và tắt echo/reverb micro. Điểm phát có thể giảm dao động mạng nhưng không loại bỏ độ trễ phần cứng âm thanh.

[Hướng dẫn kiểm tra độ trễ (tiếng Thái)](docs/LATENCY.md)

Khi điểm phát sẵn sàng, màn hình hiển thị **mã QR Wi-Fi**. Trên từng máy micro, mở cài đặt Wi-Fi, quét mã trên máy phát nhạc, xác nhận kết nối rồi quay lại KaraokeLink để chọn máy phát nhạc. Mã được tạo cục bộ và cập nhật theo thông tin điểm phát, không cần cấp quyền camera cho ứng dụng.

</details>

<details>
<summary><b>Toàn màn hình, khóa cảm ứng và tắt màn hình máy phát nhạc</b></summary>

Nhấn **Toàn màn hình** ở góc dưới bên phải khung web để mở rộng trang hiện tại mà không tải lại. Nút toàn màn hình video trên web cũng được hỗ trợ. Quay lại khôi phục bố cục mà không ngắt micro.

**Khóa cảm ứng** hiển thị lớp đen chống chạm nhầm. Chạm nhanh và Quay lại không đóng lớp này; nhấn giữ **Nhấn giữ để mở khóa**. Nút nguồn vẫn tắt được màn hình.

Dịch vụ tiền cảnh của máy phát nhạc giữ âm thanh micro, mạng và điểm phát khi tắt màn hình, đổi ứng dụng hoặc Activity được tạo lại. Dừng từ thông báo **Dừng máy phát nhạc** hoặc xác nhận về trang chủ. Một số trang tạm dừng nhạc chạy nền/tắt màn hình; khóa cảm ứng giữ trang ở tiền cảnh. Không bảo đảm nhạc web tiếp tục sau khi Activity bị hủy. Phiên không tự khởi động lại sau khi tiến trình bị đóng hoặc máy khởi động lại.

</details>

<details>
<summary><b>Windows PC Host</b></summary>

Có thêm [máy chủ Windows PC](desktop/README.md) nhận tối đa 8 micro (Android và web cộng lại). Khi đẩy lên main, CI dựng và kiểm tra cả hai nền tảng; sau khi thành công, cùng một GitHub Release cung cấp APK, EXE Windows x64, bộ cài và SHA256SUMS.txt với cùng số phiên bản.

Micro web: quét QR trên PC, nhấn bắt đầu và cho phép dùng micro, không cần cài ứng dụng. Internet dùng để mở trang và ghép đôi; âm thanh truyền trực tiếp qua LAN. Điện thoại và PC phải cùng bộ định tuyến; giữ trang ở tiền cảnh. Web và Android dùng chung 8 vị trí. Việc ghép đôi diễn ra trực tiếp giữa trang GitHub Pages và PC qua LAN, không có cơ sở dữ liệu riêng. iPhone/Safari không gọi được PC trong LAN từ trang HTTPS nên ghép đôi qua relay công cộng ntfy.sh, mã hóa đầu cuối bằng khóa trong QR (relay chỉ thấy dữ liệu không đọc được); cần Internet vài giây và âm thanh vẫn ở trong LAN. Bảng PC cố định kích thước có mức âm, QR và tùy chọn thu nhỏ/đóng vào khay; nhấn biểu tượng để mở lại hoặc chọn Thoát.

</details>

<details>
<summary><b>Cài đặt và phát triển</b></summary>

Tệp chính thức là `KaraokeLink-<version>.apk` ký bằng khóa phát hành cố định, kèm `SHA256SUMS.txt`. Bản xem trước cũ dùng khóa khác nên cần gỡ một lần; các bản chính thức sau có thể cập nhật trực tiếp.

Dùng JDK 17 hoặc 21, Android SDK 35, NDK 27.0.12077973 và CMake 3.22.1. Đặt `JAVA_HOME` và `ANDROID_HOME`, rồi chạy:

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
```

APK gỡ lỗi: `app/build/outputs/apk/debug/app-debug.apk`.

[Kiến trúc (Thái/Anh)](docs/ARCHITECTURE.md) · [Giao thức LAN (Thái)](docs/PROTOCOL.md) · [Kiểm thử thiết bị (Thái/Anh)](docs/TESTING.md) · [Quy trình phát hành (Anh)](docs/RELEASING.md)

</details>
