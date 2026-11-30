Bộ trộn karaoke không dây làm từ điện thoại. Một điện thoại Android hoặc PC Windows là máy chính nối với loa và trộn tối đa 8 kênh; các điện thoại khác là máy gửi âm thanh, gửi micrô hoặc nhạc/nhạc cụ qua chung một Wi-Fi.

### Có gì mới

{changes}

### Tải về và cài đặt

- **Android (máy chính và mọi máy gửi âm thanh):** `KaraokeLink-{version}.apk`, cần Android 9 trở lên; gửi nhạc/nhạc cụ cần Android 10 trở lên. Cài cùng một APK trên tất cả điện thoại.
- **PC Windows x64 (máy chính):** cài bằng `KaraokeLink-{version}-windows-x64-setup.exe`, hoặc chạy trực tiếp `KaraokeLink-{version}-windows-x64.exe` nếu máy đã có Microsoft Edge WebView2.
- **Micro web (iPhone hoặc Android, chỉ dùng với máy chính PC):** không cần cài đặt. Quét mã QR hiển thị trong ứng dụng PC.
- Cập nhật máy chính và mọi máy gửi âm thanh lên cùng một phiên bản. Máy gửi 0.5 cần máy chính 0.5.
- Nếu đã cài bản xem trước cũ, hãy gỡ một lần (khóa ký khác nhau). Các bản sau cập nhật đè bình thường.
- Nếu Windows hiện "Windows protected your PC", chọn **More info → Run anyway**. Có thể kiểm tra tệp bằng SHA256SUMS.txt (đang xin chứng chỉ ký mã).

### Cần biết

- Một máy chính trộn tối đa 8 kênh cùng lúc. Máy gửi micrô, máy gửi nhạc/nhạc cụ và micro web dùng chung 8 chỗ này, và mỗi kênh có âm lượng và tắt tiếng riêng.
- Nhạc/nhạc cụ thu âm thanh từ các ứng dụng khác trên điện thoại. Android hỏi quyền chia sẻ màn hình mỗi lần kết nối (chỉ dùng âm thanh), và một số ứng dụng chặn thu.
- iPhone/Safari ghép đôi với PC qua relay mã hóa đầu cuối, nên cần Internet vài giây khi ghép đôi. Âm thanh vẫn ở trong mạng nội bộ của bạn.
- Mọi thiết bị phải dùng cùng Wi-Fi/router. Wi-Fi khách hoặc chế độ cách ly AP có thể chặn các thiết bị nhìn thấy nhau.
- Trên PC, khi Windows Firewall hỏi, hãy cho phép KaraokeLink trên mạng Riêng tư (Private).

Kiểm tra tệp tải về bằng `SHA256SUMS.txt` (gồm APK và cả hai tệp EXE).
