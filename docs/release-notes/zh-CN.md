用手机组成的无线卡拉 OK 混音器。一部 Android 手机或一台 Windows 电脑作为主设备连接音箱，最多混合 8 个声道；其他手机作为发送设备，通过同一 Wi-Fi 发送麦克风或音乐/乐器。

### 更新内容

{changes}

### 下载和安装

- **Android（主设备和每台发送设备）：**`KaraokeLink-{version}.apk`，需要 Android 9 或更高版本；发送音乐/乐器需要 Android 10 或更高版本。所有手机安装同一个 APK。
- **Windows x64 电脑（主设备）：**用 `KaraokeLink-{version}-windows-x64-setup.exe` 安装；如果电脑已安装 Microsoft Edge WebView2，也可以直接运行 `KaraokeLink-{version}-windows-x64.exe`。
- **网页麦克风（iPhone 或 Android，仅配合电脑主设备使用）：**无需安装，扫描电脑程序中显示的二维码即可。
- 请把主设备和所有发送设备更新到同一版本。0.5 发送设备需要 0.5 主设备。
- 如果装过旧的预览版，需要先卸载一次（签名密钥不同），之后的版本可直接覆盖更新。
- 如果 Windows 显示 "Windows protected your PC"，请点 **More info → Run anyway**。可用 SHA256SUMS.txt 校验文件（代码签名证书办理中）。

### 须知

- 一台主设备最多同时混合 8 个声道。麦克风发送设备、音乐/乐器发送设备和网页麦克风共用这 8 个名额，每个声道都可单独调节音量和静音。
- 音乐/乐器会采集手机上其他应用的声音。Android 每次连接都会请求共享屏幕（只使用音频），部分应用禁止采集。
- iPhone/Safari 通过端到端加密的中继与电脑配对，配对时需要联网几秒钟；音频本身仍留在本地网络中。
- 所有设备必须连接同一个 Wi-Fi/路由器。访客 Wi-Fi 或 AP 隔离可能使设备互相无法连接。
- 在电脑上，当 Windows 防火墙询问时，请允许 KaraokeLink 使用专用网络。

可用 `SHA256SUMS.txt` 校验下载的文件（包括 APK 和两个 EXE 文件）。
