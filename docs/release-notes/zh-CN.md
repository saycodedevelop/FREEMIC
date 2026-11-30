把手机变成无线卡拉 OK 麦克风。用一部 Android 手机或一台 Windows 电脑播放音乐，最多 8 部手机通过同一 Wi-Fi 一起唱。

### 更新内容

{changes}

### 下载和安装

- **Android（播放器和每部麦克风手机）：**`KaraokeLink-{version}.apk`，需要 Android 9 或更高版本。所有手机安装同一个 APK。
- **Windows x64 电脑（播放器）：**用 `KaraokeLink-{version}-windows-x64-setup.exe` 安装；如果电脑已安装 Microsoft Edge WebView2，也可以直接运行 `KaraokeLink-{version}-windows-x64.exe`。
- **网页麦克风（iPhone 或 Android，仅配合电脑使用）：**无需安装，扫描电脑程序中显示的二维码即可。
- 请把电脑和所有手机更新到同一版本。
- 如果装过旧的预览版，需要先卸载一次（签名密钥不同），之后的版本可直接覆盖更新。

### 须知

- 一台播放器最多同时连接 8 个麦克风。在电脑上，Android 麦克风和网页麦克风共用这 8 个名额。
- iPhone/Safari 通过端到端加密的中继与电脑配对，配对时需要联网几秒钟；音频本身仍留在本地网络中。
- 所有设备必须连接同一个 Wi-Fi/路由器。访客 Wi-Fi 或 AP 隔离可能使设备互相无法连接。
- 在电脑上，当 Windows 防火墙询问时，请允许 KaraokeLink 使用专用网络。

可用 `SHA256SUMS.txt` 校验下载的文件（包括 APK 和两个 EXE 文件）。
