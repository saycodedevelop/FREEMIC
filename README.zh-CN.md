# KaraokeLink

🌐 [English](README.md) · [ไทย](README.th.md) · **[简体中文](README.zh-CN.md)** · [Tiếng Việt](README.vi.md) · [Bahasa Indonesia](README.id.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md)

[![Build](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml/badge.svg)](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml)
[![Release](https://img.shields.io/github/v/release/saycodedevelop/FREEMIC)](https://github.com/saycodedevelop/FREEMIC/releases/latest)

用手机组成的无线卡拉 OK 混音台，适合在家或聚会使用。
一部 Android 手机或一台 Windows 电脑作为 **主设备**：连接音箱，最多混合 **8 个通道**。
其他手机作为 **发送设备**：通过同一 Wi-Fi 发送 **麦克风** 或手机上其他应用播放的 **音乐/乐器**。
无需账号，也没有我们自己的服务器，音频始终留在你的局域网内。

开发者：**saycode development** · 💵 [支持开发者](docs/SUPPORT.md)

许可证 [MIT](LICENSE) · [代码签名政策](CODE_SIGNING_POLICY.md) · [隐私政策](docs/PRIVACY.md#zh-CN) · [使用条款](docs/TERMS.md#zh-CN) · 如果 Windows 显示 "Windows protected your PC"，请点 **More info → Run anyway**（文件尚未使用证书签名，正在办理中）

**[下载最新版本](https://github.com/saycodedevelop/FREEMIC/releases/latest)** · [版本历史](CHANGELOG.md)

| 设备 | 下载 / 打开 |
|---|---|
| 📱 Android 9+ 手机（主设备和发送设备；发送音乐需 Android 10+） | 从 [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) 下载 `KaraokeLink-<version>.apk` |
| 💻 Windows x64 电脑（主设备） | 从 [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) 下载安装程序 `…-windows-x64-setup.exe` 或免安装的 `…-windows-x64.exe` |
| 🎤 网页麦克风，适用于 iPhone 或 Android（无需安装，配合电脑主设备使用） | [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/) · 扫描电脑程序中的二维码打开 |

## 截图

<table><tr>
<td><img src="docs/screenshots/android-start-en.png" width="185" alt="首页：选择主设备或发送设备"></td>
<td><img src="docs/screenshots/android-mixer-en.png" width="185" alt="Android 主设备混音台"></td>
<td><img src="docs/screenshots/android-mic-en.png" width="185" alt="连接中的麦克风发送设备"></td>
<td><img src="docs/screenshots/android-music-en.png" width="185" alt="音乐/乐器发送设备"></td>
</tr></table>

<table><tr>
<td><img src="docs/screenshots/pc-mixer-en.png" width="560" alt="电脑主设备混音台"></td>
<td><img src="docs/screenshots/web-mic-en.png" width="185" alt="网页麦克风"></td>
</tr></table>

使用示例数据渲染的 Android 应用、电脑程序和网页麦克风界面（英文界面）· [用户指南（泰语）](docs/USER_GUIDE.md)

## 快速开始

**1. Android 手机作为主设备 + Android 手机作为发送设备**

1. 在所有手机上安装同一个 APK，并连接到同一 Wi-Fi（没有 Wi-Fi？主设备可以在 **连接** 页创建）。
2. 在连接音箱的手机上点 **用作主设备**，并保持应用打开。每个连上的发送设备都会在 **混音台** 页拥有自己的通道。
3. 在每位演唱者的手机上点 **用作发送设备** → **发送麦克风**，允许麦克风和通知，选择主设备，等待显示 **麦克风已就绪**。
4. 在播放音乐的手机上（Android 10+）点 **用作发送设备** → **发送音乐/乐器**，选择主设备，Android 询问共享屏幕时点 **立即开始**，然后在任意应用中播放音乐。

**2. Windows 电脑作为主设备 + Android 发送设备和网页麦克风**

1. 在电脑上安装并打开 KaraokeLink，程序会自动开始接收。Windows 防火墙询问时，允许专用网络，然后选择 **输出扬声器**。
2. 已安装应用的 Android 手机：点 **用作发送设备**，选择 **麦克风** 或 **音乐/乐器**，再选择 **KaraokeLink PC**。
3. 没有安装应用的手机（iPhone 或 Android）：扫描电脑上 **扫码连接** 卡片中的二维码打开网页麦克风。
4. 在电脑上用任意应用或浏览器播放音乐（如 YouTube、Spotify），Windows 会把它和混音台输出混在一起；也可以用手机以 **音乐/乐器** 方式发送。

**3. iPhone 或 Android 上的网页麦克风（需要电脑主设备）**

1. 把手机连接到与电脑相同的 Wi-Fi，扫描电脑上的二维码（iPhone 用相机，Android 用 Chrome）。
2. 点 **启动麦克风** 并允许麦克风（Android Chrome 还需允许本地网络/Local Network 访问）。
3. 唱歌期间请保持页面打开并位于前台。

在 Android 上，首次打开会显示 3 步指南，可以跳过，也可以随时点顶部的 **?** 按钮重新打开。

---

_点击下面的主题展开详情。_

<details>
<summary><b>主设备、发送设备和通道</b></summary>

- **主设备** 连接音箱（Android 手机或 Windows 电脑），接收所有发送设备的声音并混合输出到音箱。它没有内置音乐播放器。
- **发送设备** 向主设备发送一个通道：**麦克风**（APK 或网页麦克风）或 **音乐/乐器**（Android 10+ 上的 APK）。
- 混音台中的每个通道显示类型（麦克风或音乐）、IP、电平表和大致缓冲（≈ ms）。音量可在 0–200% 之间调节，点 **静音** 可让该通道静音而不断开连接。新发送设备进入某个通道时从 100%、未静音开始。
- 通道上方的 **总音量** 调整整体混音。
- 所有声音都在主设备上处理。每个通道的音量、低音/高音、混响和静音是一组共享设置，可在主设备和作为麦克风的手机上调节（任一方调整另一方随之变化，以主设备为准）。手机始终发送原始麦克风声音。

</details>

<details>
<summary><b>查找主设备和通过 IP 连接</b></summary>

发送设备会在同一 Wi-Fi 中自动查找 Android 和电脑主设备（mDNS、UDP 广播；如果暂时没有回应，会在本地 Wi-Fi 网段内做一次短暂的单播扫描）。列表显示每台设备的品牌、型号和 IP。用这种方式找到电脑可能需要几秒钟。

如果找不到主设备：

1. 确认主设备正在运行，且所有设备在同一 Wi-Fi 中，然后点 **重新搜索**。
2. 在 Android 主设备的 **连接** 页（或顶部状态下方）查看 IP；在电脑上查看 **通过 IP 连接**。
3. 在发送设备上打开 **通过 IP 连接** 并输入该地址。

访客 Wi-Fi、AP/客户端隔离、部分手机热点和 VPN 可能会阻止设备互相连接。

- **扫描二维码（Android）：** 在发送设备上点按 **扫描二维码**，扫描 Android 主设备 **连接** 页中的二维码或电脑程序中的网页麦克风二维码即可立即连接，即使网络阻止自动发现也可以。

</details>

<details>
<summary><b>音乐/乐器（Android 10+）</b></summary>

**音乐/乐器** 发送设备会把手机上其他应用正在播放的声音（音乐应用、钢琴或鼓应用等）以独立通道发送到主设备。

- Android **每次连接** 都会请求共享或录制屏幕，请点 **立即开始**。应用只使用音频，从不录制屏幕。
- 部分应用（通常是流媒体或带 DRM 的应用）禁止采集音频，通道会保持无声。一段时间没有声音时应用会提示，请换一个应用。
- 不会采集通话声音。**发送时让本机静音**（默认开启）会在发送期间把发送设备的媒体音量设为 0；如果该手机连采集到的声音也一起静音，应用会恢复音量并建议使用耳机。
- 音乐以 **立体声** 发送（Wi-Fi 用量约为麦克风的 2 倍）；0.5.0 主设备接收单声道。
- 主设备必须运行 KaraokeLink 0.5 或更高版本。若主设备是 0.4，连接超时后应用会提示更新主设备。
- Android 9 无法发送音乐（按钮会被禁用并附说明），但仍可作为主设备或麦克风发送设备。
- 如果从系统通知中停止共享，音乐发送会停止，重新选择主设备即可继续。

</details>

<details>
<summary><b>网页麦克风（iPhone 和 Android）</b></summary>

网页麦克风是网页 [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/)，属于 **麦克风** 发送设备，**只能配合 Windows 电脑主设备使用**（不能配合 Android 主设备）。扫描电脑程序中的二维码打开，二维码包含电脑的局域网地址和一次性密钥。页面提供启动、静音、停止按钮、本通道的音量、低音、高音和混响滑块（与电脑同步）、电平表、**诊断信息** 部分和 14 种语言。

- **Android（Chrome）：** 页面在局域网内直接连接电脑，并直接从麦克风读取声音以减少延迟。首次使用时 Chrome 会请求 **本地网络（Local Network）** 权限，请与麦克风一起允许。
- **iPhone（Safari）：** Safari 不允许网页直接访问局域网内的电脑，因此改为通过公共中继 [ntfy.sh](https://ntfy.sh) 配对。配对消息使用二维码中的密钥进行端到端加密（AES-256-GCM），中继只能看到无法读取的数据。手机和电脑在这几秒内都需要联网。
- **两种方式** 都只在加载页面和配对时使用互联网。音频从手机经局域网直接发送到电脑（加密 WebRTC），不经过 STUN/TURN 服务器。
- ntfy.sh 按公网 IP 限制匿名使用（目前每天约 250 条消息）。一次 iPhone 配对使用 3 条消息，因此共用一条宽带的家庭每天大约可配对 iPhone 80 次。Android 的直接配对不占用此额度。
- 唱歌时请保持页面打开并位于前台。锁屏或切换应用可能导致浏览器停止麦克风。使用期间页面会请求浏览器保持屏幕常亮。
- 电脑每次重新开始接收时二维码都会改变。如果电脑刚重启，请重新扫描。

</details>

<details>
<summary><b>Windows 电脑主设备</b></summary>

- **系统要求：** Windows x64。安装程序（`…-windows-x64-setup.exe`）会处理 Microsoft Edge WebView2；免安装的 `…-windows-x64.exe` 需要电脑已安装 WebView2。
- **防火墙：** Windows 询问时，允许 KaraokeLink 使用 **专用网络**，并把电脑的 Wi-Fi 设为专用网络。程序使用 UDP 40100（控制）、40101（发现）、40102（Android 音频）、TCP 40103（网页麦克风配对）和 UDP 5353（mDNS）。网页麦克风音频通过随机 UDP 端口的 WebRTC 传输。
- **接收音频** 开关：打开程序时默认开启。关闭可释放扬声器和网络（会保持关闭，直到再次打开）。
- **输出扬声器：** 所有混音通道都从这个扬声器输出（程序会记住）。插入 USB 扬声器后点 **刷新设备**。扬声器必须支持 48 kHz 音频。接收中也可以切换，声音可能短暂中断。
- **8 通道混音台：** 每个通道卡片显示类型（麦克风 或 音乐/乐器）、来源（Android 或 浏览器）、IP、电平表、缓冲、0–200% 音量滑块和静音按钮。
- **总音量** 调整整体混音。关闭 **全部声音** 开关可立即让电脑上的所有通道静音而不断开任何人；重启程序后声音总会恢复开启。
- **全部麦克风静音（0.8）** 在休息或通知时一次静音所有麦克风，音乐继续播放；同一按钮可全部取消静音。在电脑上，桌面设置（低延迟模式、已记住的设备）位于页头的齿轮按钮；**扫码连接** 卡片包含二维码、内置 Wi-Fi 和 IP 地址。
- **音频传输（0.8.3）：** 位于桌面设置（电脑）或设置标签页（Android）。**自动**（默认）发送未压缩的声音，并把声音经常断续的手机切换为 Opus 压缩；**最低延迟** 从不压缩；**节省 Wi-Fi** 让所有 0.8.3 及以上的手机压缩（数据约为六分之一，包数减半，延迟增加约 7 ms），适合拥挤或较远的 Wi-Fi。**音乐质量** 标准 / 高 设置压缩音乐的码率。旧版手机和网页麦克风始终不压缩。压缩的通道显示 **Opus**。从 0.8.7 起（手机和主设备都需要），每个压缩数据包都附带上一个数据包，丢失单个数据包毫无影响；压缩的音乐会请求重发丢失的数据包；**自动**只在手机的声音持续掉音一段时间后（最近 6 个 5 秒时段中有 3 个）才切换为压缩。
- **音乐：** 电脑没有内置播放器。用电脑上的任意应用或浏览器播放（Windows 会混音），或用手机以 音乐/乐器 方式发送。
- **窗口按钮：** **–** 最小化到任务栏，**隐藏到托盘** 隐藏窗口且接收继续运行（点击托盘图标重新打开），**□** 最大化，**×** 退出程序；如有发送设备已连接或正在录音，会先询问。
- **单实例：** 再次打开 KaraokeLink 会把已有窗口调到前面（包括隐藏在托盘中的），不会启动第二个。
- **应用内更新：** 用安装程序安装的版本会自动检查新版本（也可在 关于和帮助 中点 **检查更新**），点 **更新** 即可下载、安装并重新启动。接收音频会短暂停止，发送设备会自动重新连接。免安装的 `…-windows-x64.exe` 则显示下载页面链接。第一个支持应用内更新的版本需要手动安装一次。
- 没有路由器或路由器离房间太远？在 **扫码连接** 卡片中打开 **内置 Wi-Fi**，电脑会创建自己的 Wi-Fi（电脑能上网时使用 Windows 移动热点，否则使用 Wi-Fi Direct）。电脑只接收音频，因此不需要麦克风权限。

更多信息（英文）：[desktop/README.md](desktop/README.md)

</details>

<details>
<summary><b>最多 8 个通道及原因</b></summary>

一台主设备（Android 手机或电脑）最多同时接收 **8 个通道**。麦克风、音乐/乐器发送设备和网页麦克风共用这 8 个名额。主设备会显示已连接数量（例如 **3/8**），第 9 台发送设备会收到主设备已满的提示。每台发送设备可单独连接和停止。

为什么是 8：每个通道每秒发送 200 个 504 字节的数据包（每包 5 ms 的 48 kHz 单声道音频），约 0.8 Mbps 音频，加上 Wi-Fi 包头约 1 Mbps，并且持续发送。因此 8 个通道约为 8 Mbps 持续且对延迟敏感的流量。超过这个数量，普通家用 Wi-Fi 更容易出现爆音和延迟。多台设备同时发送时，请靠近路由器，尽量使用 5 GHz，并避开拥挤的访客网络。

</details>

<details>
<summary><b>通道设置、测量延迟和名称</b></summary>

在主设备（Android 或电脑）的混音台中点按通道上的设置按钮，打开 **通道设置**。
- **名称：** 发送设备会自动发送名称（可在 Android 应用和网页麦克风中修改自己的名称），主设备也可为通道改名，最多 32 个字符。
- **低音 / 高音：** 每个通道可调 ±12 dB。
- **混响：** 共用一套混响，每个通道选择发送量 0–100%。
- **回声（0.8）：** 共用一套卡拉 OK 回声，每 200 ms 重复人声并逐渐减弱，不会让人声变慢；每个通道选择发送量 0–100%。与音量、低音/高音和混响一样，与手机和网页麦克风共用（主设备 0.8 或更新版本）。
- **音色预设（0.8）：** 仅限麦克风通道：自然、温暖、明亮、房间、大厅和卡拉 OK，一次设置低音、高音、混响和回声；**存为我的音色** 可在该设备上保存自己的设置。从 0.8.1 起，手机和网页麦克风在自己的通道控制中也有同样的预设。
- **人声时降低音乐（0.8）：** 仅限音乐通道，默认关闭：有人对麦克风唱歌或说话时音乐降低 10 dB，约 1 秒后恢复；期间通道显示 **已降低**。
- **主持人麦克风（压低音乐）（0.8.8）：** 仅限麦克风通道，“辅助”标签，默认关闭：主持人麦克风说话时，所有音乐通道降低 18 dB，停止说话约 2 秒后恢复；音乐显示 **已降低**，该麦克风显示 **主持人麦**。按设备记住。
- 设置分为三个标签页：**声音**（音色、混响、回声、调号、预设）、**辅助**（防喷/防风、防啸叫、自动音量、消除人声、人声时降低音乐）和 **设备**（名称、缓冲、延迟、断开/封禁、重置、忘记）。
- **去除人声：** 仅限立体声音乐通道。减弱歌曲中间的人声并保留低音，适用于人声位于中间的歌曲。
- **防风/防喷麦 · 防啸叫 · 自动电平：** 仅限麦克风通道。减弱 p/b 喷麦声，麦克风靠近扬声器产生啸叫时自动只压低该频率（不增加延迟），并让小声和大声的演唱者音量更接近（关 / 轻 / 中）。默认开启。
- **音调：** 仅限音乐通道。升降 ±6 个半音，速度不变；该通道会多出约 20–35 ms 延迟（麦克风通道不受影响）。
- **测量延迟：** 仅限麦克风通道。点按 **测量延迟** 后有 5 秒时间把手机拿到扬声器附近（可取消）。随后主设备在约 10 秒内播放 8 次测试扫频（期间该通道静音，发送设备暂时关闭自身的噪声门和效果），并显示真实往返延迟（ms），包括扬声器、空气、麦克风和 Wi-Fi。无法测量时会说明原因，例如声音太小或环境太吵。
- **记住设备：** 主设备最多记住 64 台发送设备的名称、音量、低音/高音、混响和去除人声设置，下次连接时立即恢复（不记住静音）。使用 **重置通道** 恢复默认，或 **忘记此设备** 删除已记住的设置。

</details>

<details>
<summary><b>录音</b></summary>

在主设备的总音量旁点按 **录音**，把扬声器播放的全部声音（麦克风、音乐和效果）保存为 M4A 文件。录音时显示红点和时长；点按 **停止** 保存。

- **电脑：** `Music\KaraokeLink`，可一键打开文件夹
- **Android 10 及以上：** Music/KaraokeLink 文件夹
- **Android 9：** 应用自己的文件夹（卸载应用时会删除）
- 存储空间快满时会自动停止并保存，文件仍可播放。

</details>

<details>
<summary><b>熄屏和后台运行（Android）</b></summary>

- **发送设备：** 连接后可以熄屏或切换到其他应用，通知会显示正在发送音频。**麦克风静音** / **音乐静音** 会暂停声音但保持连接（再点一次即可继续）。要停止发送，请在应用中点 **断开连接**，或在通知中点 **停止麦克风** / **停止音乐**。
- **主设备：** 后台服务会在熄屏或切换应用时保持混音台、连接和应用热点。可在应用中点 **停止主设备**（需确认）或在通知中停止。
- 主设备和发送设备都不会在重启后或 Android 关闭应用后自动启动。

</details>

<details>
<summary><b>主设备热点和 Wi-Fi 二维码（Android）</b></summary>

没有共用的 Wi-Fi？让主设备自己创建：**连接** 页 → **创建主设备 Wi-Fi**，然后允许所请求的权限（Android 13+ 为附近设备，旧版 Android 为位置信息）。屏幕会显示 Wi-Fi 名称、密码和用于连接的二维码。

在每台发送设备上打开 Wi-Fi 设置，点扫码按钮，扫描后确认。如系统询问，请在没有互联网时也保持连接。然后回到 KaraokeLink 选择主设备。二维码在手机本地生成，应用不需要相机权限。

- 此热点不共享互联网，部分手机会断开当前 Wi-Fi。
- 如需共享互联网或使用 5 GHz，请改用 **打开系统热点设置**。
- 部分手机热点可连接的设备少于 8 台。
- 主设备停止时热点也会停止。

</details>

<details>
<summary><b>低延迟模式（Android 和电脑）</b></summary>

Android 主设备的 **低延迟模式** 默认开启（在 **混音台** 页），把每个通道的初始接收缓冲从 30 ms 降到 15 ms。网络不稳定时缓冲仍会自动增大。这些数字是缓冲大小，不是从嘴到音箱的总延迟。

电脑主设备在 **桌面设置** 中有 **低延迟模式**（默认开启），使用最短的电脑缓冲。如有爆音可关闭（稳定模式）。

如果人声有爆音或断续，请关闭此模式。要比较延迟，请把 Android 主设备上的 **增加麦克风延迟** 设为 0，或在“通道设置”中使用 **测量延迟**。参见 [延迟测试（英文）](docs/LATENCY.md)。

</details>

<details>
<summary><b>声音、网络说明和限制</b></summary>

- 麦克风发送设备上：主设备上本通道的 **音量、低音、高音、混响** 滑块，以及与主设备共享的麦克风静音。噪声门（默认关闭）在 **麦克风与设备设置** 中，连接前也可在那里选择内置、有线或 USB 麦克风。
- Android 主设备上：**设置** 页用于选择有线/USB 或蓝牙输出，并包含高级设置和连接信息。同时请在 Android 的媒体输出中选择相同的扬声器。
- 现场演唱请使用有线或 USB 扬声器。**蓝牙有延迟**，取决于设备且无法消除；**增加麦克风延迟** 只能增加延迟。
- 主设备会缓解网络抖动（数据包重排、自适应缓冲、短暂丢包补偿、时钟漂移校正），但拥挤的 Wi-Fi 仍可能导致断续。
- 高级设置中的 RTT 和队列数值是网络信息，不是从嘴到音箱的延迟。
- 麦克风为 48 kHz 单声道；音乐/乐器为 48 kHz 立体声（发往 0.5.0 主设备时为单声道）。
- **来自 Android 发送设备的音频在局域网内已加密**（自 0.9.1 起，每次连接使用新密钥，XChaCha20-Poly1305）；来自旧版应用的通道会在主设备上显示“未加密”。网页麦克风音频由 WebRTC（DTLS）加密。
- 访客 Wi-Fi、AP/客户端隔离和 VPN 可能导致无法发现设备或没有声音。

</details>

<details>
<summary><b>隐私</b></summary>

- 无需账号、无需登录，也没有我们自己的数据库。
- 音频只在你的局域网内从发送设备传到主设备。
- 音乐/乐器只使用音频，从不录制或发送屏幕画面。
- 互联网用于加载网页麦克风页面（托管在 GitHub Pages），以及 iPhone/Safari 通过 ntfy.sh 进行几秒钟的加密配对。
- 电脑程序只接收音频，不请求麦克风权限。
- 相机仅用于扫描连接二维码。首次点按扫描时请求相机权限；二维码在手机上识别，图像不会被保存或发送。

</details>

<details>
<summary><b>语言</b></summary>

Android 应用、电脑程序和网页麦克风支持 14 种语言：泰语、英语、简体中文、越南语、印度尼西亚语、俄语、日语、韩语、西班牙语、葡萄牙语（巴西）、法语、德语、印地语和阿拉伯语（从右向左）。版本历史和发行说明只有前 5 种语言，其他语言显示英语。

- **Android：** 跟随手机语言（不支持时使用英语）。可在首页选择 **语言**，或使用 Android 13+ 的应用语言设置。
- **电脑：** 在窗口顶部选择语言（跟随系统或 14 种语言之一），程序会记住。
- **网页麦克风：** 跟随浏览器语言，可在页面顶部的选择器中更改。

</details>

<details>
<summary><b>应用内的关于、用户手册和版本历史</b></summary>

- **Android：** 首页的 **用户手册**、**版本历史** 和 **关于 KaraokeLink**（版本号和链接）。
- **电脑：** 窗口顶部的 **关于和帮助** 按钮，包含关于、用户手册和版本历史标签页。
- **网页麦克风：** 页面底部的关于、用户手册和版本历史链接。

三处的版本历史都读取自 [CHANGELOG.md](CHANGELOG.md)，并按应用语言显示。

</details>

<details>
<summary><b>安装和更新</b></summary>

- 从 [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) 下载：`KaraokeLink-<version>.apk`、`KaraokeLink-<version>-windows-x64-setup.exe`、`KaraokeLink-<version>-windows-x64.exe`，以及用于校验文件的 `SHA256SUMS.txt`。
- APK 是使用永久密钥签名的正式版本。旧预览版使用不同密钥，需要先卸载一次；之后的新版本可直接覆盖更新。
- 请把主设备和所有发送设备更新到同一版本。0.5 发送设备需要 0.5 主设备；向 0.4 主设备发送音乐时会提示更新主设备。
- 从 0.5.0 起，Android 应用不再提供音乐播放器、YouTube 搜索、全屏和触控锁定。请用 音乐/乐器 发送设备发送音乐，或在电脑上的应用中播放。

</details>

<details>
<summary><b>支持开发者</b></summary>

KaraokeLink 免费且开源。如果它对你有帮助，可以在这里支持开发。

- 💵 **USDT · BEP20 (BNB Smart Chain):** `0x8993da4718C78DCF237c219A8EF5EC8cBc48Bd38`
- 💵 **USDT · TRC20 (Tron):** `TNZcck1BLEaGZZi5wCrKqzuv3snpYbmRVK`

> ⚠️ 请只在所示网络上发送 USDT。通过其他网络发送或发送其他币种将会丢失且无法找回。

</details>

<details>
<summary><b>开发者</b></summary>

Opus 编解码器（libopus v1.5.2）是 git 子模块：构建 Android 或电脑应用前，请用 `git clone --recurse-submodules` 克隆，或在已有克隆中运行 `git submodule update --init`。

**Android**（`app/`，Kotlin + Jetpack Compose + Oboe）：JDK 17 或 21（Gradle 8.11 无法在 JDK 25 上运行）、Android SDK 35、NDK 27.0.12077973 和 CMake 3.22.1。设置 `JAVA_HOME` 和 `ANDROID_HOME` 后运行：

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
```

调试 APK 位于 `app/build/outputs/apk/debug/app-debug.apk`。

**Windows 电脑**（`desktop/`，Tauri 2 + React/shadcn）：Rust stable（MSVC）、带 Windows SDK 的 Visual Studio C++ 生成工具、WebView2 和 Node.js LTS。

```powershell
cd desktop
npm ci
npm run dev           # 开发构建
npm test              # 协议和原生音频测试（Rust）
npm run test:ui       # TypeScript 检查和界面测试（Vitest）
npm run test:browser  # 构建界面并在浏览器中测试
npm run build         # 构建 React 界面，再生成 EXE + NSIS 安装程序
```

在仓库根目录构建：`powershell -File scripts/build.ps1`（Android 调试 APK 和电脑程序；加 `-Target Android` 或 `-Target Desktop` 只构建其一）。

**网页麦克风**（`web-mic/`，React/shadcn + Vite）：Node 24 或更高版本。

```powershell
cd web-mic
npm ci
npm test              # 单元测试
npm run test:browser  # 浏览器测试
npm run build         # 把页面构建到 dist/
```

**发布：** 每次推送到 `main` 时会选定一个共享版本号，并行构建和测试 Android 与 Windows，全部通过后创建一个 GitHub Release，包含已签名的 APK、两个 EXE 文件、`SHA256SUMS.txt`，以及来自 [CHANGELOG.md](CHANGELOG.md) `[Unreleased]` 部分的 5 语言发布说明。Pull request 只构建和测试。网页麦克风通过自己的工作流部署到 GitHub Pages。

文档：[混音台约定（英文）](docs/MIXER.md) · [架构（英文）](docs/ARCHITECTURE.md) · [局域网协议（英文）](docs/PROTOCOL.md) · [真机测试（英文）](docs/TESTING.md) · [发布流程（英文）](docs/RELEASING.md) · [延迟测试（英文）](docs/LATENCY.md) · [用户指南（泰语）](docs/USER_GUIDE.md) · [电脑程序（英文）](desktop/README.md) · [网页麦克风（英文）](web-mic/README.md)

</details>
