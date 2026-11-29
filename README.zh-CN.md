# KaraokeLink

🌐 [ไทย](README.md) · [English](README.en.md) · **[简体中文](README.zh-CN.md)** · [Tiếng Việt](README.vi.md) · [Bahasa Indonesia](README.id.md)

将手机变成无线麦克风，在另一部手机上播放卡拉 OK 音乐。所有设备连接同一 Wi-Fi，一台播放器最多可同时连接 **8 台麦克风手机**。各手机安装同一个 APK，支持 Android 9 及以上版本。

**[下载最新版本](https://github.com/saycodedevelop/FREEMIC/releases/latest)** · [多语言更新日志](CHANGELOG.md)

| 设备 | 下载 / 打开 |
|---|---|
| 📱 Android 手机（播放器 + 麦克风） | [APK](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 💻 Windows PC（用 PC 音箱播放麦克风） | [安装程序或 EXE](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 🎤 网页麦克风（无需安装） | [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/) · 扫描 PC 程序中的二维码 |

每台播放器最多同时 **8 个麦克风** · 应用内提供 **用户手册 · 关于 · 版本历史**

## 界面预览

![选择播放器或麦克风](docs/screenshots/home.png)

[麦克风](docs/screenshots/microphone.png) · [混音面板](docs/screenshots/mixer.png) · [入门指南](docs/screenshots/getting-started.png)

使用模拟状态在 Android 上渲染的预览；截图文字为泰语。[用户指南（泰语）](docs/USER_GUIDE.md)。

## 开始使用

1. 在播放器和每台麦克风手机上安装 APK，并连接同一 Wi-Fi。
2. 在连接音箱的手机上选择 **打开音乐播放器**，搜索歌曲或粘贴 HTTPS 链接。
3. 在每台用于唱歌的手机上选择 **将此手机用作麦克风**，允许麦克风和通知权限，然后选择同一播放器。

首次使用指南可以跳过，也可以通过任意界面的 **?** 再次打开。

---

_点击下方标题展开详情。_

<details>
<summary><b>查找播放器并连接麦克风</b></summary>

应用同时使用 Android NSD/mDNS 和 UDP 广播搜索，并通过单播探测确认播放器。结果显示品牌、型号和 IP。已连接的麦克风以最多 8 台的计数显示（例如 **2/8**）；停止其中一台不会中断其他麦克风。设置上限可避免 Wi-Fi 拥堵：每台麦克风约占 1 Mbps，多人同时演唱时请靠近路由器或使用 5 GHz。

如果找不到播放器，点击播放器状态查看 IP，再在麦克风手机上选择 **通过 IP 连接**。访客 Wi-Fi、AP/客户端隔离、部分热点及 VPN 可能阻止设备通信，网络必须允许设备互相访问。

</details>

<details>
<summary><b>麦克风熄屏后继续唱歌</b></summary>

麦克风连接后，熄屏或切换应用仍可继续传送声音。通过通知或应用中的 **停止麦克风** 按钮停止。重启手机或进程结束后不会自动重新录音。

播放器在后台保留麦克风音频和连接；部分网站的音乐可能按网站政策暂停。

</details>

<details>
<summary><b>音质和网络</b></summary>

- 每台麦克风都有增益和音效设置。噪声门默认关闭，需要时可在高级设置中开启。
- 支持数据包重排、自适应缓冲、短暂丢包时的淡出及音频时钟漂移补偿。
- 现场演唱建议使用有线或 USB 音箱。蓝牙延迟取决于设备，也可能出现卡顿。
- HTML5 音乐音量调节仅适用于支持的网站。Android 混合音乐和麦克风声音。
- RTT 和队列数据不代表从嘴到音箱的延迟。增加延迟无法消除蓝牙延迟。
- 局域网麦克风流量目前未加密，请使用可信网络。

</details>

<details>
<summary><b>语言</b></summary>

支持泰语、英语、简体中文、越南语和印度尼西亚语。默认跟随手机语言，不支持时使用英语。可在主页选择 **语言**，或使用 Android 13 及以上版本的应用语言设置。请在开始会话前切换语言。发布说明包含全部五种语言。

</details>

<details>
<summary><b>播放器热点和低延迟</b></summary>

在播放器上打开 **声音设置 → 播放器 Wi-Fi 热点 → 创建播放器 Wi-Fi**，授予所需权限，再让各台麦克风连接显示的 Wi-Fi 名称和密码。返回麦克风应用并选择播放器。最多支持 8 台麦克风；手机热点可能限制更少的设备数。播放器服务在 Activity 重建时保留热点，并在播放器会话停止时释放热点。

本地热点不共享互联网，在线音乐可能需要移动数据，部分手机会断开原来的 Wi-Fi。如需共享互联网或选择 5 GHz，请使用系统热点设置。

**低延迟模式**默认开启，将初始接收缓冲从 30 减至 15 ms，输出缓冲从四个 burst 减至两个；仍会根据网络抖动和音频回调大小调整。这些是缓冲设置，并非实测的嘴到音箱延迟。若有杂音或断音，请关闭此模式。比较延迟时，将附加延迟设为 0 并关闭麦克风回声/混响。热点可能减少网络波动，但无法消除硬件音频延迟。

[延迟测试指南（泰语）](docs/LATENCY.md)

热点就绪后，页面会显示 **Wi-Fi 二维码**。在麦克风手机上打开 Wi-Fi 设置并扫描播放器的二维码，确认连接后返回 KaraokeLink 选择播放器。二维码在本地生成，并随热点名称和密码更新，无需向应用授予相机权限。

</details>

<details>
<summary><b>全屏、触控锁和熄屏播放器</b></summary>

点击网页框右下角的 **全屏**，无需重新加载即可放大当前页面，也支持网页视频的全屏按钮。返回键会恢复普通布局，不会断开麦克风。

**锁定触控** 会显示黑色防误触层，轻点和返回键不会关闭；请长按 **长按解锁**。电源键仍可关闭屏幕。

播放器前台服务在熄屏、切换应用或 Activity 重建时保留麦克风音频、网络和应用热点。通过通知中的 **停止播放器** 或确认返回应用主页停止。部分网站会暂停后台或熄屏音乐；触控锁可保持网页在前台。Activity 被销毁后不保证网页继续播放。进程结束或重启手机后不会自动重启会话。

</details>

<details>
<summary><b>Windows PC Host</b></summary>

新增 [Windows PC 主机](desktop/README.md)，最多可接收 8 台麦克风（Android 与网页合计）。推送到 main 后，CI 构建并测试两个平台，通过后在同一个 GitHub Release 中发布 APK、Windows x64 应用 EXE、安装程序和 SHA256SUMS.txt；两个平台使用同一版本号。

网页麦克风：扫描 PC 二维码，点击开始并允许麦克风，无需安装应用。互联网仅用于打开网页和配对，音频通过局域网直连。手机与 PC 应连接同一路由器，并保持网页在前台；网页和 Android 共用同样的 8 个位置。配对在 GitHub Pages 网页与 PC 之间通过局域网直接完成，不使用我们自己的数据库。iPhone/Safari 无法从 HTTPS 页面访问局域网主机，因此通过公共中继 ntfy.sh 配对，并用二维码中的密钥端到端加密（中继只能看到无法读取的数据）；这需要联网几秒钟，音频仍在局域网内传输。PC 固定大小面板显示音量表和二维码，可选择最小化或关闭到托盘，点击托盘图标恢复，选择退出关闭程序。

</details>

<details>
<summary><b>安装和开发</b></summary>

正式文件为使用固定发布密钥签名的 `KaraokeLink-<version>.apk` 和 `SHA256SUMS.txt`。旧预览版签名不同，需要先卸载一次；之后可覆盖更新正式版。

使用 JDK 17 或 21、Android SDK 35、NDK 27.0.12077973 和 CMake 3.22.1。设置 `JAVA_HOME` 和 `ANDROID_HOME` 后运行：

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
```

调试 APK：`app/build/outputs/apk/debug/app-debug.apk`。

[架构（泰语/英语）](docs/ARCHITECTURE.md) · [局域网协议（泰语）](docs/PROTOCOL.md) · [真机测试（泰语/英语）](docs/TESTING.md) · [发布流程（英语）](docs/RELEASING.md)

</details>
