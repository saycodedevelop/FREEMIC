# KaraokeLink

🌐 [ไทย](README.md) · [English](README.en.md) · **[简体中文](README.zh-CN.md)** · [Tiếng Việt](README.vi.md) · [Bahasa Indonesia](README.id.md)

[![Build](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml/badge.svg)](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml)
[![Release](https://img.shields.io/github/v/release/saycodedevelop/FREEMIC)](https://github.com/saycodedevelop/FREEMIC/releases/latest)

把手机变成无线卡拉 OK 麦克风，适合在家或聚会时一起唱。
一部 Android 手机或一台 Windows 电脑负责播放音乐，最多 **8 部手机**可以通过同一 Wi-Fi 同时唱。
无需注册账号，也没有我们自己的服务器：麦克风声音只在你的本地网络中传输。

开发者：**saycode development**

**[下载最新版本](https://github.com/saycodedevelop/FREEMIC/releases/latest)** · [版本历史](CHANGELOG.md)

| 设备 | 下载 / 打开 |
|---|---|
| 📱 Android 9 及以上手机（播放器和麦克风） | 从 [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) 下载 `KaraokeLink-<version>.apk` |
| 💻 Windows x64 电脑（播放器） | 从 [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) 下载安装程序 `…-windows-x64-setup.exe` 或免安装的 `…-windows-x64.exe` |
| 🎤 网页麦克风，适用于 iPhone 或 Android（无需安装，配合电脑使用） | [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/) · 扫描电脑程序中的二维码打开 |

## 截图

<table><tr>
<td><img src="docs/screenshots/home.png" width="185" alt="选择播放器或麦克风"></td>
<td><img src="docs/screenshots/microphone.png" width="185" alt="已连接时的麦克风界面"></td>
<td><img src="docs/screenshots/mixer.png" width="185" alt="混音器"></td>
<td><img src="docs/screenshots/getting-started.png" width="185" alt="三步入门指南"></td>
</tr></table>

Android 应用界面截图，使用示例数据和泰语界面。

## 快速开始

**1. Android 手机做播放器 + Android 手机做麦克风**

1. 在所有手机上安装同一个 APK，并连接到同一个 Wi-Fi。
2. 在连接音箱的手机上点 **启动音乐播放器**，搜索歌曲（或粘贴 HTTPS 链接），然后在视频上点播放。
3. 在每位演唱者的手机上点 **将此手机用作麦克风**，允许麦克风和通知权限，选择播放器，等待显示 **麦克风已就绪**。

**2. Windows 电脑做播放器 + 手机做麦克风**

1. 在电脑上安装并打开 KaraokeLink，主机会自动启动。Windows 防火墙询问时，请允许其在专用网络上使用。
2. 已安装应用的 Android 手机：点 **将此手机用作麦克风**，选择 **KaraokeLink PC**。
3. 没有安装应用的手机（iPhone 或 Android）：扫描电脑屏幕上的二维码，打开网页麦克风。
4. 在电脑上用任意应用或浏览器播放音乐（如 YouTube、Spotify），Windows 会把音乐和麦克风混合在一起。

**3. iPhone 或 Android 上的网页麦克风（需要电脑程序）**

1. 让手机连接到与电脑相同的 Wi-Fi，扫描电脑上的二维码（iPhone 用相机，Android 用 Chrome）。
2. 点 **启动麦克风** 并允许麦克风（Android 上的 Chrome 还要允许访问本地网络）。
3. 唱歌时保持页面打开并显示在前台。

在 Android 上首次使用会显示三步指南，可以跳过，之后随时点顶部的 **?** 按钮再次打开。

---

_点击下面的标题展开详细内容。_

<details>
<summary><b>查找播放器和通过 IP 连接</b></summary>

麦克风手机会自动在同一 Wi-Fi 中查找播放器和电脑（mDNS、UDP 广播；如果都没有回应，再在本地 Wi-Fi 网段内进行一次简短的单播扫描）。列表会显示每台播放器的品牌、型号和 IP。用这种方式找到电脑可能需要几秒钟。

如果找不到播放器：

1. 确认播放器已打开、两台设备在同一 Wi-Fi，然后点 **重新搜索**。
2. 在 Android 播放器上点状态框查看 IP；在电脑上，IP 显示在 **通过 IP 连接** 下面。
3. 在麦克风手机上打开 **通过 IP 连接** 并输入这个地址。

访客 Wi-Fi、AP/客户端隔离、某些手机热点和 VPN 会阻止设备互相通信。

</details>

<details>
<summary><b>网页麦克风（iPhone 和 Android）</b></summary>

网页麦克风是 [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/) 上的一个页面，**只配合 Windows 电脑程序使用**（不能连接 Android 播放器）。通过扫描电脑程序中的二维码打开：二维码包含电脑的局域网地址和一次性密钥。页面提供开始、静音、停止、增益滑块、电平表和五种语言。

- **Android（Chrome）：**页面直接通过局域网连接电脑。Chrome 第一次会请求 **本地网络** 访问权限，请与麦克风权限一起允许。
- **iPhone（Safari）：**Safari 不允许页面直接访问局域网中的电脑，所以改为通过公共中继 [ntfy.sh](https://ntfy.sh) 配对。配对消息用二维码中的密钥进行端到端加密（AES-256-GCM），中继只能看到无法读取的数据。这几秒钟内手机和电脑都需要联网。iPhone 支持是新加入的功能。
- **两种方式**都只在打开页面和配对时需要互联网。声音本身通过本地网络从手机直接传到电脑（WebRTC，已加密），不经过 STUN/TURN 服务器。
- ntfy.sh 对每个公网 IP 的匿名使用有限制（目前约每天 250 条消息）。一次 iPhone 配对使用 3 条消息，所以同一宽带下的家庭每天大约可以配对 80 次 iPhone。Android 直接配对不占用这个额度。
- 唱歌时请让页面保持在前台；锁屏或切换应用可能会让浏览器停止麦克风。使用中页面会请求浏览器保持屏幕常亮。
- 每次重新启动主机都会生成新的二维码。如果电脑重启过，请重新扫码。

</details>

<details>
<summary><b>Windows 电脑主机</b></summary>

- **要求：**Windows x64。安装程序（`…-windows-x64-setup.exe`）会处理 Microsoft Edge WebView2；免安装的 `…-windows-x64.exe` 需要电脑已安装 WebView2。
- **防火墙：**Windows 询问时，请允许 KaraokeLink 使用 **专用网络**，并确认电脑的 Wi-Fi 设为专用网络。程序使用 UDP 40100（控制）、40101（发现）、40102（Android 麦克风音频）、TCP 40103（网页麦克风配对）和 UDP 5353（mDNS）。网页麦克风音频通过 WebRTC 使用动态 UDP 端口。
- **主机**在打开程序时自动启动。关闭 **运行主机** 开关会释放扬声器和网络，直到再次打开开关为止。
- **麦克风扬声器：**选择麦克风声音从哪个扬声器播放（会被记住）。插入 USB 音箱后点 **刷新设备**。扬声器需要支持 48 kHz 音频。主机运行时也可以切换，可能会短暂没声音。
- **麦克风总音量**（0–200%）同时调整所有麦克风的音量。每位演唱者在自己的手机上调整音量和效果。
- **麦克风声音开关：**关闭后电脑上的所有麦克风立即静音，但不会断开任何连接（显示 **电脑端已静音** 标记）。重新启动程序后麦克风声音总是开启。
- **音乐：**用电脑上的任意应用或浏览器播放音乐，Windows 会把音乐和麦克风混合在一起。
- **系统托盘：**开启 **关闭或最小化到系统托盘**（默认开启）时，关闭或最小化会隐藏窗口，主机继续运行。点托盘图标或选择 **显示 KaraokeLink** 恢复窗口，选择 **退出** 关闭程序。
- **只运行一个：**再次打开 KaraokeLink 会把正在运行的窗口调到前面（包括隐藏在托盘中的），不会启动第二个。
- 电脑不会创建 Wi-Fi 热点，请使用路由器或 Windows 的移动热点。电脑只接收声音，不需要麦克风权限。

更多说明（英文）：[desktop/README.md](desktop/README.md)

</details>

<details>
<summary><b>最多 8 个麦克风及原因</b></summary>

一台播放器（Android 手机或电脑）最多同时连接 **8 个麦克风**。在电脑上，Android 麦克风和网页麦克风共用这 8 个名额。播放器会显示已连接数量（例如 **3/8**），第 9 个麦克风会收到播放器已满的提示。每个麦克风都可以单独连接和停止。

为什么是 8 个：每个麦克风每秒持续发送 200 个 504 字节的数据包（每包是 5 ms 的 48 kHz 单声道音频），音频约 0.8 Mbps，加上开销后在 Wi-Fi 上约 1 Mbps。8 个麦克风就是约 8 Mbps 持续、对延迟敏感的流量。再多的话，普通家用 Wi-Fi 更容易出现爆音和延迟。多人同时唱时，请靠近路由器，尽量使用 5 GHz，避开拥挤的访客网络。

</details>

<details>
<summary><b>熄屏和后台运行（Android）</b></summary>

- **麦克风手机：**连接后可以熄屏或切换到其他应用继续唱。通知栏会显示麦克风正在工作。在应用中点 **麦克风静音** 可暂停声音并保持连接（再点一次继续唱）。要结束使用，在应用中点 **断开连接**，或在通知中点 **停止麦克风**。
- **播放器手机：**后台服务会在熄屏或切换应用时保持麦克风、网络和应用热点。在通知中点 **停止播放器**，或确认返回首页即可停止。有些音乐网站在后台会自动暂停；如需继续播放，请用 **锁定触控** 代替熄屏。
- 重启手机或 Android 关闭应用后，麦克风和播放器都不会自动重新启动。

</details>

<details>
<summary><b>播放器热点和 Wi-Fi 二维码（Android）</b></summary>

没有共用的 Wi-Fi？让播放器自己创建：**声音设置 → 播放器 Wi-Fi 热点 → 创建播放器 Wi-Fi**。允许所请求的权限（Android 13 及以上为附近设备，较旧版本为位置信息）。屏幕会显示 Wi-Fi 名称、密码和 **Wi-Fi 二维码**。

在每部麦克风手机上打开 Wi-Fi 设置，点二维码扫描，扫码后确认连接。如果系统提示没有互联网，请选择保持连接。然后回到 KaraokeLink 选择播放器。二维码在手机本地生成，KaraokeLink 不需要相机权限。

- 这个热点不共享互联网。播放器上的在线音乐可能需要移动数据，某些手机还会断开原来的 Wi-Fi。
- 如需共享网络或使用 5 GHz，请改用 **打开系统热点设置**。
- 手机热点可接入的设备可能少于 8 台。
- 停止播放器或返回首页时，热点会关闭。

</details>

<details>
<summary><b>低延迟模式（Android 播放器）</b></summary>

**低延迟模式** 默认开启（在播放器的 **声音设置** 中）。接收缓冲从 30 ms 改为 15 ms 起步，输出缓冲从 4 个 burst 改为 2 个。网络不稳定时缓冲仍会自动增大。这些是缓冲大小，不是从嘴到音箱的总延迟。

PC 程序的设置中也有 **麦克风低延迟模式**（默认开启）；如果电脑扬声器里的人声有爆音，可将其关闭。

如果人声有爆音或断续，请关闭此模式。比较延迟时，把 **增加麦克风延迟** 设为 0，并关闭麦克风上的回声/混响。更多建议：[延迟测试指南（泰语）](docs/LATENCY.md)。

</details>

<details>
<summary><b>全屏和锁定触控（Android 播放器）</b></summary>

- **全屏**（音乐页面右下角）放大页面且不重新加载歌曲。视频自带的全屏按钮也可以使用。按返回键退出，麦克风保持连接。
- **锁定触控** 用黑色遮罩盖住屏幕，点击和返回键都不起作用。长按 **长按解锁** 才能退出。电源键仍可关闭屏幕。

</details>

<details>
<summary><b>声音、网络说明和限制</b></summary>

- 麦克风手机上：音量、回声和混响，以及 **高级人声设置**（噪声门，默认关闭；回声延迟和反馈；低音、中音、高音）。连接前可在 **麦克风与设备设置** 中选择内置、有线或 USB 麦克风。
- Android 播放器上：**声音设置** 包含 **混音器**（麦克风总音量和支持网站的音乐音量）、扬声器输出和网络信息。
- 现场演唱建议用有线或 USB 音箱。**蓝牙会增加延迟**，因设备而异且无法消除；**增加麦克风延迟** 只能增加延迟。
- 播放器会减轻网络波动（重新排序、自适应缓冲、短暂丢包淡化、时钟漂移校正），但 Wi-Fi 拥挤时仍可能断音。
- 高级设置中的 RTT 和队列数值反映网络状况，不是从嘴到音箱的延迟。
- **Android 麦克风的声音在局域网中不加密**（普通 UDP），请在可信网络中使用。网页麦克风的声音由 WebRTC（DTLS）加密。
- 访客 Wi-Fi、AP/客户端隔离和 VPN 可能导致找不到设备或没有声音。
- 音乐来自应用内打开的网站，有些网站会限制应用内、后台或全屏播放。只能打开 HTTPS 链接。

</details>

<details>
<summary><b>隐私</b></summary>

- 无需账号、无需登录，也没有我们自己的数据库。
- 麦克风声音只在你的本地网络中从手机传到播放器。
- 互联网用于你打开的音乐网站、加载网页麦克风页面（由 GitHub Pages 提供），以及 iPhone/Safari 通过 ntfy.sh 进行几秒钟的加密配对。
- 电脑程序只接收声音，从不请求麦克风权限。

</details>

<details>
<summary><b>语言</b></summary>

Android 应用、电脑程序和网页麦克风支持泰语、英语、简体中文、越南语和印度尼西亚语。

- **Android：**跟随手机语言（不支持时使用英语）。可在首页选择 **语言**，或使用 Android 13 及以上的应用语言设置。请在开始播放器或麦克风之前更改。
- **电脑：**在窗口顶部选择语言（跟随系统或五种语言之一），程序会记住。
- **网页麦克风：**跟随浏览器语言，可用页面顶部的选择框更改。

</details>

<details>
<summary><b>应用内的关于、用户手册和版本历史</b></summary>

- **Android：**在首页两个角色按钮下方：**用户手册**、**版本历史** 和 **关于 KaraokeLink**（版本号和链接）。
- **电脑：**窗口顶部的 **关于和帮助** 按钮，包含关于、用户手册和版本历史标签页。
- **网页麦克风：**页面底部的链接。

三处的版本历史都读取自 [CHANGELOG.md](CHANGELOG.md)，并按应用语言显示。

</details>

<details>
<summary><b>安装和升级</b></summary>

- 从 [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) 下载：`KaraokeLink-<version>.apk`、`KaraokeLink-<version>-windows-x64-setup.exe`、`KaraokeLink-<version>-windows-x64.exe`，以及用于校验的 `SHA256SUMS.txt`。
- APK 是使用永久密钥签名的正式版本。旧的预览版使用不同的密钥，需要先卸载一次；之后新版本可以直接覆盖安装。
- 电脑和所有手机请使用同一版本。

</details>

<details>
<summary><b>开发者</b></summary>

**Android**（`app/`）：JDK 17 或 21（Gradle 8.11 不能在 JDK 25 上运行）、Android SDK 35、NDK 27.0.12077973 和 CMake 3.22.1。设置 `JAVA_HOME` 和 `ANDROID_HOME` 后运行：

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
```

Debug APK：`app/build/outputs/apk/debug/app-debug.apk`。

**Windows 电脑**（`desktop/`，Tauri 2）：Rust stable（MSVC）、带 Windows SDK 的 Visual Studio C++ 生成工具、WebView2 和 Node.js LTS。

```powershell
cd desktop
npm ci
npm run dev        # 开发构建
npm test           # Rust 协议和原生音频测试
npm run test:ui    # 界面测试
npm run build      # 发布 EXE + NSIS 安装程序
```

在仓库根目录同时构建两者：`powershell -File scripts/build.ps1`（用 `-Target Android` 或 `-Target Desktop` 只构建一个）。

**网页麦克风**（`web-mic/`）：Node 24 及以上，`npm test` 和 `npm run build`（把 `public/` 复制到 `dist/`）。

**发布流程：**每次推送到 `main` 都会选定一个共用版本号，并行构建和测试 Android 与 Windows，全部通过后才发布一个 GitHub Release，其中包含已签名的 APK、两个 EXE、`SHA256SUMS.txt`，以及根据 [CHANGELOG.md](CHANGELOG.md) 中 `[Unreleased]` 部分生成的五种语言说明。Pull request 只构建和测试。网页麦克风由单独的工作流部署到 GitHub Pages。

文档：[架构](docs/ARCHITECTURE.md) · [局域网协议（泰语）](docs/PROTOCOL.md) · [真机测试](docs/TESTING.md) · [发布流程（英文）](docs/RELEASING.md) · [延迟测试（泰语）](docs/LATENCY.md) · [用户指南（泰语）](docs/USER_GUIDE.md) · [电脑主机（英文）](desktop/README.md) · [网页麦克风（英文）](web-mic/README.md)

</details>
