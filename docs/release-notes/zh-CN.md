通过同一 Wi-Fi，将 Android 手机用作无线麦克风和卡拉 OK 播放器。

### 更新内容

{changes}

### 下载和安装

- 从下方附件下载 `KaraokeLink-{version}.apk`，支持 Android 9 及以上版本。
- Windows x64：下载 `KaraokeLink-{version}-windows-x64-setup.exe` 安装 PC 主机，或在已安装 WebView2 时直接运行 `KaraokeLink-{version}-windows-x64.exe`。可在同一 Wi-Fi 上连接最多 8 台麦克风（Android 应用或浏览器）。
- 在播放器和所有麦克风手机上安装同一个 APK。一台播放器最多支持 8 台麦克风同时使用。
- 旧预览版的签名密钥不同，需要先卸载一次；之后可直接覆盖更新正式版。

### 验证

发布流程检查 Android 构建和 Lint、播放器界面、麦克风前台服务、设备搜索及多麦克风连接，并运行 C++ sanitizer 测试和抖动/时钟漂移模拟。
蓝牙音质、电池管理及多台设备同时发声仍需真机验证。

发布前还会检查 Windows 构建、Rust 格式与 Clippy，以及协议和原生音频测试。

使用 `SHA256SUMS.txt` 校验 APK 和两个 EXE 文件。
