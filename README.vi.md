# KaraokeLink

🌐 [English](README.md) · [ไทย](README.th.md) · [简体中文](README.zh-CN.md) · **[Tiếng Việt](README.vi.md)** · [Bahasa Indonesia](README.id.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md)

[![Build](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml/badge.svg)](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml)
[![Release](https://img.shields.io/github/v/release/saycodedevelop/FREEMIC)](https://github.com/saycodedevelop/FREEMIC/releases/latest)

Bộ trộn karaoke không dây làm từ điện thoại, cho buổi hát tại nhà hoặc tiệc.
Một điện thoại Android hoặc PC Windows là **Máy chính**: nối với loa và trộn tối đa **8 kênh**.
Các điện thoại khác là **Máy gửi âm thanh**: mỗi máy gửi **Micrô** hoặc **Nhạc/nhạc cụ** từ ứng dụng trên máy qua cùng một Wi-Fi.
Không cần tài khoản, không có máy chủ riêng của chúng tôi: âm thanh luôn ở trong mạng nội bộ của bạn.

Phát triển bởi **saycode development** · 💵 [Ủng hộ nhà phát triển](docs/SUPPORT.md)

Giấy phép [MIT](LICENSE) · [Chính sách ký mã](CODE_SIGNING_POLICY.md) · [Chính sách quyền riêng tư](docs/PRIVACY.md#vi) · [Điều khoản sử dụng](docs/TERMS.md#vi) · Nếu Windows hiện "Windows protected your PC", chọn **More info → Run anyway** (tệp chưa được ký bằng chứng chỉ, đang được xử lý)

**[Tải bản mới nhất](https://github.com/saycodedevelop/FREEMIC/releases/latest)** · [Lịch sử phiên bản](CHANGELOG.md)

| Dùng trên | Tải về / mở |
|---|---|
| 📱 Điện thoại Android 9+ (máy chính và máy gửi âm thanh; gửi nhạc cần Android 10+) | `KaraokeLink-<version>.apk` từ [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 💻 PC Windows x64 (máy chính) | Trình cài đặt `…-windows-x64-setup.exe` hoặc bản chạy ngay `…-windows-x64.exe` từ [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 🎤 Micrô web cho iPhone hoặc Android (không cần cài, dùng với máy chính PC) | [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/) · mở bằng cách quét mã QR trong ứng dụng PC |

## Ảnh màn hình

<table><tr>
<td><img src="docs/screenshots/android-start-en.png" width="185" alt="Màn hình đầu: chọn Máy chính hoặc Máy gửi âm thanh"></td>
<td><img src="docs/screenshots/android-mixer-en.png" width="185" alt="Bộ trộn của máy chính Android"></td>
<td><img src="docs/screenshots/android-mic-en.png" width="185" alt="Máy gửi micrô khi đã kết nối"></td>
<td><img src="docs/screenshots/android-music-en.png" width="185" alt="Máy gửi Nhạc/nhạc cụ"></td>
</tr></table>

<table><tr>
<td><img src="docs/screenshots/pc-mixer-en.png" width="560" alt="Bộ trộn của máy chính PC"></td>
<td><img src="docs/screenshots/web-mic-en.png" width="185" alt="Micrô web"></td>
</tr></table>

Ứng dụng Android, ứng dụng PC và micrô web được dựng với dữ liệu mẫu (giao diện tiếng Anh) · [Hướng dẫn sử dụng (tiếng Thái)](docs/USER_GUIDE.md)

## Bắt đầu

**1. Điện thoại Android làm máy chính + điện thoại Android làm máy gửi âm thanh**

1. Cài cùng một APK trên mọi điện thoại và kết nối tất cả vào cùng một Wi-Fi (không có Wi-Fi? máy chính có thể tự tạo trong thẻ **Kết nối**).
2. Trên điện thoại nối với loa, chạm **Dùng làm máy chính** và để ứng dụng mở. Mỗi máy gửi kết nối vào sẽ có kênh riêng trong thẻ **Bộ trộn**.
3. Trên điện thoại của người hát, chạm **Dùng làm máy gửi âm thanh** → **Gửi micrô**, cho phép micrô và thông báo, chọn máy chính rồi chờ **Micrô sẵn sàng**.
4. Trên điện thoại phát nhạc (Android 10+), chạm **Dùng làm máy gửi âm thanh** → **Gửi nhạc/nhạc cụ**, chọn máy chính, chạm **Bắt đầu ngay** khi Android hỏi chia sẻ màn hình, rồi phát nhạc trong bất kỳ ứng dụng nào.

**2. PC Windows làm máy chính + máy gửi Android và micrô web**

1. Cài và mở KaraokeLink trên PC. Ứng dụng tự bắt đầu nhận âm thanh. Khi Windows Firewall hỏi, hãy cho phép trên mạng Riêng tư (Private), rồi chọn **Loa đầu ra**.
2. Điện thoại Android có ứng dụng: chạm **Dùng làm máy gửi âm thanh**, chọn **Micrô** hoặc **Nhạc/nhạc cụ**, rồi chọn **KaraokeLink PC**.
3. Điện thoại không cài ứng dụng (iPhone hoặc Android): quét mã QR trong thẻ **Quét để kết nối** trên màn hình PC để mở micrô web.
4. Phát nhạc trên PC bằng bất kỳ ứng dụng hay trình duyệt nào (YouTube, Spotify...) và Windows sẽ trộn cùng đầu ra của bộ trộn, hoặc gửi nhạc từ điện thoại dưới dạng **Nhạc/nhạc cụ**.

**3. Micrô web trên iPhone hoặc Android (cần máy chính PC)**

1. Kết nối điện thoại vào cùng Wi-Fi với PC và quét mã QR trên PC (iPhone dùng Camera, Android dùng Chrome).
2. Chạm **Bật micrô** và cho phép micrô (trên Chrome Android, cho phép cả quyền truy cập Mạng cục bộ/Local Network).
3. Giữ trang mở và ở phía trước trong suốt lúc hát.

Trên Android, lần đầu ứng dụng hiển thị hướng dẫn 3 bước. Có thể bỏ qua, và mở lại bất cứ lúc nào bằng nút **?** ở trên cùng.

---

_Chạm vào một chủ đề bên dưới để mở rộng._

<details>
<summary><b>Máy chính, máy gửi âm thanh và kênh</b></summary>

- **Máy chính** được nối với loa (điện thoại Android hoặc PC Windows). Nó nhận âm thanh từ mọi máy gửi và trộn ra loa. Máy chính không có trình phát nhạc tích hợp.
- **Máy gửi âm thanh** gửi một kênh tới máy chính: **Micrô** (APK hoặc micrô web) hoặc **Nhạc/nhạc cụ** (APK trên Android 10+).
- Mỗi kênh trong bộ trộn hiển thị loại (micrô hoặc nhạc), IP, đồng hồ mức và bộ đệm ước tính (≈ ms). Chỉnh âm lượng từ 0 đến 200% và chạm **Tắt tiếng** để tắt kênh đó mà không ngắt kết nối. Máy gửi mới vào một kênh bắt đầu ở 100% và không tắt tiếng.
- **Âm lượng tổng** phía trên các kênh chỉnh toàn bộ bản trộn.
- Mọi âm thanh được xử lý trên máy chính. Âm lượng, trầm/cao, vang và tắt tiếng của mỗi kênh là một bộ cài đặt chung, chỉnh được trên máy chính và trên chính điện thoại làm micrô (chỉnh bên nào bên kia đổi theo; máy chính quyết định). Điện thoại luôn gửi âm thanh micrô gốc.

</details>

<details>
<summary><b>Tìm máy chính và kết nối bằng IP</b></summary>

Máy gửi tự động tìm máy chính Android và PC trong cùng Wi-Fi (mDNS, UDP broadcast, và nếu chưa có phản hồi thì quét unicast ngắn trong dải mạng Wi-Fi). Danh sách hiển thị hãng, mẫu máy và IP của từng thiết bị. Tìm PC theo cách này có thể mất vài giây.

Nếu không thấy máy chính:

1. Kiểm tra máy chính đang chạy và mọi thiết bị dùng cùng Wi-Fi, rồi chạm **Tìm lại**.
2. Trên máy chính Android, xem IP ở thẻ **Kết nối** (hoặc dưới trạng thái ở trên cùng). Trên PC, xem mục **Kết nối bằng IP**.
3. Trên máy gửi, mở **Kết nối bằng IP** và nhập địa chỉ đó.

Wi-Fi khách, cách ly AP/client, một số điểm phát điện thoại và VPN có thể chặn các thiết bị liên lạc với nhau.

- **Quét mã QR (Android):** trên thiết bị gửi nhấn **Quét mã QR** rồi quét mã ở thẻ **Kết nối** của thiết bị chính Android hoặc mã QR micrô web trong ứng dụng PC để kết nối ngay, kể cả khi mạng chặn tự tìm.

</details>

<details>
<summary><b>Nhạc/nhạc cụ (Android 10+)</b></summary>

Máy gửi **Nhạc/nhạc cụ** gửi âm thanh mà các ứng dụng khác trên điện thoại đang phát (ứng dụng nghe nhạc, ứng dụng piano hay trống...) tới máy chính trên kênh riêng.

- Android hỏi quyền chia sẻ hoặc ghi màn hình **mỗi lần kết nối**. Chạm **Bắt đầu ngay**. Ứng dụng chỉ dùng âm thanh và không bao giờ ghi màn hình.
- Một số ứng dụng (thường là ứng dụng phát trực tuyến hoặc có DRM) chặn thu âm thanh nên kênh sẽ im lặng. Ứng dụng sẽ cảnh báo khi một lúc lâu không có âm thanh; hãy thử ứng dụng khác.
- Âm thanh cuộc gọi không bao giờ được thu. **Tắt tiếng máy này khi gửi** (bật sẵn) đặt âm lượng phương tiện của máy gửi về 0 khi gửi; trên máy tắt tiếng cả âm thanh được thu, ứng dụng trả lại âm lượng và gợi ý dùng tai nghe.
- Nhạc được gửi dạng **stereo** (dùng Wi-Fi khoảng gấp đôi micrô); máy chính 0.5.0 nhận mono.
- Máy chính phải chạy KaraokeLink 0.5 trở lên. Với máy chính 0.4, ứng dụng sẽ nhắc cập nhật máy chính sau khi kết nối hết thời gian chờ.
- Android 9 không gửi nhạc được (nút bị tắt kèm giải thích) nhưng vẫn làm máy chính hoặc máy gửi micrô được.
- Dừng chia sẻ từ thông báo hệ thống sẽ dừng gửi nhạc. Chọn lại máy chính để tiếp tục.

</details>

<details>
<summary><b>Micrô web (iPhone và Android)</b></summary>

Micrô web là trang [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/). Đây là máy gửi **Micrô** chỉ dùng được **với máy chính PC Windows** (không dùng với máy chính Android). Mở trang bằng cách quét mã QR trong ứng dụng PC; mã chứa địa chỉ LAN của PC và một khóa dùng một lần. Trang có nút bắt đầu, tắt tiếng, dừng, thanh âm lượng, trầm, cao và vang của kênh mình (đồng bộ với PC), đồng hồ mức, mục **Chẩn đoán** và 14 ngôn ngữ.

- **Android (Chrome):** trang kết nối thẳng tới PC trong LAN và đọc giọng trực tiếp từ micrô để giảm độ trễ. Lần đầu, Chrome hỏi quyền **Mạng cục bộ (Local Network)**; hãy cho phép cùng với micro.
- **iPhone (Safari):** Safari không cho trang web liên lạc trực tiếp với PC trong LAN, nên việc ghép đôi đi qua relay công cộng [ntfy.sh](https://ntfy.sh). Tin nhắn ghép đôi được mã hóa đầu cuối (AES-256-GCM) bằng khóa trong mã QR, nên relay chỉ thấy dữ liệu không đọc được. Cả điện thoại và PC cần Internet trong vài giây đó.
- **Cả hai cách** chỉ dùng Internet để tải trang và ghép đôi. Âm thanh đi thẳng từ điện thoại tới PC trong LAN (WebRTC mã hóa), không qua máy chủ STUN/TURN.
- ntfy.sh giới hạn sử dụng ẩn danh theo IP công cộng (hiện khoảng 250 tin nhắn mỗi ngày). Mỗi lần ghép đôi iPhone dùng 3 tin nhắn, nên một gia đình dùng chung một đường Internet có thể ghép đôi iPhone khoảng 80 lần mỗi ngày. Ghép đôi trực tiếp trên Android không dùng hạn mức này.
- Giữ trang mở và ở phía trước trong lúc hát. Khóa màn hình hoặc chuyển ứng dụng có thể khiến trình duyệt dừng micrô. Khi đang dùng, trang yêu cầu trình duyệt giữ màn hình sáng.
- Mỗi lần PC bắt đầu nhận âm thanh lại, mã QR sẽ thay đổi. Nếu PC vừa khởi động lại, hãy quét lại.

</details>

<details>
<summary><b>Máy chính PC Windows</b></summary>

- **Yêu cầu:** Windows x64. Trình cài đặt (`…-windows-x64-setup.exe`) tự xử lý Microsoft Edge WebView2; bản chạy ngay `…-windows-x64.exe` cần máy đã có WebView2.
- **Tường lửa:** khi Windows hỏi, hãy cho phép KaraokeLink trên mạng **Riêng tư (Private)** và đặt Wi-Fi của PC là mạng Riêng tư. Ứng dụng dùng UDP 40100 (điều khiển), 40101 (tìm thiết bị), 40102 (âm thanh Android), TCP 40103 (ghép đôi micrô web) và UDP 5353 (mDNS). Âm thanh micrô web dùng WebRTC qua các cổng UDP ngẫu nhiên.
- Công tắc **Nhận âm thanh**: bật sẵn khi mở ứng dụng. Tắt để trả lại loa và mạng (sẽ tắt cho tới khi bạn bật lại).
- **Loa đầu ra:** mọi kênh của bộ trộn phát qua loa này (được ghi nhớ). Nhấn **Làm mới thiết bị** sau khi cắm loa USB. Loa phải hỗ trợ âm thanh 48 kHz. Có thể đổi trong lúc đang nhận; âm thanh có thể ngắt quãng giây lát.
- **Bộ trộn 8 kênh:** thẻ của mỗi kênh hiển thị loại (Micrô hoặc Nhạc/nhạc cụ), nguồn (Android hoặc Trình duyệt), IP, đồng hồ mức, bộ đệm, thanh âm lượng 0–200% và nút tắt tiếng.
- **Âm lượng tổng** chỉnh toàn bộ bản trộn. Tắt công tắc **Toàn bộ âm thanh** để tắt tiếng mọi kênh trên PC ngay lập tức mà không ngắt kết nối ai; âm thanh luôn bật lại sau khi khởi động lại ứng dụng.
- **Tắt mọi micrô (0.8)** tắt tất cả micrô cùng lúc khi nghỉ hoặc thông báo, nhạc vẫn phát; cùng nút đó bật lại tất cả. Trên PC, Cài đặt ứng dụng (chế độ độ trễ thấp, thiết bị đã ghi nhớ) là nút bánh răng ở phần đầu; thẻ **Quét để kết nối** chứa mã QR, Wi-Fi tích hợp và địa chỉ IP.
- **Truyền âm thanh (0.8.3):** trong Cài đặt ứng dụng (PC) hoặc thẻ Cài đặt (Android). **Tự động** (mặc định) gửi âm thanh không nén và chuyển điện thoại hay bị ngắt tiếng sang nén Opus; **Độ trễ thấp nhất** không bao giờ nén; **Tiết kiệm Wi-Fi** nén mọi điện thoại 0.8.3 trở lên (dữ liệu còn khoảng 1/6, số gói còn một nửa, trễ thêm ~7 ms) cho Wi-Fi đông người hoặc ở xa. **Chất lượng nhạc** Tiêu chuẩn / Cao đặt bitrate của nhạc nén. Điện thoại cũ và micrô web luôn gửi không nén. Kênh nén hiện **Opus**. Từ 0.8.7 (cả điện thoại và thiết bị chính), mỗi gói nén mang theo cả gói trước đó, nên mất một gói không ảnh hưởng gì; nhạc nén yêu cầu gửi lại các gói bị mất; và **Tự động** chỉ chuyển một điện thoại sang nén khi tiếng của nó bị ngắt liên tục một lúc (3 trong 6 khoảng 5 giây gần nhất).
- **Nhạc:** PC không có trình phát tích hợp. Phát nhạc bằng bất kỳ ứng dụng hay trình duyệt nào trên PC (Windows sẽ trộn), hoặc gửi từ điện thoại dưới dạng Nhạc/nhạc cụ.
- **Các nút cửa sổ:** **–** thu nhỏ xuống thanh tác vụ, **Ẩn vào khay** ẩn cửa sổ nhưng vẫn nhận âm thanh (nhấp biểu tượng ở khay để mở lại), **□** phóng to, **×** thoát ứng dụng, hỏi trước nếu có máy gửi âm thanh đang kết nối hoặc đang ghi âm.
- **Chỉ một phiên bản:** mở KaraokeLink lần nữa sẽ đưa cửa sổ đang chạy lên trước (kể cả khi đang ẩn trong khay) thay vì mở bản thứ hai.
- **Cập nhật trong ứng dụng:** bản đã cài tự kiểm tra phiên bản mới (hoặc bấm **Kiểm tra cập nhật** trong Giới thiệu & trợ giúp); bấm **Cập nhật** để tải về, cài đặt và mở lại. Việc nhận âm thanh dừng trong giây lát và các máy gửi âm thanh tự kết nối lại. Bản chạy ngay `…-windows-x64.exe` hiện liên kết đến trang tải về thay vào đó. Phiên bản đầu tiên có cập nhật trong ứng dụng cần được cài thủ công một lần.
- Không có router, hoặc router ở xa phòng? Bật **Wi-Fi tích hợp** trong thẻ **Quét để kết nối** và PC sẽ tự tạo Wi-Fi (dùng Mobile Hotspot của Windows khi PC có internet, nếu không thì dùng Wi-Fi Direct). PC không cần quyền micrô vì chỉ nhận âm thanh.

Thêm chi tiết (tiếng Anh): [desktop/README.md](desktop/README.md)

</details>

<details>
<summary><b>Tối đa 8 kênh và lý do giới hạn</b></summary>

Một máy chính (điện thoại Android hoặc PC) nhận tối đa **8 kênh** cùng lúc. Micrô, máy gửi Nhạc/nhạc cụ và micrô web dùng chung 8 chỗ này. Máy chính hiển thị số đã kết nối (ví dụ **3/8**). Máy gửi thứ 9 sẽ được báo máy chính đã đầy. Mỗi máy gửi kết nối và dừng riêng.

Vì sao là 8: mỗi kênh gửi 200 gói 504 byte mỗi giây (mỗi gói 5 ms âm thanh mono 48 kHz), khoảng 0,8 Mbps âm thanh, hay khoảng 1 Mbps trên Wi-Fi kể cả phần đầu gói, và gửi liên tục. Vì vậy 8 kênh là khoảng 8 Mbps lưu lượng liên tục, nhạy với độ trễ. Nhiều hơn thế, Wi-Fi gia đình thông thường dễ bị rè tiếng và trễ hơn. Khi nhiều máy gửi cùng lúc, hãy ở gần router, dùng 5 GHz nếu có, và tránh mạng khách đông người.

</details>

<details>
<summary><b>Cài đặt kênh, đo độ trễ và tên</b></summary>

Nhấn nút cài đặt trên một kênh trong bộ trộn của thiết bị chính (Android hoặc PC) để mở **Cài đặt kênh**.
- **Tên:** thiết bị gửi tự gửi tên (đổi tên của bạn trong ứng dụng Android hoặc micrô web). Thiết bị chính có thể đổi tên kênh, tối đa 32 ký tự.
- **Âm trầm / Âm cao:** ±12 dB cho mọi kênh.
- **Độ vang:** một bộ vang dùng chung; mỗi kênh chọn mức gửi vào 0–100%.
- **Echo (0.8):** một bộ echo karaoke dùng chung, lặp lại giọng mỗi 200 ms rồi nhỏ dần, không làm giọng bị trễ; mỗi kênh chọn mức gửi vào 0–100%. Giống âm lượng, trầm/cao và vang, nó được dùng chung với điện thoại và micrô web (máy chính 0.8 trở lên).
- **Âm thanh có sẵn (0.8):** chỉ kênh micrô: Tự nhiên, Ấm, Sáng, Phòng, Hội trường và Karaoke đặt trầm, cao, vang và echo chỉ với một chạm; **Lưu thành Âm thanh của tôi** giữ thiết lập riêng trên thiết bị đó. Từ 0.8.1, điện thoại và micrô web cũng có cùng các mức có sẵn trong phần điều khiển kênh của mình.
- **Giảm nhạc khi có giọng (0.8):** chỉ kênh nhạc, mặc định tắt: nhạc giảm 10 dB khi có người hát hoặc nói vào micrô và trở lại khoảng 1 giây sau; trong lúc đó kênh hiện **Đang giảm**.
- **Micrô MC (nói đè nhạc) (0.8.8):** chỉ kênh micrô, thẻ Hỗ trợ, mặc định tắt: khi micrô của MC nói, mọi kênh nhạc giảm 18 dB và trở lại khoảng 2 giây sau khi ngừng; nhạc hiện **Đang giảm** và micrô hiện **Micrô MC**. Được ghi nhớ theo thiết bị.
- Cài đặt được chia thành ba thẻ: **Âm thanh** (trầm/cao, vang, echo, tông, âm thanh có sẵn), **Hỗ trợ** (lọc tiếng bụp & gió, chống hú, tự cân bằng âm lượng, loại bỏ giọng hát, giảm nhạc khi có giọng) và **Thiết bị** (tên, bộ đệm, độ trễ, ngắt kết nối/cấm, đặt lại, quên).
- **Loại bỏ giọng hát:** chỉ cho kênh nhạc stereo. Giảm giọng hát ở giữa bài nhưng giữ âm trầm; hiệu quả với bài có giọng hát ở giữa.
- **Lọc gió/tiếng bụp · Chống hú · Tự cân mức:** chỉ cho kênh micrô. Giảm tiếng bụp p/b, phát hiện tiếng hú khi micrô gần loa và chỉ hạ đúng tần số đó (không thêm độ trễ), và đưa người hát nhỏ và hát to về mức gần nhau (Tắt / Nhẹ / Vừa). Mặc định bật.
- **Tông:** chỉ cho kênh nhạc. Nâng/hạ ±6 nửa cung mà không đổi tốc độ; kênh đó trễ thêm khoảng 20–35 ms (kênh micrô không bị ảnh hưởng).
- **Đo độ trễ:** chỉ cho kênh micrô. Nhấn **Đo độ trễ**, bạn có 5 giây để đưa điện thoại lại gần loa (có thể hủy). Thiết bị chính phát 8 lần âm quét thử trong khoảng 10 giây (kênh bị tắt tiếng trong lúc đó và thiết bị gửi tạm bỏ qua cổng chặn ồn và hiệu ứng) rồi hiển thị độ trễ khứ hồi thực tế bằng ms: loa, không khí, micrô và Wi-Fi. Nếu không đo được, ứng dụng sẽ cho biết lý do, ví dụ quá nhỏ hoặc quá ồn.
- **Ghi nhớ thiết bị:** thiết bị chính nhớ tên, âm lượng, trầm/cao, vang và loại bỏ giọng hát của tối đa 64 thiết bị gửi và khôi phục ở lần kết nối sau (không nhớ trạng thái tắt tiếng). Dùng **Đặt lại kênh** để về mặc định hoặc **Quên thiết bị này** để xóa dữ liệu đã nhớ.

</details>

<details>
<summary><b>Ghi âm</b></summary>

Nhấn **Ghi âm** cạnh âm lượng tổng trên thiết bị chính để lưu toàn bộ âm thanh ra loa (micrô, nhạc và hiệu ứng) thành tệp M4A. Khi ghi sẽ có chấm đỏ và thời gian; nhấn **Dừng** để lưu.

- **PC:** `Music\KaraokeLink`, có nút mở thư mục
- **Android 10+:** thư mục Music/KaraokeLink
- **Android 9:** thư mục riêng của ứng dụng (bị xóa khi gỡ ứng dụng)
- Khi bộ nhớ gần đầy, việc ghi tự dừng và tệp vẫn được lưu, phát được.

</details>

<details>
<summary><b>Tắt màn hình và chạy nền (Android)</b></summary>

- **Máy gửi âm thanh:** sau khi kết nối, có thể tắt màn hình hoặc chuyển ứng dụng. Một thông báo cho biết đang gửi âm thanh. **Tắt tiếng micrô** / **Tắt tiếng nhạc** tạm dừng âm thanh nhưng vẫn giữ kết nối (chạm lần nữa để tiếp tục). Để ngừng gửi, chạm **Ngắt kết nối** trong ứng dụng hoặc **Dừng micrô** / **Dừng nhạc** trong thông báo.
- **Máy chính:** dịch vụ nền giữ bộ trộn, các kết nối và điểm phát của ứng dụng khi tắt màn hình hoặc mở ứng dụng khác. Dừng bằng **Dừng máy chính** trong ứng dụng (có xác nhận) hoặc trong thông báo.
- Cả máy chính và máy gửi đều không tự khởi động sau khi khởi động lại máy hoặc sau khi Android đóng ứng dụng.

</details>

<details>
<summary><b>Điểm phát của máy chính và mã QR Wi-Fi (Android)</b></summary>

Không có Wi-Fi chung? Để máy chính tự tạo: thẻ **Kết nối** → **Tạo Wi-Fi máy chính**, rồi cấp quyền được yêu cầu (Thiết bị lân cận trên Android 13+, hoặc Vị trí trên Android cũ hơn). Màn hình hiển thị tên Wi-Fi, mật khẩu và mã QR để kết nối.

Trên mỗi máy gửi, mở cài đặt Wi-Fi, chạm nút quét QR, quét mã và xác nhận. Nếu được hỏi, hãy giữ kết nối dù không có Internet. Sau đó quay lại KaraokeLink và chọn máy chính. Mã được tạo ngay trên điện thoại; ứng dụng không cần quyền máy ảnh.

- Điểm phát này không chia sẻ Internet, và một số máy sẽ ngắt Wi-Fi đang dùng.
- Để chia sẻ Internet hoặc dùng 5 GHz, hãy dùng **Mở cài đặt điểm phát hệ thống**.
- Một số điểm phát điện thoại nhận ít hơn 8 thiết bị.
- Điểm phát dừng khi máy chính dừng.

</details>

<details>
<summary><b>Chế độ độ trễ thấp (Android và PC)</b></summary>

**Chế độ độ trễ thấp** trên máy chính Android bật sẵn (trong thẻ **Bộ trộn**). Nó giảm bộ đệm nhận ban đầu của mỗi kênh từ 30 xuống 15 ms. Bộ đệm vẫn tự tăng khi mạng không ổn định. Các con số này là kích thước bộ đệm, không phải tổng độ trễ từ miệng tới loa.

Máy chính PC có **Chế độ độ trễ thấp** trong **Cài đặt ứng dụng** (bật sẵn) cho bộ đệm PC ngắn nhất. Tắt đi (chế độ ổn định) nếu tiếng bị rè.

Nếu giọng bị rè hoặc ngắt quãng, hãy tắt chế độ này. Để so sánh độ trễ, đặt **Thêm độ trễ micrô** trên máy chính Android về 0, hoặc dùng **Đo độ trễ** trong Cài đặt kênh. Xem [Kiểm tra độ trễ (tiếng Anh)](docs/LATENCY.md).

</details>

<details>
<summary><b>Ghi chú âm thanh, mạng và giới hạn</b></summary>

- Trên máy gửi micrô: thanh **Âm lượng, Trầm, Cao, Độ vang** của kênh mình trên máy chính và nút tắt micrô (dùng chung với máy chính). Noise gate (mặc định tắt) nằm trong **Cài đặt micrô và thiết bị**, nơi bạn cũng chọn micrô trong máy, có dây hoặc USB trước khi kết nối.
- Trên máy chính Android: thẻ **Cài đặt** chọn đầu ra có dây/USB hoặc Bluetooth và chứa cài đặt nâng cao, thông tin kết nối. Hãy chọn cùng loa đó trong đầu ra media của Android.
- Hát trực tiếp nên dùng loa có dây hoặc USB. **Bluetooth có độ trễ** tùy thiết bị và không thể loại bỏ; **Thêm độ trễ micrô** chỉ có thể thêm độ trễ.
- Máy chính giảm ảnh hưởng của mạng chập chờn (sắp xếp lại gói, bộ đệm thích ứng, che lỗi ngắn, bù lệch đồng hồ), nhưng Wi-Fi đông vẫn có thể gây ngắt tiếng.
- Giá trị RTT và hàng đợi trong cài đặt nâng cao là thông tin mạng, không phải độ trễ từ miệng tới loa.
- Micrô là mono 48 kHz; Nhạc/nhạc cụ là stereo 48 kHz (mono khi gửi đến máy chính 0.5.0).
- **Âm thanh từ máy gửi Android được mã hóa** trong LAN từ 0.9.1 (khóa mới cho mỗi lần kết nối, XChaCha20-Poly1305); kênh từ ứng dụng cũ hiện “Không mã hóa” trên thiết bị chính. Âm thanh micrô web được WebRTC (DTLS) mã hóa.
- Wi-Fi khách, cách ly AP/client và VPN có thể khiến không tìm thấy thiết bị hoặc không có tiếng.

</details>

<details>
<summary><b>Quyền riêng tư</b></summary>

- Không cần tài khoản, không đăng nhập và không có cơ sở dữ liệu riêng của chúng tôi.
- Âm thanh chỉ đi trong mạng nội bộ của bạn, từ máy gửi tới máy chính.
- Nhạc/nhạc cụ chỉ dùng âm thanh; màn hình không bao giờ bị ghi hay gửi đi.
- Internet được dùng để tải trang micrô web (lưu trên GitHub Pages) và, với iPhone/Safari, vài giây ghép đôi mã hóa qua ntfy.sh.
- Ứng dụng PC chỉ nhận âm thanh và không xin quyền micro.
- Máy ảnh chỉ dùng để quét mã QR kết nối. Ứng dụng xin quyền máy ảnh lần đầu bạn nhấn Quét; mã được đọc trên điện thoại, hình ảnh không được lưu hay gửi đi.

</details>

<details>
<summary><b>Ngôn ngữ</b></summary>

Ứng dụng Android, ứng dụng PC và micrô web có 14 ngôn ngữ: tiếng Thái, tiếng Anh, tiếng Trung giản thể, tiếng Việt, tiếng Indonesia, tiếng Nga, tiếng Nhật, tiếng Hàn, tiếng Tây Ban Nha, tiếng Bồ Đào Nha (Brazil), tiếng Pháp, tiếng Đức, tiếng Hindi và tiếng Ả Rập (viết từ phải sang trái). Lịch sử phiên bản và ghi chú phát hành chỉ có 5 ngôn ngữ đầu; ngôn ngữ khác hiển thị tiếng Anh.

- **Android:** theo ngôn ngữ của điện thoại (tiếng Anh nếu chưa hỗ trợ). Chọn **Ngôn ngữ** ở màn hình đầu, hoặc dùng cài đặt ngôn ngữ theo ứng dụng của Android 13+.
- **PC:** chọn ngôn ngữ ở đầu cửa sổ (theo hệ thống hoặc một trong 14 ngôn ngữ); lựa chọn được ghi nhớ.
- **Micrô web:** theo ngôn ngữ trình duyệt; đổi bằng bộ chọn ở đầu trang.

</details>

<details>
<summary><b>Giới thiệu, Hướng dẫn sử dụng và Lịch sử phiên bản trong ứng dụng</b></summary>

- **Android:** ở màn hình đầu: **Hướng dẫn sử dụng**, **Lịch sử phiên bản** và **Giới thiệu KaraokeLink** (số phiên bản và liên kết).
- **PC:** nút **Giới thiệu & trợ giúp** ở đầu cửa sổ, có các thẻ Giới thiệu, Hướng dẫn sử dụng và Lịch sử phiên bản.
- **Micrô web:** các liên kết Giới thiệu, Hướng dẫn sử dụng và Lịch sử phiên bản ở cuối trang.

Cả ba nơi đều đọc lịch sử phiên bản từ [CHANGELOG.md](CHANGELOG.md) và hiển thị theo ngôn ngữ của ứng dụng.

</details>

<details>
<summary><b>Cài đặt và cập nhật</b></summary>

- Tải từ [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest): `KaraokeLink-<version>.apk`, `KaraokeLink-<version>-windows-x64-setup.exe`, `KaraokeLink-<version>-windows-x64.exe` và `SHA256SUMS.txt` để kiểm tra tệp.
- APK là bản release được ký bằng khóa cố định. Các bản xem trước cũ dùng khóa khác, nên cần gỡ một lần; sau đó các bản mới cập nhật đè bình thường.
- Cập nhật máy chính và mọi máy gửi lên cùng một phiên bản. Máy gửi 0.5 cần máy chính 0.5; gửi nhạc tới máy chính 0.4 sẽ hiện thông báo cập nhật máy chính.
- Từ 0.5.0, ứng dụng Android không còn trình phát nhạc, tìm kiếm YouTube, toàn màn hình và khóa cảm ứng. Hãy gửi nhạc bằng máy gửi Nhạc/nhạc cụ hoặc phát trong một ứng dụng trên PC.

</details>

<details>
<summary><b>Ủng hộ nhà phát triển</b></summary>

KaraokeLink miễn phí và mã nguồn mở. Nếu ứng dụng giúp ích cho bạn, bạn có thể ủng hộ việc phát triển tại đây.

- 💵 **USDT · BEP20 (BNB Smart Chain):** `0x8993da4718C78DCF237c219A8EF5EC8cBc48Bd38`
- 💵 **USDT · TRC20 (Tron):** `TNZcck1BLEaGZZi5wCrKqzuv3snpYbmRVK`

> ⚠️ Chỉ gửi USDT trên đúng mạng được ghi. Gửi sai mạng hoặc gửi đồng khác sẽ bị mất và không thể lấy lại.

</details>

<details>
<summary><b>Dành cho nhà phát triển</b></summary>

Bộ mã hoá Opus (libopus v1.5.2) là một git submodule: clone bằng `git clone --recurse-submodules`, hoặc chạy `git submodule update --init` trong bản clone sẵn có, trước khi build ứng dụng Android hoặc PC.

**Android** (`app/`, Kotlin + Jetpack Compose + Oboe): JDK 17 hoặc 21 (Gradle 8.11 không chạy trên JDK 25), Android SDK 35, NDK 27.0.12077973 và CMake 3.22.1. Đặt `JAVA_HOME` và `ANDROID_HOME`, rồi chạy:

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
```

APK debug nằm ở `app/build/outputs/apk/debug/app-debug.apk`.

**PC Windows** (`desktop/`, Tauri 2 + React/shadcn): Rust stable (MSVC), Visual Studio C++ Build Tools kèm Windows SDK, WebView2 và Node.js LTS.

```powershell
cd desktop
npm ci
npm run dev           # bản build phát triển
npm test              # kiểm thử giao thức và âm thanh native (Rust)
npm run test:ui       # kiểm tra TypeScript và kiểm thử giao diện (Vitest)
npm run test:browser  # build giao diện rồi kiểm thử trong trình duyệt
npm run build         # build giao diện React, rồi EXE + trình cài đặt NSIS
```

Build từ thư mục gốc: `powershell -File scripts/build.ps1` (APK debug Android và ứng dụng PC; thêm `-Target Android` hoặc `-Target Desktop` để chỉ build một loại).

**Micrô web** (`web-mic/`, React/shadcn + Vite): Node 24 trở lên.

```powershell
cd web-mic
npm ci
npm test              # kiểm thử đơn vị
npm run test:browser  # kiểm thử trong trình duyệt
npm run build         # build trang vào dist/
```

**Phát hành:** mỗi lần push lên `main`, hệ thống chọn một số phiên bản chung, build và kiểm thử Android và Windows song song, và khi tất cả đều đạt thì tạo một GitHub Release duy nhất gồm APK đã ký, cả hai tệp EXE, `SHA256SUMS.txt` và ghi chú phát hành 5 ngôn ngữ từ phần `[Unreleased]` trong [CHANGELOG.md](CHANGELOG.md). Pull request chỉ build và kiểm thử. Micrô web được triển khai lên GitHub Pages bằng workflow riêng.

Tài liệu: [Quy ước bộ trộn (tiếng Anh)](docs/MIXER.md) · [Kiến trúc (tiếng Anh)](docs/ARCHITECTURE.md) · [Giao thức LAN (tiếng Anh)](docs/PROTOCOL.md) · [Kiểm thử trên thiết bị (tiếng Anh)](docs/TESTING.md) · [Quy trình phát hành (tiếng Anh)](docs/RELEASING.md) · [Kiểm tra độ trễ (tiếng Anh)](docs/LATENCY.md) · [Hướng dẫn sử dụng (tiếng Thái)](docs/USER_GUIDE.md) · [Ứng dụng PC (tiếng Anh)](desktop/README.md) · [Micrô web (tiếng Anh)](web-mic/README.md)

</details>
