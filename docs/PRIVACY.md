# KaraokeLink Privacy Policy

[English](#en) · [ไทย](#th) · [简体中文](#zh-CN) · [Tiếng Việt](#vi) · [Bahasa Indonesia](#id) · [Русский](#ru) · [日本語](#ja) · [한국어](#ko) · [Español](#es) · [Português (Brasil)](#pt-BR) · [Français](#fr) · [Deutsch](#de) · [हिन्दी](#hi) · [العربية](#ar)

Web page: [saycodedevelop.github.io/FREEMIC/privacy.html](https://saycodedevelop.github.io/FREEMIC/privacy.html) · [Terms of Use](TERMS.md)

<a id="en"></a>

## English

### KaraokeLink Privacy Policy

Effective date: 2026-12-04

KaraokeLink is a free, open-source karaoke system for Android, Windows and web browsers, made by saycode development. This policy explains what information the apps handle and where it goes. In short: there are no accounts, no analytics, no ads and no tracking, and nothing is sent to the developers.

#### 1. What KaraokeLink does not do

- You do not need an account, and you never sign in.
- The apps contain no analytics, advertising, tracking or crash-reporting services.
- The developers receive no data from the apps: no audio, recordings, names, device IDs or usage information. KaraokeLink has no server or database of its own.

#### 2. Audio and control stay on your local network

- Microphone audio, music, mixer settings and control messages go directly between your own devices (the main device, the phones used as microphones or music senders, and the web microphone page) over your Wi-Fi or local network. They are not sent to the internet.
- So that the main device can show and remember a sender, the sender tells it a display name (by default the phone's device name; you can change it) and a random device ID that the app created. This information also stays on your local network.
- Sound from Android phones with app 0.9.1 or newer is encrypted on the network, with a new key for every connection; web microphone sound is encrypted by WebRTC. Control messages, and sound from older apps, are not encrypted, so use a network you trust.

#### 3. What goes to the internet, and why

- **Update checks and downloads (GitHub).** The Windows and Android apps ask GitHub Releases from time to time whether a newer version exists, and download it when you choose to update (`github.com`, `api.github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`). These requests contain no personal information, but like every internet request they show your IP address to GitHub. Downloaded updates are checked before they are installed.
- **The web microphone page (GitHub Pages).** The web microphone is a page at `saycodedevelop.github.io/FREEMIC`. Your browser loads the page, its version number and its change list from GitHub Pages, which receives your IP address and browser information like any web host. After that the page sends audio only to your PC on the local network.
- **Pairing on iPhone/Safari (ntfy.sh).** When a browser cannot reach the PC directly (iPhone/Safari block this), the web microphone page and the PC exchange a short pairing message through the public relay `ntfy.sh`. The message is end-to-end encrypted with a key that exists only in the QR code, so the relay cannot read or change it. The relay sees only the encrypted data, its size and timing, topic names that do not reveal the key, and the IP addresses of the devices. Pairing takes a few seconds and ntfy.sh keeps messages only for a short time. Audio never passes through the relay. While the PC main device is running, it stays connected to the relay so that it can answer such pairings.
- **Windows Mobile hotspot.** If you turn on the built-in Wi-Fi on the PC and Windows uses its Mobile hotspot, phones that join it can also use the PC's internet connection. That traffic belongs to the phones and is handled by Windows; KaraokeLink does not read it. Only you decide whether to turn the built-in Wi-Fi on. The Android built-in Wi-Fi and the PC's Wi-Fi Direct mode have no internet access.
- **Links you open.** Links in the apps (project page, downloads, support, these policies) open in your browser. Those websites have their own privacy policies.

#### 4. What is stored on your devices

This information stays on the device where it is created and is never sent to the developers. Uninstalling the app, clearing its data or clearing the website data in your browser removes it; recordings are files that you keep or delete yourself.

- **Settings:** language, mixer and sound settings, chosen audio devices and, on the PC, the built-in Wi-Fi name, password and band.
- **Remembered devices:** the main device remembers up to 64 sender devices: the name each one sent or that you gave it, and its channel settings, filed under a short hash of the device's random ID (the ID itself is not kept).
- **Sender identity:** an Android phone keeps its own random device ID and the name it uses as a sender.
- **Recordings:** when you press Record, the main device saves the mix as an `.m4a` file in the `Music/KaraokeLink` folder (on Android 9 and older, in the app's own Music folder). Recordings stay on the device until you delete them, and leave it only if you share them.
- **Web microphone:** the browser's local storage keeps the microphone name, its random device ID and the chosen language for this website only.
- **Updates:** downloaded update files are kept only until they are installed.

#### 5. Permissions and why they are needed

- **Microphone:** to send your voice when a phone or browser is used as a microphone, and to capture music played by other apps on Android. Audio goes only to your main device.
- **Camera (Android):** only while you scan a QR code to connect. The images are decoded on the phone and never saved or sent anywhere.
- **Nearby Wi-Fi devices (Android 13 and newer) or location (Android 12 and older):** Android requires this permission to start the app's own Wi-Fi hotspot. KaraokeLink does not read or store your location.
- **Notifications:** to show the notification Android requires while the microphone, music sending or the main device runs in the background.
- **Screen capture consent (Music & instruments):** Android shows this request so that the app can capture the sound played by other apps. KaraokeLink uses only the sound; it never records or sends the picture on your screen.
- **Bluetooth (nearby devices):** only when you choose a Bluetooth speaker or headphones as the output, to list them.
- **Install apps:** lets the in-app updater hand a verified update downloaded from GitHub to Android's installer. You confirm every installation.
- **Network access (no prompt):** to find your devices and send audio over your local network, and for the internet uses listed above.

#### 6. Children

KaraokeLink is a general-audience app. It does not collect personal information from anyone, including children. Recordings made with the app stay on your device; parents and guardians decide whether recordings of children are made or shared.

#### 7. Contact

For questions about this policy, open an issue on [GitHub](https://github.com/saycodedevelop/FREEMIC/issues). Issues are public, so please do not post personal information there.

#### 8. Changes to this policy

When the apps change in a way that affects this policy, it will be updated here with a new effective date. The history of every change is public in the project repository, and the apps always link to the current version. See also the [Terms of Use](TERMS.md#en).

---

<a id="th"></a>

## ไทย

### นโยบายความเป็นส่วนตัวของ KaraokeLink

มีผลตั้งแต่: 2026-12-04

KaraokeLink เป็นระบบคาราโอเกะฟรีและโอเพนซอร์สสำหรับ Android, Windows และเว็บเบราว์เซอร์ พัฒนาโดย saycode development นโยบายนี้อธิบายว่าแอปจัดการข้อมูลอะไรบ้างและข้อมูลไปที่ใด โดยสรุปคือ ไม่มีบัญชีผู้ใช้ ไม่มีการวิเคราะห์การใช้งาน ไม่มีโฆษณา ไม่มีการติดตาม และไม่มีข้อมูลใดถูกส่งไปยังผู้พัฒนา

#### 1. สิ่งที่ KaraokeLink ไม่ทำ

- ไม่ต้องสร้างบัญชีและไม่ต้องลงชื่อเข้าใช้
- แอปไม่มีบริการวิเคราะห์การใช้งาน โฆษณา การติดตาม หรือการส่งรายงานข้อขัดข้อง
- ผู้พัฒนาไม่ได้รับข้อมูลใด ๆ จากแอป ทั้งเสียง ไฟล์บันทึก ชื่อ รหัสอุปกรณ์ หรือข้อมูลการใช้งาน KaraokeLink ไม่มีเซิร์ฟเวอร์หรือฐานข้อมูลของตัวเอง

#### 2. เสียงและการควบคุมอยู่ในเครือข่ายภายในของคุณ

- เสียงไมค์ เพลง ค่ามิกเซอร์ และข้อความควบคุม ส่งตรงระหว่างอุปกรณ์ของคุณเอง (เครื่องหลัก มือถือที่ใช้เป็นไมค์หรือเครื่องส่งเสียงเพลง และหน้าเว็บไมค์) ผ่าน Wi-Fi หรือเครือข่ายภายในของคุณ ไม่ได้ส่งออกไปยังอินเทอร์เน็ต
- เพื่อให้เครื่องหลักแสดงและจดจำเครื่องส่งเสียงได้ เครื่องส่งเสียงจะแจ้งชื่อที่แสดง (ค่าเริ่มต้นคือชื่ออุปกรณ์ของมือถือ ซึ่งเปลี่ยนได้) และรหัสอุปกรณ์แบบสุ่มที่แอปสร้างขึ้น ข้อมูลนี้ก็อยู่ในเครือข่ายภายในของคุณเช่นกัน
- เสียงจากมือถือ Android ที่ใช้แอป 0.9.1 ขึ้นไปเข้ารหัสระหว่างส่งผ่านเครือข่าย โดยใช้กุญแจใหม่ทุกครั้งที่เชื่อมต่อ ส่วนเสียงจากเว็บไมค์เข้ารหัสด้วย WebRTC ข้อความควบคุมและเสียงจากแอปรุ่นเก่าไม่ได้เข้ารหัส จึงควรใช้เครือข่ายที่คุณไว้ใจ

#### 3. สิ่งที่ออกไปยังอินเทอร์เน็ต และเหตุผล

- **การตรวจหาและดาวน์โหลดอัปเดต (GitHub)** แอป Windows และ Android จะถาม GitHub Releases เป็นระยะว่ามีเวอร์ชันใหม่หรือไม่ และดาวน์โหลดเมื่อคุณเลือกอัปเดต (`github.com`, `api.github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`) คำขอเหล่านี้ไม่มีข้อมูลส่วนบุคคล แต่เช่นเดียวกับคำขอทางอินเทอร์เน็ตทั่วไป GitHub จะเห็นที่อยู่ IP ของคุณ ไฟล์อัปเดตที่ดาวน์โหลดจะถูกตรวจสอบก่อนติดตั้ง
- **หน้าเว็บไมค์ (GitHub Pages)** เว็บไมค์คือหน้าเว็บที่ `saycodedevelop.github.io/FREEMIC` เบราว์เซอร์ของคุณโหลดหน้าเว็บ หมายเลขเวอร์ชัน และประวัติการเปลี่ยนแปลงจาก GitHub Pages ซึ่งได้รับที่อยู่ IP และข้อมูลเบราว์เซอร์ของคุณเหมือนผู้ให้บริการเว็บทั่วไป หลังจากนั้นหน้าเว็บจะส่งเสียงไปยัง PC ของคุณในเครือข่ายภายในเท่านั้น
- **การจับคู่บน iPhone/Safari (ntfy.sh)** เมื่อเบราว์เซอร์เชื่อมต่อ PC โดยตรงไม่ได้ (iPhone/Safari บล็อกการเชื่อมต่อนี้) หน้าเว็บไมค์และ PC จะแลกเปลี่ยนข้อความจับคู่สั้น ๆ ผ่านรีเลย์สาธารณะ `ntfy.sh` ข้อความถูกเข้ารหัสต้นทางถึงปลายทางด้วยกุญแจที่มีอยู่ใน QR เท่านั้น รีเลย์จึงอ่านหรือแก้ไขไม่ได้ รีเลย์เห็นเพียงข้อมูลที่เข้ารหัสแล้ว ขนาดและเวลาของข้อมูล ชื่อหัวข้อที่ไม่เปิดเผยกุญแจ และที่อยู่ IP ของอุปกรณ์ การจับคู่ใช้เวลาไม่กี่วินาที และ ntfy.sh เก็บข้อความไว้เพียงช่วงเวลาสั้น ๆ เสียงไม่เคยผ่านรีเลย์ ระหว่างที่เครื่องหลักบน PC ทำงาน PC จะเชื่อมต่อรีเลย์ค้างไว้เพื่อตอบรับการจับคู่ลักษณะนี้
- **Mobile hotspot ของ Windows** ถ้าคุณเปิด Wi-Fi ในตัวบน PC และ Windows ใช้ Mobile hotspot มือถือที่เข้าร่วมจะใช้อินเทอร์เน็ตของ PC ได้ด้วย ข้อมูลนั้นเป็นของมือถือและ Windows เป็นผู้จัดการ KaraokeLink ไม่ได้อ่านข้อมูลนั้น คุณเป็นผู้ตัดสินใจเองว่าจะเปิด Wi-Fi ในตัวหรือไม่ Wi-Fi ในตัวของ Android และโหมด Wi-Fi Direct ของ PC ไม่มีอินเทอร์เน็ต
- **ลิงก์ที่คุณเปิด** ลิงก์ในแอป (หน้าโปรเจกต์ ดาวน์โหลด การสนับสนุน และนโยบายเหล่านี้) จะเปิดในเบราว์เซอร์ของคุณ เว็บไซต์เหล่านั้นมีนโยบายความเป็นส่วนตัวของตัวเอง

#### 4. สิ่งที่เก็บไว้ในอุปกรณ์ของคุณ

ข้อมูลเหล่านี้อยู่ในอุปกรณ์ที่สร้างข้อมูลนั้นและไม่เคยถูกส่งไปยังผู้พัฒนา การถอนการติดตั้งแอป การล้างข้อมูลแอป หรือการล้างข้อมูลเว็บไซต์ในเบราว์เซอร์จะลบข้อมูลเหล่านี้ ส่วนไฟล์บันทึกเป็นไฟล์ที่คุณเก็บหรือลบเองได้

- **การตั้งค่า:** ภาษา ค่ามิกเซอร์และเสียง อุปกรณ์เสียงที่เลือก และบน PC ได้แก่ ชื่อ รหัสผ่าน และย่านความถี่ของ Wi-Fi ในตัว
- **อุปกรณ์ที่จดจำไว้:** เครื่องหลักจดจำเครื่องส่งเสียงได้สูงสุด 64 เครื่อง ได้แก่ ชื่อที่เครื่องนั้นส่งมาหรือที่คุณตั้งให้ และค่าช่องสัญญาณของเครื่องนั้น โดยเก็บภายใต้ค่าแฮชสั้น ๆ ของรหัสอุปกรณ์แบบสุ่ม (ไม่เก็บตัวรหัสเอง)
- **ตัวตนของเครื่องส่งเสียง:** มือถือ Android เก็บรหัสอุปกรณ์แบบสุ่มของตัวเองและชื่อที่ใช้เมื่อเป็นเครื่องส่งเสียง
- **ไฟล์บันทึก:** เมื่อคุณกดบันทึก เครื่องหลักจะบันทึกเสียงที่มิกซ์แล้วเป็นไฟล์ `.m4a` ในโฟลเดอร์ `Music/KaraokeLink` (บน Android 9 และเก่ากว่า จะอยู่ในโฟลเดอร์ Music ของแอปเอง) ไฟล์บันทึกอยู่ในอุปกรณ์จนกว่าคุณจะลบ และจะออกจากอุปกรณ์ก็ต่อเมื่อคุณแชร์เองเท่านั้น
- **เว็บไมค์:** พื้นที่เก็บข้อมูลภายในของเบราว์เซอร์ (local storage) เก็บชื่อไมค์ รหัสอุปกรณ์แบบสุ่ม และภาษาที่เลือก สำหรับเว็บไซต์นี้เท่านั้น
- **อัปเดต:** ไฟล์อัปเดตที่ดาวน์โหลดจะเก็บไว้จนกว่าจะติดตั้งเท่านั้น

#### 5. สิทธิ์ที่ขอและเหตุผล

- **ไมโครโฟน:** เพื่อส่งเสียงของคุณเมื่อใช้มือถือหรือเบราว์เซอร์เป็นไมค์ และเพื่อรับเสียงเพลงที่แอปอื่นเล่นบน Android เสียงส่งไปยังเครื่องหลักของคุณเท่านั้น
- **กล้อง (Android):** ใช้เฉพาะระหว่างที่คุณสแกน QR เพื่อเชื่อมต่อ ภาพถูกถอดรหัสบนมือถือและไม่เคยถูกบันทึกหรือส่งไปที่ใด
- **อุปกรณ์ Wi-Fi ใกล้เคียง (Android 13 ขึ้นไป) หรือตำแหน่ง (Android 12 และเก่ากว่า):** Android กำหนดให้ต้องมีสิทธิ์นี้เพื่อเปิดฮอตสปอต Wi-Fi ของแอปเอง KaraokeLink ไม่อ่านและไม่เก็บตำแหน่งของคุณ
- **การแจ้งเตือน:** เพื่อแสดงการแจ้งเตือนที่ Android กำหนดระหว่างที่ไมค์ การส่งเพลง หรือเครื่องหลักทำงานอยู่เบื้องหลัง
- **การยินยอมให้บันทึกหน้าจอ (เพลง/เครื่องดนตรี):** Android แสดงคำขอนี้เพื่อให้แอปรับเสียงที่แอปอื่นเล่นได้ KaraokeLink ใช้เฉพาะเสียง ไม่เคยบันทึกหรือส่งภาพบนหน้าจอของคุณ
- **บลูทูธ (อุปกรณ์ใกล้เคียง):** เฉพาะเมื่อคุณเลือกลำโพงหรือหูฟังบลูทูธเป็นเอาต์พุต เพื่อแสดงรายชื่ออุปกรณ์
- **ติดตั้งแอป:** ให้ตัวอัปเดตในแอปส่งไฟล์อัปเดตที่ดาวน์โหลดจาก GitHub และตรวจสอบแล้วให้ตัวติดตั้งของ Android คุณเป็นผู้ยืนยันการติดตั้งทุกครั้ง
- **การเข้าถึงเครือข่าย (ไม่มีหน้าต่างขอสิทธิ์):** เพื่อค้นหาอุปกรณ์ของคุณและส่งเสียงผ่านเครือข่ายภายใน และสำหรับการใช้อินเทอร์เน็ตตามที่ระบุไว้ข้างต้น

#### 6. เด็ก

KaraokeLink เป็นแอปสำหรับผู้ใช้ทั่วไป และไม่เก็บข้อมูลส่วนบุคคลของผู้ใด รวมถึงเด็ก ไฟล์บันทึกที่สร้างด้วยแอปอยู่ในอุปกรณ์ของคุณ ผู้ปกครองเป็นผู้ตัดสินใจว่าจะบันทึกหรือแชร์เสียงของเด็กหรือไม่

#### 7. ติดต่อ

หากมีคำถามเกี่ยวกับนโยบายนี้ เปิด issue บน [GitHub](https://github.com/saycodedevelop/FREEMIC/issues) issue เป็นข้อมูลสาธารณะ กรุณาอย่าโพสต์ข้อมูลส่วนบุคคลไว้ที่นั่น

#### 8. การเปลี่ยนแปลงนโยบายนี้

เมื่อแอปเปลี่ยนแปลงในทางที่มีผลต่อนโยบายนี้ นโยบายจะได้รับการปรับปรุงที่นี่พร้อมวันที่มีผลใหม่ ประวัติการเปลี่ยนแปลงทุกครั้งเปิดเผยต่อสาธารณะในที่เก็บโค้ดของโปรเจกต์ และแอปจะลิงก์ไปยังฉบับปัจจุบันเสมอ ดูเพิ่มเติมที่ [ข้อกำหนดการใช้งาน](TERMS.md#th)

---

<a id="zh-CN"></a>

## 简体中文

### KaraokeLink 隐私政策

生效日期：2026-12-04

KaraokeLink 是由 saycode development 开发的免费开源卡拉 OK 系统，适用于 Android、Windows 和网页浏览器。本政策说明这些应用会处理哪些信息，以及这些信息会去往何处。简而言之：没有账户、没有分析统计、没有广告、没有跟踪，也不会向开发者发送任何内容。

#### 1. KaraokeLink 不会做的事

- 您无需账户，也从不需要登录。
- 这些应用不包含任何分析统计、广告、跟踪或崩溃报告服务。
- 开发者不会从应用接收任何数据：不接收音频、录音、名称、设备 ID 或使用信息。KaraokeLink 没有自己的服务器或数据库。

#### 2. 音频和控制信息只在您的本地网络中传输

- 麦克风音频、音乐、混音设置和控制消息通过您的 Wi-Fi 或本地网络，直接在您自己的设备（主设备、用作麦克风或音乐发送设备的手机，以及网页麦克风页面）之间传输，不会被发送到互联网。
- 为了让主设备能够显示并记住发送设备，发送设备会告知主设备一个显示名称（默认为手机的设备名称，您可以更改）以及由应用生成的随机设备 ID。这些信息同样只保留在您的本地网络中。
- 来自使用 0.9.1 或更新版本应用的 Android 手机的声音在网络中加密传输，每次连接使用新密钥；网页麦克风的声音由 WebRTC 加密。控制消息以及来自旧版应用的声音不加密，因此请使用您信任的网络。

#### 3. 哪些内容会发送到互联网，以及原因

- **检查和下载更新（GitHub）。** Windows 和 Android 应用会不时向 GitHub Releases 查询是否有新版本，并在您选择更新时下载新版本（`github.com`、`api.github.com`、`objects.githubusercontent.com`、`release-assets.githubusercontent.com`）。这些请求不包含个人信息，但与所有互联网请求一样，它们会向 GitHub 显示您的 IP 地址。下载的更新在安装前会经过校验。
- **网页麦克风页面（GitHub Pages）。** 网页麦克风是位于 `saycodedevelop.github.io/FREEMIC` 的一个网页。您的浏览器会从 GitHub Pages 加载该页面、其版本号及更新列表；与任何网站托管服务一样，GitHub Pages 会收到您的 IP 地址和浏览器信息。此后，该页面只会将音频发送到本地网络中的您的 PC。
- **在 iPhone/Safari 上配对（ntfy.sh）。** 当浏览器无法直接连接 PC 时（iPhone/Safari 会阻止这种连接），网页麦克风页面和 PC 会通过公共中继 `ntfy.sh` 交换一条简短的配对消息。该消息采用端到端加密，密钥只存在于二维码中，因此中继无法读取或篡改消息。中继只能看到加密后的数据、数据的大小和时间、不会泄露密钥的主题名称，以及各设备的 IP 地址。配对只需几秒钟，而且 ntfy.sh 只会短时间保留消息。音频从不经过中继。PC 主设备运行期间会保持与中继的连接，以便响应此类配对。
- **Windows 移动热点。** 如果您在 PC 上开启内置 Wi-Fi，且 Windows 使用其“移动热点”，那么连接到该热点的手机也可以使用 PC 的互联网连接。这些流量属于手机，由 Windows 处理；KaraokeLink 不会读取这些流量。是否开启内置 Wi-Fi 只由您决定。Android 的内置 Wi-Fi 和 PC 的 Wi-Fi Direct 模式均无法访问互联网。
- **您打开的链接。** 应用中的链接（项目页面、下载、支持、这些政策）会在您的浏览器中打开。这些网站有各自的隐私政策。

#### 4. 您的设备上存储了哪些信息

这些信息保留在其产生的设备上，从不会发送给开发者。卸载应用、清除应用数据或在浏览器中清除网站数据即可将其删除；录音是由您自行保留或删除的文件。

- **设置：** 语言、混音和声音设置、所选的音频设备，以及（在 PC 上）内置 Wi-Fi 的名称、密码和频段。
- **记住的设备：** 主设备最多可记住 64 台发送设备：每台设备发送的名称或您为其指定的名称，以及其通道设置；这些信息以该设备随机 ID 的简短哈希值归档（ID 本身不会保存）。
- **发送设备身份：** Android 手机会保存自己的随机设备 ID，以及作为发送设备时使用的名称。
- **录音：** 当您按下“录音”时，主设备会将混音以 `.m4a` 文件保存到 `Music/KaraokeLink` 文件夹中（在 Android 9 及更早版本上，保存到应用自己的 Music 文件夹中）。录音会一直保留在设备上，直到您将其删除；只有在您分享时才会离开设备。
- **网页麦克风：** 浏览器的本地存储会保存麦克风名称、其随机设备 ID 和所选语言，且仅用于此网站。
- **更新：** 下载的更新文件只保留到安装完成为止。

#### 5. 权限及其用途

- **麦克风：** 在将手机或浏览器用作麦克风时发送您的声音，以及在 Android 上采集其他应用播放的音乐。音频只会发送到您的主设备。
- **相机（Android）：** 仅在您扫描二维码进行连接时使用。图像在手机上解码，从不保存或发送到任何地方。
- **附近的 Wi-Fi 设备（Android 13 及更高版本）或位置信息（Android 12 及更早版本）：** Android 要求获得此权限才能启动应用自己的 Wi-Fi 热点。KaraokeLink 不会读取或存储您的位置。
- **通知：** 在麦克风、音乐发送或主设备于后台运行时，显示 Android 所要求的通知。
- **屏幕捕获授权（音乐/乐器）：** Android 会显示此请求，以便应用能够采集其他应用播放的声音。KaraokeLink 只使用声音，从不录制或发送您屏幕上的画面。
- **Bluetooth（附近的设备）：** 仅在您选择 Bluetooth 音箱或耳机作为输出时使用，用于列出这些设备。
- **安装应用：** 允许应用内更新程序将从 GitHub 下载并经过校验的更新交给 Android 的安装程序。每次安装都需要您确认。
- **网络访问（无需授权提示）：** 用于查找您的设备、通过本地网络发送音频，以及上文列出的互联网用途。

#### 6. 儿童

KaraokeLink 是面向一般大众的应用。它不会收集任何人（包括儿童）的个人信息。使用本应用制作的录音会保留在您的设备上；是否录制或分享儿童的录音，由父母和监护人决定。

#### 7. 联系方式

如对本政策有任何疑问，请在 [GitHub](https://github.com/saycodedevelop/FREEMIC/issues) 上提交 Issue。Issue 是公开的，因此请勿在其中发布个人信息。

#### 8. 本政策的变更

当应用发生影响本政策的变更时，本政策将在此处更新，并注明新的生效日期。每次变更的历史记录都在项目代码仓库中公开，且应用始终链接到最新版本。另请参阅[使用条款](TERMS.md#zh-CN)。

---

<a id="vi"></a>

## Tiếng Việt

### Chính sách quyền riêng tư của KaraokeLink

Ngày hiệu lực: 2026-12-04

KaraokeLink là hệ thống karaoke miễn phí, mã nguồn mở dành cho Android, Windows và trình duyệt web, do saycode development phát triển. Chính sách này giải thích các ứng dụng xử lý những thông tin nào và thông tin đó được gửi đến đâu. Tóm lại: không có tài khoản, không có phân tích, không có quảng cáo, không theo dõi, và không có gì được gửi đến nhà phát triển.

#### 1. Những điều KaraokeLink không làm

- Bạn không cần tài khoản và không bao giờ phải đăng nhập.
- Các ứng dụng không chứa bất kỳ dịch vụ phân tích, quảng cáo, theo dõi hay báo cáo sự cố nào.
- Nhà phát triển không nhận bất kỳ dữ liệu nào từ các ứng dụng: không có âm thanh, bản ghi âm, tên, ID thiết bị hay thông tin sử dụng. KaraokeLink không có máy chủ hay cơ sở dữ liệu riêng.

#### 2. Âm thanh và lệnh điều khiển chỉ ở trong mạng cục bộ của bạn

- Âm thanh micrô, nhạc, cài đặt bộ trộn và các tin nhắn điều khiển được truyền trực tiếp giữa các thiết bị của chính bạn (Máy chính, các điện thoại dùng làm micrô hoặc Máy gửi âm thanh, và trang Micrô web) qua Wi-Fi hoặc mạng cục bộ của bạn. Chúng không được gửi lên Internet.
- Để Máy chính có thể hiển thị và ghi nhớ một Máy gửi âm thanh, Máy gửi âm thanh cho Máy chính biết một tên hiển thị (mặc định là tên thiết bị của điện thoại; bạn có thể thay đổi) và một ID thiết bị ngẫu nhiên do ứng dụng tạo ra. Thông tin này cũng chỉ ở trong mạng cục bộ của bạn.
- Âm thanh từ điện thoại Android dùng ứng dụng 0.9.1 trở lên được mã hóa trên mạng, với khóa mới cho mỗi lần kết nối; âm thanh micrô web được WebRTC mã hóa. Tin nhắn điều khiển và âm thanh từ ứng dụng cũ không được mã hóa, vì vậy hãy dùng mạng mà bạn tin cậy.

#### 3. Những gì được gửi lên Internet và lý do

- **Kiểm tra và tải bản cập nhật (GitHub).** Thỉnh thoảng, ứng dụng Windows và Android hỏi GitHub Releases xem có phiên bản mới hơn không, và tải phiên bản đó về khi bạn chọn cập nhật (`github.com`, `api.github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`). Các yêu cầu này không chứa thông tin cá nhân, nhưng giống như mọi yêu cầu trên Internet, chúng cho GitHub thấy địa chỉ IP của bạn. Bản cập nhật đã tải về được kiểm tra trước khi cài đặt.
- **Trang Micrô web (GitHub Pages).** Micrô web là một trang tại `saycodedevelop.github.io/FREEMIC`. Trình duyệt của bạn tải trang này, số phiên bản và danh sách thay đổi của trang từ GitHub Pages; giống như mọi dịch vụ lưu trữ web, GitHub Pages nhận địa chỉ IP và thông tin trình duyệt của bạn. Sau đó, trang này chỉ gửi âm thanh đến PC của bạn trong mạng cục bộ.
- **Ghép nối trên iPhone/Safari (ntfy.sh).** Khi trình duyệt không thể kết nối trực tiếp với PC (iPhone/Safari chặn việc này), trang Micrô web và PC trao đổi một tin nhắn ghép nối ngắn qua máy chủ chuyển tiếp công khai `ntfy.sh`. Tin nhắn được mã hóa đầu cuối bằng một khóa chỉ có trong mã QR, nên máy chủ chuyển tiếp không thể đọc hay thay đổi tin nhắn. Máy chủ chuyển tiếp chỉ thấy dữ liệu đã mã hóa, kích thước và thời điểm của dữ liệu, các tên chủ đề không làm lộ khóa, và địa chỉ IP của các thiết bị. Việc ghép nối chỉ mất vài giây và ntfy.sh chỉ giữ tin nhắn trong thời gian ngắn. Âm thanh không bao giờ đi qua máy chủ chuyển tiếp. Trong khi Máy chính trên PC đang chạy, nó luôn kết nối với máy chủ chuyển tiếp để có thể phản hồi các yêu cầu ghép nối như vậy.
- **Điểm phát sóng di động (Mobile hotspot) của Windows.** Nếu bạn bật Wi-Fi tích hợp trên PC và Windows sử dụng Điểm phát sóng di động của nó, các điện thoại kết nối vào đó cũng có thể dùng kết nối Internet của PC. Lưu lượng đó thuộc về các điện thoại và do Windows xử lý; KaraokeLink không đọc lưu lượng này. Chỉ bạn quyết định có bật Wi-Fi tích hợp hay không. Wi-Fi tích hợp trên Android và chế độ Wi-Fi Direct của PC không có truy cập Internet.
- **Các liên kết bạn mở.** Các liên kết trong ứng dụng (trang dự án, tải xuống, hỗ trợ, các chính sách này) sẽ mở trong trình duyệt của bạn. Những trang web đó có chính sách quyền riêng tư riêng.

#### 4. Những gì được lưu trên thiết bị của bạn

Thông tin này ở lại trên thiết bị nơi nó được tạo ra và không bao giờ được gửi đến nhà phát triển. Gỡ cài đặt ứng dụng, xóa dữ liệu của ứng dụng hoặc xóa dữ liệu trang web trong trình duyệt sẽ xóa thông tin này; bản ghi âm là các tệp do chính bạn giữ lại hoặc xóa.

- **Cài đặt:** ngôn ngữ, cài đặt bộ trộn và âm thanh, các thiết bị âm thanh đã chọn và, trên PC, tên, mật khẩu và băng tần của Wi-Fi tích hợp.
- **Thiết bị đã ghi nhớ:** Máy chính ghi nhớ tối đa 64 Máy gửi âm thanh: tên mà mỗi máy đã gửi hoặc tên bạn đặt cho máy đó, cùng cài đặt kênh của máy, được lưu theo một mã băm ngắn của ID ngẫu nhiên của thiết bị (bản thân ID không được lưu).
- **Danh tính Máy gửi âm thanh:** điện thoại Android lưu ID thiết bị ngẫu nhiên của chính nó và tên nó dùng khi làm Máy gửi âm thanh.
- **Bản ghi âm:** khi bạn nhấn Ghi âm, Máy chính lưu bản phối dưới dạng tệp `.m4a` trong thư mục `Music/KaraokeLink` (trên Android 9 trở về trước, trong thư mục Music riêng của ứng dụng). Bản ghi âm ở lại trên thiết bị cho đến khi bạn xóa chúng và chỉ rời khỏi thiết bị khi bạn chia sẻ.
- **Micrô web:** bộ nhớ cục bộ của trình duyệt lưu tên micrô, ID thiết bị ngẫu nhiên của micrô và ngôn ngữ đã chọn, chỉ dành cho trang web này.
- **Bản cập nhật:** các tệp cập nhật đã tải về chỉ được giữ cho đến khi được cài đặt.

#### 5. Các quyền và lý do cần đến

- **Micrô:** để gửi giọng của bạn khi điện thoại hoặc trình duyệt được dùng làm micrô, và để thu nhạc do các ứng dụng khác phát trên Android. Âm thanh chỉ được gửi đến Máy chính của bạn.
- **Camera (Android):** chỉ trong lúc bạn quét mã QR để kết nối. Hình ảnh được giải mã trên điện thoại và không bao giờ được lưu hay gửi đi bất cứ đâu.
- **Thiết bị Wi-Fi lân cận (Android 13 trở lên) hoặc vị trí (Android 12 trở về trước):** Android yêu cầu quyền này để khởi động điểm phát Wi-Fi riêng của ứng dụng. KaraokeLink không đọc hay lưu vị trí của bạn.
- **Thông báo:** để hiển thị thông báo mà Android yêu cầu khi micrô, việc gửi nhạc hoặc Máy chính đang chạy ở chế độ nền.
- **Đồng ý ghi màn hình (Nhạc/nhạc cụ):** Android hiển thị yêu cầu này để ứng dụng có thể thu âm thanh do các ứng dụng khác phát. KaraokeLink chỉ sử dụng âm thanh; ứng dụng không bao giờ ghi lại hay gửi hình ảnh trên màn hình của bạn.
- **Bluetooth (thiết bị lân cận):** chỉ khi bạn chọn loa hoặc tai nghe Bluetooth làm đầu ra, để liệt kê các thiết bị đó.
- **Cài đặt ứng dụng:** cho phép trình cập nhật trong ứng dụng chuyển bản cập nhật đã được kiểm tra, tải về từ GitHub, đến trình cài đặt của Android. Bạn xác nhận mọi lần cài đặt.
- **Truy cập mạng (không có hộp thoại xin quyền):** để tìm các thiết bị của bạn và gửi âm thanh qua mạng cục bộ, và cho các mục đích sử dụng Internet đã liệt kê ở trên.

#### 6. Trẻ em

KaraokeLink là ứng dụng dành cho mọi đối tượng. Ứng dụng không thu thập thông tin cá nhân của bất kỳ ai, kể cả trẻ em. Các bản ghi âm tạo bằng ứng dụng ở lại trên thiết bị của bạn; cha mẹ và người giám hộ quyết định việc có ghi âm hoặc chia sẻ bản ghi âm của trẻ em hay không.

#### 7. Liên hệ

Nếu có câu hỏi về chính sách này, vui lòng mở một issue trên [GitHub](https://github.com/saycodedevelop/FREEMIC/issues). Các issue được công khai, vì vậy vui lòng không đăng thông tin cá nhân ở đó.

#### 8. Thay đổi đối với chính sách này

Khi các ứng dụng thay đổi theo cách ảnh hưởng đến chính sách này, chính sách sẽ được cập nhật tại đây với ngày hiệu lực mới. Lịch sử của mọi thay đổi được công khai trong kho mã nguồn của dự án, và các ứng dụng luôn liên kết đến phiên bản hiện hành. Xem thêm [Điều khoản sử dụng](TERMS.md#vi).

---

<a id="id"></a>

## Bahasa Indonesia

### Kebijakan Privasi KaraokeLink

Tanggal berlaku: 2026-12-04

KaraokeLink adalah sistem karaoke gratis dan sumber terbuka untuk Android, Windows, dan peramban web, yang dibuat oleh saycode development. Kebijakan ini menjelaskan informasi apa yang ditangani oleh aplikasi dan ke mana informasi tersebut dikirim. Singkatnya: tidak ada akun, tidak ada analitik, tidak ada iklan, dan tidak ada pelacakan, serta tidak ada apa pun yang dikirim ke pengembang.

#### 1. Apa yang tidak dilakukan KaraokeLink

- Anda tidak memerlukan akun, dan Anda tidak pernah masuk (login).
- Aplikasi ini tidak berisi layanan analitik, iklan, pelacakan, atau pelaporan kerusakan (crash).
- Pengembang tidak menerima data apa pun dari aplikasi: tidak ada audio, rekaman, nama, ID perangkat, atau informasi penggunaan. KaraokeLink tidak memiliki server atau basis data sendiri.

#### 2. Audio dan kontrol tetap berada di jaringan lokal Anda

- Audio mikrofon, musik, pengaturan mixer, dan pesan kontrol dikirim langsung antarperangkat Anda sendiri (Perangkat utama, ponsel yang digunakan sebagai mikrofon atau pengirim musik, dan halaman Mikrofon web) melalui Wi-Fi atau jaringan lokal Anda. Semua itu tidak dikirim ke internet.
- Agar Perangkat utama dapat menampilkan dan mengingat Pengirim suara, Pengirim suara memberi tahu Perangkat utama sebuah nama tampilan (secara bawaan nama perangkat ponsel; Anda dapat mengubahnya) dan ID perangkat acak yang dibuat oleh aplikasi. Informasi ini juga tetap berada di jaringan lokal Anda.
- Suara dari ponsel Android dengan aplikasi 0.9.1 atau yang lebih baru dienkripsi di jaringan, dengan kunci baru untuk setiap koneksi; suara mikrofon web dienkripsi oleh WebRTC. Pesan kontrol dan suara dari aplikasi versi lama tidak dienkripsi, jadi gunakan jaringan yang Anda percayai.

#### 3. Apa yang dikirim ke internet, dan alasannya

- **Pemeriksaan dan unduhan pembaruan (GitHub).** Aplikasi Windows dan Android dari waktu ke waktu menanyakan ke GitHub Releases apakah ada versi yang lebih baru, dan mengunduhnya saat Anda memilih untuk memperbarui (`github.com`, `api.github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`). Permintaan ini tidak berisi informasi pribadi, tetapi seperti setiap permintaan internet, permintaan ini memperlihatkan alamat IP Anda kepada GitHub. Pembaruan yang diunduh diperiksa sebelum dipasang.
- **Halaman Mikrofon web (GitHub Pages).** Mikrofon web adalah halaman di `saycodedevelop.github.io/FREEMIC`. Peramban Anda memuat halaman tersebut, nomor versinya, dan daftar perubahannya dari GitHub Pages, yang menerima alamat IP dan informasi peramban Anda seperti layaknya host web mana pun. Setelah itu, halaman tersebut hanya mengirim audio ke PC Anda di jaringan lokal.
- **Pairing di iPhone/Safari (ntfy.sh).** Saat peramban tidak dapat menjangkau PC secara langsung (iPhone/Safari memblokir hal ini), halaman Mikrofon web dan PC bertukar pesan pairing singkat melalui relay publik `ntfy.sh`. Pesan tersebut dienkripsi end-to-end dengan kunci yang hanya ada di kode QR, sehingga relay tidak dapat membaca atau mengubahnya. Relay hanya melihat data terenkripsi, ukuran dan waktunya, nama topik yang tidak mengungkapkan kunci, serta alamat IP perangkat. Pairing hanya memerlukan beberapa detik dan ntfy.sh menyimpan pesan hanya untuk waktu singkat. Audio tidak pernah melewati relay. Selama Perangkat utama di PC berjalan, perangkat tersebut tetap terhubung ke relay agar dapat menjawab permintaan pairing seperti itu.
- **Hotspot seluler Windows.** Jika Anda menyalakan Wi-Fi bawaan di PC dan Windows menggunakan Hotspot selulernya, ponsel yang bergabung juga dapat menggunakan koneksi internet PC. Lalu lintas tersebut milik ponsel dan ditangani oleh Windows; KaraokeLink tidak membacanya. Hanya Anda yang memutuskan apakah akan menyalakan Wi-Fi bawaan. Wi-Fi bawaan Android dan mode Wi-Fi Direct di PC tidak memiliki akses internet.
- **Tautan yang Anda buka.** Tautan di aplikasi (halaman proyek, unduhan, dukungan, kebijakan-kebijakan ini) terbuka di peramban Anda. Situs web tersebut memiliki kebijakan privasinya sendiri.

#### 4. Apa yang disimpan di perangkat Anda

Informasi ini tetap berada di perangkat tempat informasi tersebut dibuat dan tidak pernah dikirim ke pengembang. Mencopot pemasangan aplikasi, menghapus datanya, atau menghapus data situs web di peramban Anda akan menghapusnya; rekaman adalah file yang Anda simpan atau hapus sendiri.

- **Pengaturan:** bahasa, pengaturan mixer dan suara, perangkat audio yang dipilih, serta, di PC, nama, kata sandi, dan band Wi-Fi bawaan.
- **Perangkat yang diingat:** Perangkat utama mengingat hingga 64 perangkat Pengirim suara: nama yang dikirim oleh masing-masing perangkat atau yang Anda berikan, serta pengaturan salurannya, yang disimpan dengan hash pendek dari ID acak perangkat (ID itu sendiri tidak disimpan).
- **Identitas Pengirim suara:** ponsel Android menyimpan ID perangkat acaknya sendiri dan nama yang digunakannya sebagai Pengirim suara.
- **Rekaman:** saat Anda menekan Rekam, Perangkat utama menyimpan hasil campuran sebagai file `.m4a` di folder `Music/KaraokeLink` (di Android 9 dan yang lebih lama, di folder Music milik aplikasi sendiri). Rekaman tetap berada di perangkat hingga Anda menghapusnya, dan hanya keluar dari perangkat jika Anda membagikannya.
- **Mikrofon web:** penyimpanan lokal peramban menyimpan nama mikrofon, ID perangkat acaknya, dan bahasa yang dipilih, hanya untuk situs web ini.
- **Pembaruan:** file pembaruan yang diunduh hanya disimpan sampai dipasang.

#### 5. Izin dan alasan izin tersebut diperlukan

- **Mikrofon:** untuk mengirim suara Anda saat ponsel atau peramban digunakan sebagai mikrofon, dan untuk menangkap musik yang diputar oleh aplikasi lain di Android. Audio hanya dikirim ke Perangkat utama Anda.
- **Kamera (Android):** hanya saat Anda memindai kode QR untuk terhubung. Gambar didekode di ponsel dan tidak pernah disimpan atau dikirim ke mana pun.
- **Perangkat Wi-Fi di sekitar (Android 13 dan yang lebih baru) atau lokasi (Android 12 dan yang lebih lama):** Android mewajibkan izin ini untuk memulai hotspot Wi-Fi milik aplikasi sendiri. KaraokeLink tidak membaca atau menyimpan lokasi Anda.
- **Notifikasi:** untuk menampilkan notifikasi yang diwajibkan Android saat mikrofon, pengiriman musik, atau Perangkat utama berjalan di latar belakang.
- **Persetujuan perekaman layar (Musik/instrumen):** Android menampilkan permintaan ini agar aplikasi dapat menangkap suara yang diputar oleh aplikasi lain. KaraokeLink hanya menggunakan suaranya; aplikasi ini tidak pernah merekam atau mengirim gambar di layar Anda.
- **Bluetooth (perangkat di sekitar):** hanya saat Anda memilih speaker atau headphone Bluetooth sebagai output, untuk menampilkan daftarnya.
- **Instal aplikasi:** memungkinkan pembaru di dalam aplikasi menyerahkan pembaruan terverifikasi yang diunduh dari GitHub ke penginstal Android. Anda mengonfirmasi setiap pemasangan.
- **Akses jaringan (tanpa permintaan izin):** untuk menemukan perangkat Anda dan mengirim audio melalui jaringan lokal Anda, serta untuk penggunaan internet yang disebutkan di atas.

#### 6. Anak-anak

KaraokeLink adalah aplikasi untuk khalayak umum. Aplikasi ini tidak mengumpulkan informasi pribadi dari siapa pun, termasuk anak-anak. Rekaman yang dibuat dengan aplikasi ini tetap berada di perangkat Anda; orang tua dan wali yang memutuskan apakah rekaman anak-anak dibuat atau dibagikan.

#### 7. Kontak

Untuk pertanyaan tentang kebijakan ini, buka issue di [GitHub](https://github.com/saycodedevelop/FREEMIC/issues). Issue bersifat publik, jadi mohon jangan memposting informasi pribadi di sana.

#### 8. Perubahan pada kebijakan ini

Jika aplikasi berubah dengan cara yang memengaruhi kebijakan ini, kebijakan ini akan diperbarui di sini dengan tanggal berlaku yang baru. Riwayat setiap perubahan tersedia secara publik di repositori proyek, dan aplikasi selalu menautkan ke versi terkini. Lihat juga [Ketentuan Penggunaan](TERMS.md#id).

---

<a id="ru"></a>

## Русский

### Политика конфиденциальности KaraokeLink

Дата вступления в силу: 2026-12-04

KaraokeLink — бесплатная караоке-система с открытым исходным кодом для Android, Windows и веб-браузеров, созданная saycode development. В этой политике объясняется, какую информацию обрабатывают приложения и куда она передаётся. Коротко: нет учётных записей, аналитики, рекламы и отслеживания, и разработчикам ничего не отправляется.

#### 1. Чего KaraokeLink не делает

- Вам не нужна учётная запись, и вы никогда не входите в систему.
- Приложения не содержат сервисов аналитики, рекламы, отслеживания или отчётов о сбоях.
- Разработчики не получают от приложений никаких данных: ни звука, ни записей, ни имён, ни идентификаторов устройств, ни сведений об использовании. У KaraokeLink нет собственного сервера или базы данных.

#### 2. Звук и управление остаются в вашей локальной сети

- Звук микрофонов, музыка, настройки микшера и управляющие сообщения передаются напрямую между вашими собственными устройствами (Основным устройством, телефонами, которые используются как микрофоны или передатчики музыки, и страницей Веб-микрофона) через вашу сеть Wi-Fi или локальную сеть. Они не отправляются в интернет.
- Чтобы Основное устройство могло показывать и запоминать Передатчик, Передатчик сообщает ему отображаемое имя (по умолчанию — имя устройства телефона; его можно изменить) и случайный идентификатор устройства, созданный приложением. Эта информация также остаётся в вашей локальной сети.
- Звук с телефонов Android с приложением 0.9.1 или новее передаётся по сети в зашифрованном виде, с новым ключом для каждого подключения; звук веб-микрофона шифрует WebRTC. Управляющие сообщения и звук со старых приложений не шифруются, поэтому пользуйтесь сетью, которой вы доверяете.

#### 3. Что передаётся в интернет и зачем

- **Проверка и загрузка обновлений (GitHub).** Приложения для Windows и Android время от времени запрашивают у GitHub Releases, есть ли более новая версия, и загружают её, когда вы решаете обновиться (`github.com`, `api.github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`). Эти запросы не содержат личной информации, но, как и любой запрос в интернет, они показывают GitHub ваш IP-адрес. Загруженные обновления проверяются перед установкой.
- **Страница Веб-микрофона (GitHub Pages).** Веб-микрофон — это страница по адресу `saycodedevelop.github.io/FREEMIC`. Ваш браузер загружает эту страницу, номер её версии и список изменений с GitHub Pages, который, как и любой веб-хостинг, получает ваш IP-адрес и сведения о браузере. После этого страница отправляет звук только на ваш ПК в локальной сети.
- **Сопряжение на iPhone/Safari (ntfy.sh).** Когда браузер не может подключиться к ПК напрямую (iPhone/Safari это блокируют), страница Веб-микрофона и ПК обмениваются коротким сообщением для сопряжения через публичный ретранслятор `ntfy.sh`. Сообщение защищено сквозным шифрованием с ключом, который есть только в QR-коде, поэтому ретранслятор не может его прочитать или изменить. Ретранслятор видит только зашифрованные данные, их размер и время передачи, названия тем, которые не раскрывают ключ, и IP-адреса устройств. Сопряжение занимает несколько секунд, а ntfy.sh хранит сообщения лишь короткое время. Звук никогда не проходит через ретранслятор. Пока Основное устройство на ПК работает, оно остаётся подключённым к ретранслятору, чтобы отвечать на такие запросы сопряжения.
- **Мобильный хот-спот Windows.** Если вы включите встроенный Wi-Fi на ПК и Windows использует для этого свой «Мобильный хот-спот», телефоны, которые к нему подключатся, также смогут пользоваться интернет-подключением ПК. Этот трафик принадлежит телефонам и обрабатывается Windows; KaraokeLink его не читает. Только вы решаете, включать ли встроенный Wi-Fi. Встроенный Wi-Fi на Android и режим Wi-Fi Direct на ПК не имеют доступа к интернету.
- **Ссылки, которые вы открываете.** Ссылки в приложениях (страница проекта, загрузки, поддержка, эти политики) открываются в вашем браузере. У этих сайтов есть собственные политики конфиденциальности.

#### 4. Что хранится на ваших устройствах

Эта информация остаётся на устройстве, где она создана, и никогда не отправляется разработчикам. Удаление приложения, очистка его данных или очистка данных сайта в браузере удаляет её; записи — это файлы, которые вы храните или удаляете сами.

- **Настройки:** язык, настройки микшера и звука, выбранные аудиоустройства, а на ПК — имя, пароль и диапазон встроенного Wi-Fi.
- **Запомненные устройства:** Основное устройство запоминает до 64 Передатчиков: имя, которое каждый из них отправил или которое вы ему дали, и настройки его канала; они хранятся под коротким хешем случайного идентификатора устройства (сам идентификатор не сохраняется).
- **Идентификация Передатчика:** телефон Android хранит собственный случайный идентификатор устройства и имя, которое он использует как Передатчик.
- **Записи:** когда вы нажимаете «Запись», Основное устройство сохраняет микс в виде файла `.m4a` в папке `Music/KaraokeLink` (на Android 9 и более ранних версиях — в собственной папке Music приложения). Записи остаются на устройстве, пока вы их не удалите, и покидают его, только если вы ими поделитесь.
- **Веб-микрофон:** локальное хранилище браузера хранит имя микрофона, его случайный идентификатор устройства и выбранный язык — только для этого сайта.
- **Обновления:** загруженные файлы обновлений хранятся только до их установки.

#### 5. Разрешения и зачем они нужны

- **Микрофон:** чтобы передавать ваш голос, когда телефон или браузер используется как микрофон, и чтобы захватывать музыку, воспроизводимую другими приложениями на Android. Звук передаётся только на ваше Основное устройство.
- **Камера (Android):** только пока вы сканируете QR-код для подключения. Изображения распознаются на телефоне и никогда не сохраняются и никуда не отправляются.
- **Устройства Wi-Fi поблизости (Android 13 и новее) или геоданные (Android 12 и старше):** Android требует это разрешение, чтобы запустить собственную точку доступа Wi-Fi приложения. KaraokeLink не считывает и не хранит ваше местоположение.
- **Уведомления:** чтобы показывать уведомление, которое Android требует, пока микрофон, отправка музыки или Основное устройство работают в фоновом режиме.
- **Согласие на запись экрана (Музыка и инструменты):** Android показывает этот запрос, чтобы приложение могло захватывать звук, воспроизводимый другими приложениями. KaraokeLink использует только звук; оно никогда не записывает и не передаёт изображение с вашего экрана.
- **Bluetooth (устройства поблизости):** только когда вы выбираете Bluetooth-колонку или наушники в качестве вывода звука — чтобы показать их список.
- **Установка приложений:** позволяет встроенному средству обновления передать проверенное обновление, загруженное с GitHub, установщику Android. Вы подтверждаете каждую установку.
- **Доступ к сети (без запроса):** чтобы находить ваши устройства и передавать звук по локальной сети, а также для перечисленных выше случаев использования интернета.

#### 6. Дети

KaraokeLink — приложение для широкой аудитории. Оно не собирает личную информацию ни у кого, включая детей. Записи, сделанные в приложении, остаются на вашем устройстве; родители и опекуны решают, делать ли записи детей и делиться ли ими.

#### 7. Контакты

По вопросам об этой политике создайте обращение (issue) на [GitHub](https://github.com/saycodedevelop/FREEMIC/issues). Обращения публичны, поэтому, пожалуйста, не размещайте в них личную информацию.

#### 8. Изменения в этой политике

Если приложения изменятся так, что это затронет эту политику, она будет обновлена здесь с новой датой вступления в силу. История всех изменений общедоступна в репозитории проекта, а приложения всегда ссылаются на актуальную версию. См. также [Условия использования](TERMS.md#ru).

---

<a id="ja"></a>

## 日本語

### KaraokeLink プライバシーポリシー

施行日：2026-12-04

KaraokeLink は、saycode development が開発した、Android、Windows、Web ブラウザー向けの無料のオープンソース カラオケシステムです。本ポリシーでは、アプリがどのような情報を扱い、その情報がどこへ送られるかを説明します。要約すると、アカウント、分析、広告、トラッキングは一切なく、開発者には何も送信されません。

#### 1. KaraokeLink が行わないこと

- アカウントは不要で、サインインすることもありません。
- アプリには、分析、広告、トラッキング、クラッシュレポートのサービスは一切含まれていません。
- 開発者がアプリからデータを受け取ることはありません。音声、録音、名前、デバイス ID、利用状況に関する情報のいずれも受け取りません。KaraokeLink は独自のサーバーやデータベースを持っていません。

#### 2. 音声と操作はローカルネットワーク内にとどまります

- マイク音声、音楽、ミキサー設定、操作メッセージは、Wi-Fi またはローカルネットワークを通じて、お客様ご自身のデバイス（メインデバイス、マイクや音楽の送信デバイスとして使うスマートフォン、Webマイクのページ）の間で直接やり取りされます。インターネットに送信されることはありません。
- メインデバイスが送信デバイスを表示・記憶できるように、送信デバイスはメインデバイスに表示名（既定ではスマートフォンのデバイス名で、変更できます）と、アプリが作成したランダムなデバイス ID を伝えます。これらの情報もローカルネットワーク内にとどまります。
- アプリ 0.9.1 以降の Android スマートフォンからの音声は、接続ごとに新しい鍵でネットワーク上で暗号化されます。Webマイクの音声は WebRTC で暗号化されます。操作メッセージと古いアプリからの音声は暗号化されないため、信頼できるネットワークをお使いください。

#### 3. インターネットに送信されるものとその理由

- **アップデートの確認とダウンロード（GitHub）。** Windows 版と Android 版のアプリは、新しいバージョンがあるかどうかを GitHub Releases にときどき問い合わせ、お客様がアップデートを選んだときにダウンロードします（`github.com`、`api.github.com`、`objects.githubusercontent.com`、`release-assets.githubusercontent.com`）。これらのリクエストに個人情報は含まれませんが、あらゆるインターネット上のリクエストと同様に、お客様の IP アドレスが GitHub に伝わります。ダウンロードしたアップデートは、インストール前に検証されます。
- **Webマイクのページ（GitHub Pages）。** Webマイクは `saycodedevelop.github.io/FREEMIC` にあるページです。ブラウザーはこのページ、そのバージョン番号、変更履歴を GitHub Pages から読み込みます。GitHub Pages は、一般的な Web ホストと同様に、お客様の IP アドレスとブラウザー情報を受け取ります。その後、このページは音声をローカルネットワーク上のお客様の PC にのみ送信します。
- **iPhone/Safari でのペアリング（ntfy.sh）。** ブラウザーが PC に直接接続できない場合（iPhone/Safari ではこれがブロックされます）、Webマイクのページと PC は、公開リレー `ntfy.sh` を介して短いペアリングメッセージを交換します。このメッセージは QR コードの中にだけ存在する鍵でエンドツーエンド暗号化されているため、リレーがその内容を読んだり改ざんしたりすることはできません。リレーから見えるのは、暗号化されたデータ、そのサイズとタイミング、鍵を明かさないトピック名、各デバイスの IP アドレスだけです。ペアリングは数秒で完了し、ntfy.sh がメッセージを保持するのは短時間だけです。音声がリレーを通ることはありません。PC のメインデバイスは、実行中はこうしたペアリングに応答できるよう、リレーへの接続を維持します。
- **Windows のモバイル ホットスポット。** PC で内蔵 Wi-Fi をオンにし、Windows が「モバイル ホットスポット」を使用する場合、そこに接続したスマートフォンも PC のインターネット接続を使用できます。その通信はスマートフォンのものであり、Windows によって処理されます。KaraokeLink がそれを読み取ることはありません。内蔵 Wi-Fi をオンにするかどうかは、お客様だけが決めます。Android の内蔵 Wi-Fi と PC の Wi-Fi Direct モードでは、インターネットにアクセスできません。
- **お客様が開くリンク。** アプリ内のリンク（プロジェクトページ、ダウンロード、サポート、これらのポリシー）はブラウザーで開きます。それらの Web サイトには、それぞれ独自のプライバシーポリシーがあります。

#### 4. デバイスに保存されるもの

これらの情報は作成されたデバイス上にとどまり、開発者に送信されることはありません。アプリのアンインストール、アプリのデータの消去、またはブラウザーでの Web サイトデータの消去によって削除されます。録音はファイルであり、保存するか削除するかはお客様ご自身が決めます。

- **設定：** 言語、ミキサーとサウンドの設定、選択したオーディオデバイス、および PC では内蔵 Wi-Fi の名前、パスワード、周波数帯。
- **記憶したデバイス：** メインデバイスは最大 64 台の送信デバイスを記憶します。記憶するのは、各デバイスから送られた名前またはお客様が付けた名前と、そのチャンネル設定で、デバイスのランダムな ID の短いハッシュによって管理されます（ID そのものは保存されません）。
- **送信デバイスの識別情報：** Android スマートフォンは、自身のランダムなデバイス ID と、送信デバイスとして使う名前を保存します。
- **録音：** 「録音」を押すと、メインデバイスはミックスを `.m4a` ファイルとして `Music/KaraokeLink` フォルダーに保存します（Android 9 以前では、アプリ専用の Music フォルダーに保存します）。録音は、お客様が削除するまでデバイス上にとどまり、共有した場合にのみデバイスの外に出ます。
- **Webマイク：** ブラウザーのローカルストレージに、マイク名、そのランダムなデバイス ID、選択した言語が、この Web サイト専用として保存されます。
- **アップデート：** ダウンロードしたアップデートファイルは、インストールされるまでの間だけ保存されます。

#### 5. 権限とその必要性

- **マイク：** スマートフォンやブラウザーをマイクとして使うときにお客様の声を送信するため、および Android で他のアプリが再生する音楽を取り込むために使用します。音声はお客様のメインデバイスにのみ送られます。
- **カメラ（Android）：** 接続のために QR コードをスキャンしている間だけ使用します。画像はスマートフォン上で読み取られ、保存されることもどこかへ送信されることもありません。
- **付近の Wi-Fi デバイス（Android 13 以降）または位置情報（Android 12 以前）：** アプリ独自の Wi-Fi ホットスポットを開始するために、Android がこの権限を必要とします。KaraokeLink がお客様の位置情報を読み取ったり保存したりすることはありません。
- **通知：** マイク、音楽の送信、またはメインデバイスがバックグラウンドで動作している間、Android が必要とする通知を表示するために使用します。
- **画面キャプチャの同意（音楽・楽器）：** 他のアプリが再生する音をアプリが取り込めるように、Android がこの確認を表示します。KaraokeLink が使うのは音だけで、画面の映像を記録したり送信したりすることはありません。
- **Bluetooth（付近のデバイス）：** 出力先として Bluetooth スピーカーやヘッドホンを選ぶときにだけ、それらを一覧表示するために使用します。
- **アプリのインストール：** GitHub からダウンロードされ検証済みのアップデートを、アプリ内のアップデーターが Android のインストーラーに渡せるようにします。インストールのたびに、お客様ご自身が確認します。
- **ネットワークへのアクセス（確認画面なし）：** デバイスを見つけ、ローカルネットワーク経由で音声を送るため、および上記のインターネット利用のために使用します。

#### 6. お子様について

KaraokeLink は一般向けのアプリです。お子様を含め、どなたからも個人情報を収集しません。アプリで作成した録音はお客様のデバイス上にとどまります。お子様の録音を作成するか共有するかは、親権者および保護者が判断します。

#### 7. お問い合わせ

本ポリシーに関するご質問は、[GitHub](https://github.com/saycodedevelop/FREEMIC/issues) で Issue を作成してください。Issue は公開されるため、個人情報は投稿しないでください。

#### 8. 本ポリシーの変更

アプリの変更が本ポリシーに影響する場合、本ポリシーは新しい施行日とともにここで更新されます。すべての変更の履歴はプロジェクトのリポジトリで公開されており、アプリは常に最新版にリンクしています。[利用規約](TERMS.md#ja)もあわせてご覧ください。

---

<a id="ko"></a>

## 한국어

### KaraokeLink 개인정보 처리방침

시행일: 2026-12-04

KaraokeLink는 saycode development가 만든 Android, Windows 및 웹 브라우저용 무료 오픈 소스 노래방 시스템입니다. 이 방침은 앱이 어떤 정보를 처리하며 그 정보가 어디로 전달되는지 설명합니다. 요약하면, 계정, 분석, 광고, 추적이 전혀 없으며 개발자에게 아무것도 전송되지 않습니다.

#### 1. KaraokeLink가 하지 않는 일

- 계정이 필요하지 않으며 로그인할 일도 없습니다.
- 앱에는 분석, 광고, 추적 또는 오류 보고 서비스가 전혀 포함되어 있지 않습니다.
- 개발자는 앱으로부터 어떤 데이터도 받지 않습니다. 오디오, 녹음, 이름, 기기 ID, 사용 정보 모두 받지 않습니다. KaraokeLink에는 자체 서버나 데이터베이스가 없습니다.

#### 2. 오디오와 제어 정보는 로컬 네트워크 안에만 머뭅니다

- 마이크 오디오, 음악, 믹서 설정 및 제어 메시지는 Wi-Fi 또는 로컬 네트워크를 통해 사용자 본인의 기기(메인 기기, 마이크나 음악 송신 기기로 사용하는 휴대폰, 웹 마이크 페이지) 사이에서 직접 전달됩니다. 인터넷으로 전송되지 않습니다.
- 메인 기기가 송신 기기를 표시하고 기억할 수 있도록, 송신 기기는 메인 기기에 표시 이름(기본값은 휴대폰의 기기 이름이며 변경할 수 있음)과 앱이 생성한 무작위 기기 ID를 알려 줍니다. 이 정보 역시 로컬 네트워크 안에만 머뭅니다.
- 앱 0.9.1 이상을 사용하는 Android 휴대폰의 소리는 연결할 때마다 새 키로 네트워크에서 암호화됩니다. 웹 마이크의 소리는 WebRTC로 암호화됩니다. 제어 메시지와 이전 버전 앱의 소리는 암호화되지 않으므로 신뢰할 수 있는 네트워크를 사용하세요.

#### 3. 인터넷으로 전송되는 정보와 그 이유

- **업데이트 확인 및 다운로드(GitHub).** Windows 앱과 Android 앱은 새 버전이 있는지 GitHub Releases에 수시로 확인하고, 사용자가 업데이트를 선택하면 새 버전을 다운로드합니다(`github.com`, `api.github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`). 이 요청에는 개인정보가 포함되지 않지만, 모든 인터넷 요청과 마찬가지로 사용자의 IP 주소가 GitHub에 표시됩니다. 다운로드한 업데이트는 설치 전에 검증됩니다.
- **웹 마이크 페이지(GitHub Pages).** 웹 마이크는 `saycodedevelop.github.io/FREEMIC`에 있는 페이지입니다. 브라우저는 이 페이지와 페이지의 버전 번호 및 변경 목록을 GitHub Pages에서 불러오며, GitHub Pages는 여느 웹 호스트와 마찬가지로 사용자의 IP 주소와 브라우저 정보를 받습니다. 그 이후 이 페이지는 오디오를 로컬 네트워크에 있는 사용자의 PC로만 보냅니다.
- **iPhone/Safari에서의 페어링(ntfy.sh).** 브라우저가 PC에 직접 연결할 수 없는 경우(iPhone/Safari는 이를 차단함), 웹 마이크 페이지와 PC는 공개 릴레이 `ntfy.sh`를 통해 짧은 페어링 메시지를 주고받습니다. 이 메시지는 QR 코드 안에만 있는 키로 종단 간 암호화되므로 릴레이는 메시지를 읽거나 변경할 수 없습니다. 릴레이가 볼 수 있는 것은 암호화된 데이터, 그 크기와 시점, 키를 드러내지 않는 토픽 이름, 그리고 기기의 IP 주소뿐입니다. 페어링은 몇 초면 끝나며 ntfy.sh는 메시지를 짧은 시간 동안만 보관합니다. 오디오는 절대 릴레이를 거치지 않습니다. PC 메인 기기는 실행 중에 이러한 페어링에 응답할 수 있도록 릴레이에 계속 연결되어 있습니다.
- **Windows 모바일 핫스팟.** PC에서 내장 Wi-Fi를 켜고 Windows가 '모바일 핫스팟'을 사용하는 경우, 여기에 연결한 휴대폰도 PC의 인터넷 연결을 사용할 수 있습니다. 그 트래픽은 휴대폰의 것이며 Windows가 처리합니다. KaraokeLink는 이를 읽지 않습니다. 내장 Wi-Fi를 켤지 여부는 오직 사용자가 결정합니다. Android의 내장 Wi-Fi와 PC의 Wi-Fi Direct 모드는 인터넷에 연결되지 않습니다.
- **사용자가 여는 링크.** 앱 안의 링크(프로젝트 페이지, 다운로드, 지원, 이 정책들)는 브라우저에서 열립니다. 해당 웹사이트에는 각자의 개인정보 처리방침이 있습니다.

#### 4. 기기에 저장되는 정보

이 정보는 생성된 기기에만 머물며 개발자에게 절대 전송되지 않습니다. 앱을 제거하거나, 앱 데이터를 삭제하거나, 브라우저에서 웹사이트 데이터를 삭제하면 이 정보가 삭제됩니다. 녹음은 사용자가 직접 보관하거나 삭제하는 파일입니다.

- **설정:** 언어, 믹서 및 사운드 설정, 선택한 오디오 기기, 그리고 PC의 경우 내장 Wi-Fi 이름, 비밀번호 및 대역.
- **기억된 기기:** 메인 기기는 송신 기기를 최대 64대까지 기억합니다. 각 기기가 보낸 이름 또는 사용자가 지정한 이름과 해당 기기의 채널 설정을 기기 무작위 ID의 짧은 해시로 분류해 저장합니다(ID 자체는 보관하지 않음).
- **송신 기기 식별 정보:** Android 휴대폰은 자체 무작위 기기 ID와 송신 기기로 사용할 때의 이름을 보관합니다.
- **녹음:** 녹음 버튼을 누르면 메인 기기는 믹스를 `.m4a` 파일로 `Music/KaraokeLink` 폴더에 저장합니다(Android 9 이하에서는 앱 자체의 Music 폴더에 저장). 녹음은 사용자가 삭제할 때까지 기기에 남아 있으며, 사용자가 공유할 때만 기기 밖으로 나갑니다.
- **웹 마이크:** 브라우저의 로컬 저장소에 마이크 이름, 무작위 기기 ID, 선택한 언어가 이 웹사이트 전용으로 보관됩니다.
- **업데이트:** 다운로드한 업데이트 파일은 설치될 때까지만 보관됩니다.

#### 5. 권한과 필요한 이유

- **마이크:** 휴대폰이나 브라우저를 마이크로 사용할 때 사용자의 목소리를 보내고, Android에서 다른 앱이 재생하는 음악을 캡처하기 위해 사용합니다. 오디오는 사용자의 메인 기기로만 전달됩니다.
- **카메라(Android):** 연결을 위해 QR 코드를 스캔하는 동안에만 사용합니다. 이미지는 휴대폰에서 해독되며 저장되거나 어디로도 전송되지 않습니다.
- **근처 Wi-Fi 기기(Android 13 이상) 또는 위치(Android 12 이하):** 앱 자체의 Wi-Fi 핫스팟을 시작하려면 Android에서 이 권한이 필요합니다. KaraokeLink는 사용자의 위치를 읽거나 저장하지 않습니다.
- **알림:** 마이크, 음악 송신 또는 메인 기기가 백그라운드에서 실행되는 동안 Android에서 요구하는 알림을 표시하기 위해 사용합니다.
- **화면 캡처 동의(음악·악기):** 앱이 다른 앱에서 재생되는 소리를 캡처할 수 있도록 Android가 이 요청을 표시합니다. KaraokeLink는 소리만 사용하며, 화면의 영상은 절대 녹화하거나 전송하지 않습니다.
- **Bluetooth(근처 기기):** Bluetooth 스피커나 헤드폰을 출력으로 선택할 때에만, 해당 기기를 목록에 표시하기 위해 사용합니다.
- **앱 설치:** 앱 내 업데이트 도구가 GitHub에서 다운로드하여 검증한 업데이트를 Android 설치 프로그램에 넘길 수 있게 합니다. 모든 설치는 사용자가 직접 확인합니다.
- **네트워크 액세스(확인 요청 없음):** 기기를 찾고 로컬 네트워크로 오디오를 보내기 위해, 그리고 위에 나열된 인터넷 용도를 위해 사용합니다.

#### 6. 아동

KaraokeLink는 일반 사용자를 대상으로 하는 앱입니다. 아동을 포함하여 누구로부터도 개인정보를 수집하지 않습니다. 앱으로 만든 녹음은 사용자의 기기에 머뭅니다. 아동의 녹음을 만들거나 공유할지는 부모 및 보호자가 결정합니다.

#### 7. 문의

이 방침에 관한 질문은 [GitHub](https://github.com/saycodedevelop/FREEMIC/issues)에 이슈를 등록해 주세요. 이슈는 공개되므로 개인정보를 게시하지 마세요.

#### 8. 이 방침의 변경

앱이 이 방침에 영향을 주는 방식으로 변경되면, 이 방침은 새 시행일과 함께 이곳에서 업데이트됩니다. 모든 변경 내역은 프로젝트 저장소에 공개되어 있으며, 앱은 항상 최신 버전으로 연결됩니다. [이용약관](TERMS.md#ko)도 함께 확인하세요.

---

<a id="es"></a>

## Español

### Política de privacidad de KaraokeLink

Fecha de entrada en vigor: 2026-12-04

KaraokeLink es un sistema de karaoke gratuito y de código abierto para Android, Windows y navegadores web, creado por saycode development. Esta política explica qué información manejan las apps y adónde va. En resumen: no hay cuentas, ni analíticas, ni anuncios, ni seguimiento, y no se envía nada a los desarrolladores.

#### 1. Lo que KaraokeLink no hace

- No necesitas una cuenta y nunca inicias sesión.
- Las apps no contienen servicios de analítica, publicidad, seguimiento ni informes de fallos.
- Los desarrolladores no reciben ningún dato de las apps: ni audio, ni grabaciones, ni nombres, ni identificadores de dispositivo, ni información de uso. KaraokeLink no tiene servidor ni base de datos propios.

#### 2. El audio y el control se quedan en tu red local

- El audio de los micrófonos, la música, los ajustes del mezclador y los mensajes de control van directamente entre tus propios dispositivos (el dispositivo principal, los teléfonos usados como micrófonos o como emisores de música, y la página del micrófono web) a través de tu Wi-Fi o red local. No se envían a internet.
- Para que el dispositivo principal pueda mostrar y recordar a un emisor, el emisor le comunica un nombre visible (por defecto, el nombre del teléfono; puedes cambiarlo) y un identificador de dispositivo aleatorio creado por la app. Esta información también se queda en tu red local.
- El sonido de los teléfonos Android con la app 0.9.1 o posterior viaja cifrado por la red, con una clave nueva en cada conexión; el sonido del micrófono web lo cifra WebRTC. Los mensajes de control y el sonido de apps antiguas no se cifran, así que usa una red de confianza.

#### 3. Qué se envía a internet y por qué

- **Comprobación y descarga de actualizaciones (GitHub).** Las apps de Windows y Android preguntan de vez en cuando a GitHub Releases si existe una versión más reciente, y la descargan cuando decides actualizar (`github.com`, `api.github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`). Estas solicitudes no contienen información personal, pero, como cualquier solicitud por internet, muestran tu dirección IP a GitHub. Las actualizaciones descargadas se verifican antes de instalarse.
- **La página del micrófono web (GitHub Pages).** El micrófono web es una página en `saycodedevelop.github.io/FREEMIC`. Tu navegador carga la página, su número de versión y su lista de cambios desde GitHub Pages, que recibe tu dirección IP y la información de tu navegador como cualquier servidor web. Después, la página envía audio solo a tu PC en la red local.
- **Emparejamiento en iPhone/Safari (ntfy.sh).** Cuando un navegador no puede conectarse directamente al PC (iPhone/Safari lo bloquean), la página del micrófono web y el PC intercambian un breve mensaje de emparejamiento a través del relé público `ntfy.sh`. El mensaje está cifrado de extremo a extremo con una clave que solo existe en el código QR, por lo que el relé no puede leerlo ni modificarlo. El relé solo ve los datos cifrados, su tamaño y el momento en que se envían, nombres de temas que no revelan la clave y las direcciones IP de los dispositivos. El emparejamiento tarda unos segundos y ntfy.sh conserva los mensajes solo durante poco tiempo. El audio nunca pasa por el relé. Mientras el dispositivo principal del PC está en marcha, permanece conectado al relé para poder responder a estos emparejamientos.
- **Zona con cobertura inalámbrica móvil de Windows.** Si activas el Wi-Fi integrado en el PC y Windows usa su Zona con cobertura inalámbrica móvil, los teléfonos que se conecten a ella también pueden usar la conexión a internet del PC. Ese tráfico pertenece a los teléfonos y lo gestiona Windows; KaraokeLink no lo lee. Solo tú decides si activas el Wi-Fi integrado. El Wi-Fi integrado de Android y el modo Wi-Fi Direct del PC no tienen acceso a internet.
- **Enlaces que abres.** Los enlaces de las apps (página del proyecto, descargas, soporte, estas políticas) se abren en tu navegador. Esos sitios web tienen sus propias políticas de privacidad.

#### 4. Qué se guarda en tus dispositivos

Esta información se queda en el dispositivo donde se crea y nunca se envía a los desarrolladores. Desinstalar la app, borrar sus datos o borrar los datos del sitio web en tu navegador la elimina; las grabaciones son archivos que tú mismo conservas o eliminas.

- **Ajustes:** idioma, ajustes del mezclador y de sonido, dispositivos de audio elegidos y, en el PC, el nombre, la contraseña y la banda del Wi-Fi integrado.
- **Dispositivos recordados:** el dispositivo principal recuerda hasta 64 dispositivos emisores: el nombre que envió cada uno o el que tú le pusiste, y sus ajustes de canal, archivados bajo un hash corto del identificador aleatorio del dispositivo (el identificador en sí no se guarda).
- **Identidad del emisor:** un teléfono Android guarda su propio identificador de dispositivo aleatorio y el nombre que usa como emisor.
- **Grabaciones:** cuando pulsas Grabar, el dispositivo principal guarda la mezcla como un archivo `.m4a` en la carpeta `Music/KaraokeLink` (en Android 9 y anteriores, en la propia carpeta Music de la app). Las grabaciones se quedan en el dispositivo hasta que las eliminas, y solo salen de él si las compartes.
- **Micrófono web:** el almacenamiento local del navegador guarda el nombre del micrófono, su identificador de dispositivo aleatorio y el idioma elegido, solo para este sitio web.
- **Actualizaciones:** los archivos de actualización descargados se guardan solo hasta que se instalan.

#### 5. Permisos y por qué se necesitan

- **Micrófono:** para enviar tu voz cuando un teléfono o un navegador se usa como micrófono, y para capturar la música que reproducen otras apps en Android. El audio solo va a tu dispositivo principal.
- **Cámara (Android):** solo mientras escaneas un código QR para conectarte. Las imágenes se decodifican en el teléfono y nunca se guardan ni se envían a ningún sitio.
- **Dispositivos Wi-Fi cercanos (Android 13 y posteriores) o ubicación (Android 12 y anteriores):** Android exige este permiso para iniciar la zona Wi-Fi propia de la app. KaraokeLink no lee ni guarda tu ubicación.
- **Notificaciones:** para mostrar la notificación que Android exige mientras el micrófono, el envío de música o el dispositivo principal funcionan en segundo plano.
- **Consentimiento de captura de pantalla (Música e instrumentos):** Android muestra esta solicitud para que la app pueda capturar el sonido que reproducen otras apps. KaraokeLink solo usa el sonido; nunca graba ni envía la imagen de tu pantalla.
- **Bluetooth (dispositivos cercanos):** solo cuando eliges un altavoz o unos auriculares Bluetooth como salida, para mostrarlos en una lista.
- **Instalar apps:** permite que el actualizador integrado en la app entregue al instalador de Android una actualización verificada descargada de GitHub. Tú confirmas cada instalación.
- **Acceso a la red (sin solicitud):** para encontrar tus dispositivos y enviar audio por tu red local, y para los usos de internet indicados arriba.

#### 6. Menores

KaraokeLink es una app para todos los públicos. No recopila información personal de nadie, incluidos los menores. Las grabaciones hechas con la app se quedan en tu dispositivo; los padres y tutores deciden si se hacen o se comparten grabaciones de menores.

#### 7. Contacto

Si tienes preguntas sobre esta política, abre una incidencia (issue) en [GitHub](https://github.com/saycodedevelop/FREEMIC/issues). Las incidencias son públicas, así que no publiques información personal en ellas.

#### 8. Cambios en esta política

Cuando las apps cambien de una forma que afecte a esta política, se actualizará aquí con una nueva fecha de entrada en vigor. El historial de cada cambio es público en el repositorio del proyecto, y las apps siempre enlazan a la versión actual. Consulta también las [Condiciones de uso](TERMS.md#es).

---

<a id="pt-BR"></a>

## Português (Brasil)

### Política de Privacidade do KaraokeLink

Data de vigência: 2026-12-04

O KaraokeLink é um sistema de karaokê gratuito e de código aberto para Android, Windows e navegadores web, feito pela saycode development. Esta política explica quais informações os apps tratam e para onde elas vão. Em resumo: não há contas, análises de uso, anúncios nem rastreamento, e nada é enviado aos desenvolvedores.

#### 1. O que o KaraokeLink não faz

- Você não precisa de uma conta e nunca faz login.
- Os apps não contêm serviços de análise de uso, publicidade, rastreamento ou relatórios de falhas.
- Os desenvolvedores não recebem nenhum dado dos apps: nem áudio, nem gravações, nem nomes, nem IDs de dispositivo, nem informações de uso. O KaraokeLink não tem servidor nem banco de dados próprio.

#### 2. O áudio e o controle ficam na sua rede local

- O áudio dos microfones, a música, as configurações do mixer e as mensagens de controle vão diretamente entre os seus próprios dispositivos (o dispositivo principal, os celulares usados como microfones ou como transmissores de música e a página do microfone web) pela sua Wi-Fi ou rede local. Eles não são enviados para a internet.
- Para que o dispositivo principal possa mostrar e lembrar um transmissor, o transmissor informa a ele um nome de exibição (por padrão, o nome do celular; você pode alterá-lo) e um ID de dispositivo aleatório criado pelo app. Essas informações também ficam na sua rede local.
- O som dos celulares Android com o app 0.9.1 ou mais recente passa criptografado pela rede, com uma chave nova a cada conexão; o som do microfone web é criptografado pelo WebRTC. As mensagens de controle e o som de apps antigos não são criptografados, então use uma rede de confiança.

#### 3. O que vai para a internet e por quê

- **Verificação e download de atualizações (GitHub).** Os apps para Windows e Android perguntam ao GitHub Releases, de tempos em tempos, se existe uma versão mais recente, e fazem o download dela quando você decide atualizar (`github.com`, `api.github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`). Essas solicitações não contêm informações pessoais, mas, como toda solicitação pela internet, mostram o seu endereço IP ao GitHub. As atualizações baixadas são verificadas antes de serem instaladas.
- **A página do microfone web (GitHub Pages).** O microfone web é uma página em `saycodedevelop.github.io/FREEMIC`. O seu navegador carrega a página, o número da versão dela e a lista de alterações a partir do GitHub Pages, que recebe o seu endereço IP e informações do navegador como qualquer servidor web. Depois disso, a página envia áudio somente para o seu PC na rede local.
- **Pareamento no iPhone/Safari (ntfy.sh).** Quando um navegador não consegue acessar o PC diretamente (o iPhone/Safari bloqueiam isso), a página do microfone web e o PC trocam uma breve mensagem de pareamento pelo relay público `ntfy.sh`. A mensagem é criptografada de ponta a ponta com uma chave que existe apenas no código QR, então o relay não pode lê-la nem alterá-la. O relay vê apenas os dados criptografados, o tamanho e o horário deles, nomes de tópicos que não revelam a chave e os endereços IP dos dispositivos. O pareamento leva alguns segundos e o ntfy.sh guarda as mensagens apenas por pouco tempo. O áudio nunca passa pelo relay. Enquanto o dispositivo principal no PC estiver em execução, ele permanece conectado ao relay para poder responder a esses pareamentos.
- **Hotspot Móvel do Windows.** Se você ativar o Wi-Fi integrado no PC e o Windows usar o Hotspot Móvel dele, os celulares que se conectarem também poderão usar a conexão de internet do PC. Esse tráfego pertence aos celulares e é gerenciado pelo Windows; o KaraokeLink não o lê. Só você decide se ativa o Wi-Fi integrado. O Wi-Fi integrado do Android e o modo Wi-Fi Direct do PC não têm acesso à internet.
- **Links que você abre.** Os links nos apps (página do projeto, downloads, suporte, estas políticas) abrem no seu navegador. Esses sites têm suas próprias políticas de privacidade.

#### 4. O que fica armazenado nos seus dispositivos

Essas informações ficam no dispositivo onde são criadas e nunca são enviadas aos desenvolvedores. Desinstalar o app, limpar os dados dele ou limpar os dados do site no seu navegador remove essas informações; as gravações são arquivos que você mesmo guarda ou exclui.

- **Configurações:** idioma, configurações do mixer e de som, dispositivos de áudio escolhidos e, no PC, o nome, a senha e a banda do Wi-Fi integrado.
- **Dispositivos lembrados:** o dispositivo principal lembra até 64 dispositivos transmissores: o nome que cada um enviou ou que você deu a ele, e as configurações de canal dele, guardados sob um hash curto do ID aleatório do dispositivo (o próprio ID não é guardado).
- **Identidade do transmissor:** um celular Android guarda o próprio ID de dispositivo aleatório e o nome que usa como transmissor.
- **Gravações:** quando você aperta Gravar, o dispositivo principal salva a mixagem como um arquivo `.m4a` na pasta `Music/KaraokeLink` (no Android 9 e anteriores, na própria pasta Music do app). As gravações ficam no dispositivo até você excluí-las e só saem dele se você as compartilhar.
- **Microfone web:** o armazenamento local do navegador guarda o nome do microfone, o ID de dispositivo aleatório dele e o idioma escolhido, somente para este site.
- **Atualizações:** os arquivos de atualização baixados são guardados apenas até serem instalados.

#### 5. Permissões e por que são necessárias

- **Microfone:** para enviar a sua voz quando um celular ou navegador é usado como microfone, e para capturar a música tocada por outros apps no Android. O áudio vai somente para o seu dispositivo principal.
- **Câmera (Android):** somente enquanto você escaneia um código QR para se conectar. As imagens são decodificadas no celular e nunca são salvas nem enviadas para lugar nenhum.
- **Dispositivos Wi-Fi por perto (Android 13 e mais recentes) ou localização (Android 12 e anteriores):** o Android exige essa permissão para iniciar o hotspot Wi-Fi próprio do app. O KaraokeLink não lê nem armazena a sua localização.
- **Notificações:** para mostrar a notificação que o Android exige enquanto o microfone, o envio de música ou o dispositivo principal funciona em segundo plano.
- **Consentimento de captura de tela (Música e instrumentos):** o Android mostra essa solicitação para que o app possa capturar o som tocado por outros apps. O KaraokeLink usa apenas o som; ele nunca grava nem envia a imagem da sua tela.
- **Bluetooth (dispositivos por perto):** somente quando você escolhe uma caixa de som ou fones de ouvido Bluetooth como saída, para listá-los.
- **Instalar apps:** permite que o atualizador do app entregue ao instalador do Android uma atualização verificada baixada do GitHub. Você confirma cada instalação.
- **Acesso à rede (sem solicitação):** para encontrar os seus dispositivos e enviar áudio pela sua rede local, e para os usos da internet listados acima.

#### 6. Crianças

O KaraokeLink é um app para o público em geral. Ele não coleta informações pessoais de ninguém, inclusive de crianças. As gravações feitas com o app ficam no seu dispositivo; pais e responsáveis decidem se gravações de crianças são feitas ou compartilhadas.

#### 7. Contato

Para dúvidas sobre esta política, abra uma issue no [GitHub](https://github.com/saycodedevelop/FREEMIC/issues). As issues são públicas, então não publique informações pessoais nelas.

#### 8. Alterações nesta política

Quando os apps mudarem de uma forma que afete esta política, ela será atualizada aqui com uma nova data de vigência. O histórico de todas as alterações é público no repositório do projeto, e os apps sempre apontam para a versão atual. Veja também os [Termos de Uso](TERMS.md#pt-BR).

---

<a id="fr"></a>

## Français

### Politique de confidentialité de KaraokeLink

Date d’entrée en vigueur : 2026-12-04

KaraokeLink est un système de karaoké gratuit et open source pour Android, Windows et les navigateurs web, créé par saycode development. Cette politique explique quelles informations les apps traitent et où elles vont. En bref : pas de compte, pas de statistiques d’utilisation, pas de publicité, pas de pistage, et rien n’est envoyé aux développeurs.

#### 1. Ce que KaraokeLink ne fait pas

- Vous n’avez pas besoin de compte et vous ne vous connectez jamais.
- Les apps ne contiennent aucun service de statistiques d’utilisation, de publicité, de pistage ou de rapport de plantage.
- Les développeurs ne reçoivent aucune donnée des apps : ni audio, ni enregistrements, ni noms, ni identifiants d’appareil, ni informations d’utilisation. KaraokeLink n’a ni serveur ni base de données qui lui soient propres.

#### 2. L’audio et le contrôle restent sur votre réseau local

- L’audio des micros, la musique, les réglages du mixeur et les messages de contrôle circulent directement entre vos propres appareils (l’appareil principal, les téléphones utilisés comme micros ou comme émetteurs de musique, et la page du micro web) via votre Wi-Fi ou votre réseau local. Ils ne sont pas envoyés sur Internet.
- Pour que l’appareil principal puisse afficher et mémoriser un émetteur, celui-ci lui communique un nom d’affichage (par défaut, le nom de l’appareil du téléphone ; vous pouvez le modifier) et un identifiant d’appareil aléatoire créé par l’app. Ces informations restent elles aussi sur votre réseau local.
- Le son des téléphones Android dotés de l’app 0.9.1 ou plus récente est chiffré sur le réseau, avec une nouvelle clé à chaque connexion ; le son du micro web est chiffré par WebRTC. Les messages de contrôle et le son des anciennes apps ne sont pas chiffrés : utilisez un réseau de confiance.

#### 3. Ce qui part sur Internet, et pourquoi

- **Recherche et téléchargement des mises à jour (GitHub).** Les apps Windows et Android demandent de temps en temps à GitHub Releases si une version plus récente existe, et la téléchargent quand vous choisissez de mettre à jour (`github.com`, `api.github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`). Ces requêtes ne contiennent aucune information personnelle, mais, comme toute requête sur Internet, elles révèlent votre adresse IP à GitHub. Les mises à jour téléchargées sont vérifiées avant d’être installées.
- **La page du micro web (GitHub Pages).** Le micro web est une page à l’adresse `saycodedevelop.github.io/FREEMIC`. Votre navigateur charge la page, son numéro de version et sa liste des changements depuis GitHub Pages, qui reçoit votre adresse IP et des informations sur votre navigateur, comme n’importe quel hébergeur web. Ensuite, la page envoie l’audio uniquement à votre PC sur le réseau local.
- **Appairage sur iPhone/Safari (ntfy.sh).** Quand un navigateur ne peut pas joindre le PC directement (iPhone/Safari le bloquent), la page du micro web et le PC échangent un court message d’appairage via le relais public `ntfy.sh`. Le message est chiffré de bout en bout avec une clé qui n’existe que dans le QR code, si bien que le relais ne peut ni le lire ni le modifier. Le relais ne voit que les données chiffrées, leur taille et le moment de leur envoi, des noms de sujets qui ne révèlent pas la clé, et les adresses IP des appareils. L’appairage prend quelques secondes et ntfy.sh ne conserve les messages que peu de temps. L’audio ne passe jamais par le relais. Tant que l’appareil principal sur PC fonctionne, il reste connecté au relais afin de pouvoir répondre à ces appairages.
- **Point d’accès sans fil mobile de Windows.** Si vous activez le Wi-Fi intégré sur le PC et que Windows utilise son Point d’accès sans fil mobile, les téléphones qui s’y connectent peuvent aussi utiliser la connexion Internet du PC. Ce trafic appartient aux téléphones et est géré par Windows ; KaraokeLink ne le lit pas. Vous seul décidez d’activer ou non le Wi-Fi intégré. Le Wi-Fi intégré d’Android et le mode Wi-Fi Direct du PC n’ont pas d’accès à Internet.
- **Liens que vous ouvrez.** Les liens des apps (page du projet, téléchargements, assistance, ces politiques) s’ouvrent dans votre navigateur. Ces sites web ont leurs propres politiques de confidentialité.

#### 4. Ce qui est stocké sur vos appareils

Ces informations restent sur l’appareil où elles sont créées et ne sont jamais envoyées aux développeurs. Désinstaller l’app, effacer ses données ou effacer les données du site dans votre navigateur les supprime ; les enregistrements sont des fichiers que vous conservez ou supprimez vous-même.

- **Réglages :** langue, réglages du mixeur et du son, périphériques audio choisis et, sur le PC, le nom, le mot de passe et la bande du Wi-Fi intégré.
- **Appareils mémorisés :** l’appareil principal mémorise jusqu’à 64 appareils émetteurs : le nom que chacun a envoyé ou que vous lui avez donné, et ses réglages de canal, classés sous un court hachage de l’identifiant aléatoire de l’appareil (l’identifiant lui-même n’est pas conservé).
- **Identité de l’émetteur :** un téléphone Android conserve son propre identifiant d’appareil aléatoire et le nom qu’il utilise comme émetteur.
- **Enregistrements :** quand vous appuyez sur Enregistrer, l’appareil principal sauvegarde le mixage dans un fichier `.m4a` dans le dossier `Music/KaraokeLink` (sous Android 9 et versions antérieures, dans le propre dossier Music de l’app). Les enregistrements restent sur l’appareil jusqu’à ce que vous les supprimiez, et ne le quittent que si vous les partagez.
- **Micro web :** le stockage local du navigateur conserve le nom du micro, son identifiant d’appareil aléatoire et la langue choisie, pour ce site uniquement.
- **Mises à jour :** les fichiers de mise à jour téléchargés ne sont conservés que jusqu’à leur installation.

#### 5. Autorisations et pourquoi elles sont nécessaires

- **Micro :** pour envoyer votre voix quand un téléphone ou un navigateur sert de micro, et pour capturer la musique lue par d’autres apps sur Android. L’audio va uniquement à votre appareil principal.
- **Appareil photo (Android) :** uniquement pendant que vous scannez un QR code pour vous connecter. Les images sont décodées sur le téléphone et ne sont jamais enregistrées ni envoyées nulle part.
- **Appareils Wi-Fi à proximité (Android 13 et versions ultérieures) ou position (Android 12 et versions antérieures) :** Android exige cette autorisation pour démarrer le point d’accès Wi-Fi propre à l’app. KaraokeLink ne lit ni ne stocke votre position.
- **Notifications :** pour afficher la notification qu’Android exige pendant que le micro, l’envoi de musique ou l’appareil principal fonctionne en arrière-plan.
- **Consentement à la capture d’écran (Musique et instruments) :** Android affiche cette demande pour que l’app puisse capturer le son lu par d’autres apps. KaraokeLink n’utilise que le son ; il n’enregistre ni n’envoie jamais l’image de votre écran.
- **Bluetooth (appareils à proximité) :** uniquement quand vous choisissez une enceinte ou un casque Bluetooth comme sortie, pour les lister.
- **Installer des applications :** permet au système de mise à jour intégré à l’app de transmettre au programme d’installation d’Android une mise à jour vérifiée téléchargée depuis GitHub. Vous confirmez chaque installation.
- **Accès au réseau (sans demande) :** pour trouver vos appareils et envoyer l’audio sur votre réseau local, et pour les usages d’Internet listés ci-dessus.

#### 6. Enfants

KaraokeLink est une app tous publics. Elle ne collecte aucune information personnelle auprès de qui que ce soit, y compris des enfants. Les enregistrements réalisés avec l’app restent sur votre appareil ; ce sont les parents et tuteurs qui décident si des enregistrements d’enfants sont réalisés ou partagés.

#### 7. Contact

Pour toute question sur cette politique, ouvrez une issue sur [GitHub](https://github.com/saycodedevelop/FREEMIC/issues). Les issues sont publiques : merci de ne pas y publier d’informations personnelles.

#### 8. Modifications de cette politique

Lorsque les apps changent d’une manière qui affecte cette politique, celle-ci est mise à jour ici avec une nouvelle date d’entrée en vigueur. L’historique de chaque modification est public dans le dépôt du projet, et les apps renvoient toujours vers la version actuelle. Voir aussi les [Conditions d’utilisation](TERMS.md#fr).

---

<a id="de"></a>

## Deutsch

### KaraokeLink-Datenschutzerklärung

Gültig ab: 2026-12-04

KaraokeLink ist ein kostenloses Open-Source-Karaoke-System für Android, Windows und Webbrowser von saycode development. Diese Erklärung beschreibt, welche Informationen die Apps verarbeiten und wohin sie gelangen. Kurz gesagt: Es gibt keine Konten, keine Analysedienste, keine Werbung und kein Tracking, und nichts wird an die Entwickler gesendet.

#### 1. Was KaraokeLink nicht tut

- Du brauchst kein Konto und meldest dich nie an.
- Die Apps enthalten keine Dienste für Analyse, Werbung, Tracking oder Absturzberichte.
- Die Entwickler erhalten keine Daten von den Apps: kein Audio, keine Aufnahmen, keine Namen, keine Geräte-IDs und keine Nutzungsinformationen. KaraokeLink hat keinen eigenen Server und keine eigene Datenbank.

#### 2. Audio und Steuerung bleiben in deinem lokalen Netzwerk

- Mikrofon-Audio, Musik, Mixer-Einstellungen und Steuernachrichten gehen direkt zwischen deinen eigenen Geräten hin und her (dem Hauptgerät, den Telefonen, die als Mikrofone oder als Musik-Sender genutzt werden, und der Web-Mikrofon-Seite), über dein Wi-Fi oder lokales Netzwerk. Sie werden nicht ins Internet gesendet.
- Damit das Hauptgerät einen Sender anzeigen und sich merken kann, teilt der Sender ihm einen Anzeigenamen mit (standardmäßig den Gerätenamen des Telefons; du kannst ihn ändern) sowie eine zufällige Geräte-ID, die die App erstellt hat. Auch diese Informationen bleiben in deinem lokalen Netzwerk.
- Der Ton von Android-Handys mit App 0.9.1 oder neuer wird im Netzwerk verschlüsselt, mit einem neuen Schlüssel für jede Verbindung; den Ton des Web-Mikrofons verschlüsselt WebRTC. Steuernachrichten und der Ton älterer Apps werden nicht verschlüsselt, nutze also ein Netzwerk, dem du vertraust.

#### 3. Was ins Internet geht und warum

- **Update-Prüfung und Downloads (GitHub).** Die Windows- und Android-Apps fragen von Zeit zu Zeit bei GitHub Releases nach, ob es eine neuere Version gibt, und laden sie herunter, wenn du dich für ein Update entscheidest (`github.com`, `api.github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`). Diese Anfragen enthalten keine persönlichen Informationen, zeigen GitHub aber wie jede Internetanfrage deine IP-Adresse. Heruntergeladene Updates werden vor der Installation geprüft.
- **Die Web-Mikrofon-Seite (GitHub Pages).** Das Web-Mikrofon ist eine Seite unter `saycodedevelop.github.io/FREEMIC`. Dein Browser lädt die Seite, ihre Versionsnummer und ihre Änderungsliste von GitHub Pages, das wie jeder Webhoster deine IP-Adresse und Browser-Informationen erhält. Danach sendet die Seite Audio nur an deinen PC im lokalen Netzwerk.
- **Kopplung auf iPhone/Safari (ntfy.sh).** Wenn ein Browser den PC nicht direkt erreichen kann (iPhone/Safari blockieren das), tauschen die Web-Mikrofon-Seite und der PC eine kurze Kopplungsnachricht über das öffentliche Relay `ntfy.sh` aus. Die Nachricht ist Ende-zu-Ende-verschlüsselt, mit einem Schlüssel, der nur im QR-Code existiert, sodass das Relay sie weder lesen noch verändern kann. Das Relay sieht nur die verschlüsselten Daten, ihre Größe und ihren Zeitpunkt, Topic-Namen, die den Schlüssel nicht verraten, und die IP-Adressen der Geräte. Die Kopplung dauert ein paar Sekunden, und ntfy.sh speichert Nachrichten nur kurze Zeit. Audio läuft nie über das Relay. Solange das Hauptgerät auf dem PC läuft, bleibt es mit dem Relay verbunden, damit es auf solche Kopplungen antworten kann.
- **Mobiler Hotspot von Windows.** Wenn du das eingebaute Wi-Fi am PC einschaltest und Windows dafür seinen Mobilen Hotspot verwendet, können Telefone, die sich damit verbinden, auch die Internetverbindung des PCs nutzen. Dieser Datenverkehr gehört zu den Telefonen und wird von Windows abgewickelt; KaraokeLink liest ihn nicht. Nur du entscheidest, ob du das eingebaute Wi-Fi einschaltest. Das eingebaute Wi-Fi von Android und der Modus Wi-Fi Direct des PCs haben keinen Internetzugang.
- **Links, die du öffnest.** Links in den Apps (Projektseite, Downloads, Support, diese Richtlinien) öffnen sich in deinem Browser. Diese Websites haben eigene Datenschutzerklärungen.

#### 4. Was auf deinen Geräten gespeichert wird

Diese Informationen bleiben auf dem Gerät, auf dem sie entstehen, und werden nie an die Entwickler gesendet. Wenn du die App deinstallierst, ihre Daten löschst oder die Websitedaten in deinem Browser löschst, werden sie entfernt; Aufnahmen sind Dateien, die du selbst behältst oder löschst.

- **Einstellungen:** Sprache, Mixer- und Klangeinstellungen, gewählte Audiogeräte und auf dem PC Name, Passwort und Frequenzband des eingebauten Wi-Fi.
- **Gemerkte Geräte:** Das Hauptgerät merkt sich bis zu 64 Sender-Geräte: den Namen, den jedes gesendet hat oder den du ihm gegeben hast, und seine Kanaleinstellungen, abgelegt unter einem kurzen Hash der zufälligen ID des Geräts (die ID selbst wird nicht gespeichert).
- **Sender-Identität:** Ein Android-Telefon speichert seine eigene zufällige Geräte-ID und den Namen, den es als Sender verwendet.
- **Aufnahmen:** Wenn du auf Aufnehmen drückst, speichert das Hauptgerät den Mix als `.m4a`-Datei im Ordner `Music/KaraokeLink` (unter Android 9 und älter im eigenen Music-Ordner der App). Aufnahmen bleiben auf dem Gerät, bis du sie löschst, und verlassen es nur, wenn du sie teilst.
- **Web-Mikrofon:** Der lokale Speicher des Browsers bewahrt den Namen des Mikrofons, seine zufällige Geräte-ID und die gewählte Sprache auf, nur für diese Website.
- **Updates:** Heruntergeladene Update-Dateien werden nur bis zur Installation aufbewahrt.

#### 5. Berechtigungen und wozu sie nötig sind

- **Mikrofon:** um deine Stimme zu senden, wenn ein Telefon oder Browser als Mikrofon genutzt wird, und um unter Android Musik zu erfassen, die andere Apps abspielen. Audio geht nur an dein Hauptgerät.
- **Kamera (Android):** nur während du einen QR-Code scannst, um dich zu verbinden. Die Bilder werden auf dem Telefon ausgewertet und nie gespeichert oder irgendwohin gesendet.
- **Wi-Fi-Geräte in der Nähe (Android 13 und neuer) oder Standort (Android 12 und älter):** Android verlangt diese Berechtigung, um den eigenen Wi-Fi-Hotspot der App zu starten. KaraokeLink liest und speichert deinen Standort nicht.
- **Benachrichtigungen:** um die Benachrichtigung anzuzeigen, die Android verlangt, während das Mikrofon, das Senden von Musik oder das Hauptgerät im Hintergrund läuft.
- **Einwilligung zur Bildschirmaufnahme (Musik & Instrumente):** Android zeigt diese Anfrage, damit die App den Ton erfassen kann, den andere Apps abspielen. KaraokeLink nutzt nur den Ton; es nimmt das Bild auf deinem Bildschirm nie auf und sendet es nie.
- **Bluetooth (Geräte in der Nähe):** nur wenn du einen Bluetooth-Lautsprecher oder -Kopfhörer als Ausgabe wählst, um sie aufzulisten.
- **Apps installieren:** erlaubt dem eingebauten Updater, ein geprüftes, von GitHub heruntergeladenes Update an den Android-Installer zu übergeben. Du bestätigst jede Installation.
- **Netzwerkzugriff (ohne Nachfrage):** um deine Geräte zu finden und Audio über dein lokales Netzwerk zu senden, und für die oben genannten Internetnutzungen.

#### 6. Kinder

KaraokeLink ist eine App für alle Altersgruppen. Sie erhebt von niemandem persönliche Informationen, auch nicht von Kindern. Mit der App erstellte Aufnahmen bleiben auf deinem Gerät; Eltern und Erziehungsberechtigte entscheiden, ob Aufnahmen von Kindern gemacht oder geteilt werden.

#### 7. Kontakt

Wenn du Fragen zu dieser Erklärung hast, eröffne ein Issue auf [GitHub](https://github.com/saycodedevelop/FREEMIC/issues). Issues sind öffentlich, also veröffentliche dort bitte keine persönlichen Informationen.

#### 8. Änderungen dieser Erklärung

Wenn sich die Apps so ändern, dass diese Erklärung davon betroffen ist, wird sie hier mit einem neuen Gültigkeitsdatum aktualisiert. Der Verlauf aller Änderungen ist im Projekt-Repository öffentlich, und die Apps verlinken immer auf die aktuelle Version. Siehe auch die [Nutzungsbedingungen](TERMS.md#de).

---

<a id="hi"></a>

## हिन्दी

### KaraokeLink गोपनीयता नीति

प्रभावी तिथि: 2026-12-04

KaraokeLink, Android, Windows और वेब ब्राउज़र के लिए एक मुफ़्त, ओपन-सोर्स कराओके सिस्टम है, जिसे saycode development ने बनाया है। यह नीति बताती है कि ऐप्स कौन-सी जानकारी संभालते हैं और वह कहाँ जाती है। संक्षेप में: कोई खाता नहीं, कोई एनालिटिक्स नहीं, कोई विज्ञापन नहीं और कोई ट्रैकिंग नहीं, और डेवलपर्स को कुछ भी नहीं भेजा जाता।

#### 1. KaraokeLink क्या नहीं करता

- आपको किसी खाते की ज़रूरत नहीं है, और आप कभी साइन इन नहीं करते।
- ऐप्स में कोई एनालिटिक्स, विज्ञापन, ट्रैकिंग या क्रैश-रिपोर्टिंग सेवा नहीं है।
- डेवलपर्स को ऐप्स से कोई डेटा नहीं मिलता: न ऑडियो, न रिकॉर्डिंग, न नाम, न डिवाइस ID और न उपयोग संबंधी जानकारी। KaraokeLink का अपना कोई सर्वर या डेटाबेस नहीं है।

#### 2. ऑडियो और कंट्रोल आपके लोकल नेटवर्क पर ही रहते हैं

- माइक्रोफ़ोन ऑडियो, संगीत, मिक्सर सेटिंग्स और कंट्रोल संदेश आपके Wi-Fi या लोकल नेटवर्क के ज़रिए सीधे आपके अपने डिवाइसों (मुख्य डिवाइस, माइक्रोफ़ोन या संगीत भेजने के लिए इस्तेमाल किए जा रहे फ़ोन, और वेब माइक पेज) के बीच जाते हैं। इन्हें इंटरनेट पर नहीं भेजा जाता।
- मुख्य डिवाइस किसी भेजने वाले डिवाइस को दिखा सके और याद रख सके, इसके लिए भेजने वाला डिवाइस उसे एक डिस्प्ले नाम (डिफ़ॉल्ट रूप से फ़ोन का डिवाइस नाम; आप इसे बदल सकते हैं) और ऐप द्वारा बनाया गया एक रैंडम डिवाइस ID बताता है। यह जानकारी भी आपके लोकल नेटवर्क पर ही रहती है।
- ऐप 0.9.1 या नए वाले Android फ़ोन की आवाज़ नेटवर्क पर एन्क्रिप्टेड रहती है, हर कनेक्शन के लिए नई कुंजी के साथ; वेब माइक की आवाज़ WebRTC से एन्क्रिप्ट होती है। कंट्रोल संदेश और पुराने ऐप की आवाज़ एन्क्रिप्ट नहीं होती, इसलिए ऐसे नेटवर्क का इस्तेमाल करें जिस पर आपको भरोसा हो।

#### 3. इंटरनेट पर क्या जाता है, और क्यों

- **अपडेट की जाँच और डाउनलोड (GitHub)।** Windows और Android ऐप्स समय-समय पर GitHub Releases से पूछते हैं कि क्या कोई नया वर्शन उपलब्ध है, और जब आप अपडेट करना चुनते हैं तो उसे डाउनलोड करते हैं (`github.com`, `api.github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`)। इन अनुरोधों में कोई व्यक्तिगत जानकारी नहीं होती, लेकिन हर इंटरनेट अनुरोध की तरह ये GitHub को आपका IP पता दिखाते हैं। डाउनलोड किए गए अपडेट इंस्टॉल होने से पहले जाँचे जाते हैं।
- **वेब माइक पेज (GitHub Pages)।** वेब माइक `saycodedevelop.github.io/FREEMIC` पर स्थित एक पेज है। आपका ब्राउज़र यह पेज, इसका वर्शन नंबर और इसकी बदलावों की सूची GitHub Pages से लोड करता है, जो किसी भी वेब होस्ट की तरह आपका IP पता और ब्राउज़र की जानकारी प्राप्त करता है। इसके बाद पेज ऑडियो केवल लोकल नेटवर्क पर आपके PC को भेजता है।
- **iPhone/Safari पर पेयरिंग (ntfy.sh)।** जब कोई ब्राउज़र PC तक सीधे नहीं पहुँच पाता (iPhone/Safari इसे ब्लॉक करते हैं), तो वेब माइक पेज और PC सार्वजनिक रिले `ntfy.sh` के ज़रिए एक छोटा पेयरिंग संदेश आदान-प्रदान करते हैं। यह संदेश ऐसी कुंजी से एंड-टू-एंड एन्क्रिप्ट किया जाता है जो केवल QR कोड में मौजूद होती है, इसलिए रिले इसे न पढ़ सकता है और न बदल सकता है। रिले को केवल एन्क्रिप्टेड डेटा, उसका आकार और समय, ऐसे टॉपिक नाम जो कुंजी को उजागर नहीं करते, और डिवाइसों के IP पते दिखाई देते हैं। पेयरिंग में कुछ सेकंड लगते हैं और ntfy.sh संदेशों को केवल थोड़े समय के लिए रखता है। ऑडियो कभी भी रिले से होकर नहीं गुज़रता। जब तक PC पर मुख्य डिवाइस चल रहा होता है, वह रिले से जुड़ा रहता है ताकि ऐसी पेयरिंग का जवाब दे सके।
- **Windows मोबाइल हॉटस्पॉट।** यदि आप PC पर बिल्ट-इन Wi-Fi चालू करते हैं और Windows अपने मोबाइल हॉटस्पॉट का उपयोग करता है, तो उससे जुड़ने वाले फ़ोन PC के इंटरनेट कनेक्शन का भी उपयोग कर सकते हैं। वह ट्रैफ़िक फ़ोनों का होता है और उसे Windows संभालता है; KaraokeLink उसे नहीं पढ़ता। बिल्ट-इन Wi-Fi चालू करना है या नहीं, यह केवल आप तय करते हैं। Android के बिल्ट-इन Wi-Fi और PC के Wi-Fi Direct मोड में इंटरनेट एक्सेस नहीं होता।
- **आपके द्वारा खोले गए लिंक।** ऐप्स में मौजूद लिंक (प्रोजेक्ट पेज, डाउनलोड, सहायता, ये नीतियाँ) आपके ब्राउज़र में खुलते हैं। उन वेबसाइटों की अपनी गोपनीयता नीतियाँ होती हैं।

#### 4. आपके डिवाइसों पर क्या सेव होता है

यह जानकारी उसी डिवाइस पर रहती है जहाँ यह बनाई जाती है और कभी भी डेवलपर्स को नहीं भेजी जाती। ऐप को अनइंस्टॉल करने, उसका डेटा साफ़ करने या अपने ब्राउज़र में वेबसाइट डेटा साफ़ करने से यह हट जाती है; रिकॉर्डिंग ऐसी फ़ाइलें हैं जिन्हें आप खुद रखते या डिलीट करते हैं।

- **सेटिंग्स:** भाषा, मिक्सर और साउंड सेटिंग्स, चुने गए ऑडियो डिवाइस और, PC पर, बिल्ट-इन Wi-Fi का नाम, पासवर्ड और बैंड।
- **याद रखे गए डिवाइस:** मुख्य डिवाइस अधिकतम 64 भेजने वाले डिवाइसों को याद रखता है: हर डिवाइस द्वारा भेजा गया या आपके द्वारा दिया गया नाम, और उसकी चैनल सेटिंग्स, जो डिवाइस के रैंडम ID के एक छोटे हैश के तहत सहेजी जाती हैं (ID खुद नहीं रखा जाता)।
- **भेजने वाले डिवाइस की पहचान:** Android फ़ोन अपना रैंडम डिवाइस ID और वह नाम रखता है जिसका उपयोग वह भेजने वाले डिवाइस के रूप में करता है।
- **रिकॉर्डिंग:** जब आप रिकॉर्ड दबाते हैं, तो मुख्य डिवाइस मिक्स को `Music/KaraokeLink` फ़ोल्डर में `.m4a` फ़ाइल के रूप में सेव करता है (Android 9 और पुराने वर्शन पर, ऐप के अपने Music फ़ोल्डर में)। रिकॉर्डिंग तब तक डिवाइस पर रहती हैं जब तक आप उन्हें डिलीट नहीं करते, और डिवाइस से बाहर तभी जाती हैं जब आप उन्हें शेयर करते हैं।
- **वेब माइक:** ब्राउज़र का लोकल स्टोरेज केवल इसी वेबसाइट के लिए माइक का नाम, उसका रैंडम डिवाइस ID और चुनी गई भाषा रखता है।
- **अपडेट:** डाउनलोड की गई अपडेट फ़ाइलें केवल इंस्टॉल होने तक रखी जाती हैं।

#### 5. अनुमतियाँ और उनकी ज़रूरत क्यों है

- **माइक्रोफ़ोन:** जब फ़ोन या ब्राउज़र को माइक्रोफ़ोन के रूप में इस्तेमाल किया जाता है तब आपकी आवाज़ भेजने के लिए, और Android पर दूसरे ऐप्स द्वारा चलाया जा रहा संगीत कैप्चर करने के लिए। ऑडियो केवल आपके मुख्य डिवाइस पर जाता है।
- **कैमरा (Android):** केवल तब, जब आप कनेक्ट करने के लिए QR कोड स्कैन करते हैं। तस्वीरें फ़ोन पर ही डिकोड की जाती हैं और न कभी सेव की जाती हैं, न कहीं भेजी जाती हैं।
- **आस-पास के Wi-Fi डिवाइस (Android 13 और नए) या लोकेशन (Android 12 और पुराने):** ऐप का अपना Wi-Fi हॉटस्पॉट शुरू करने के लिए Android को यह अनुमति चाहिए। KaraokeLink आपकी लोकेशन न पढ़ता है और न सेव करता है।
- **सूचनाएँ:** वह सूचना दिखाने के लिए जो Android को तब ज़रूरी होती है जब माइक्रोफ़ोन, संगीत भेजना या मुख्य डिवाइस बैकग्राउंड में चल रहा हो।
- **स्क्रीन कैप्चर की सहमति (संगीत और वाद्य):** Android यह अनुरोध इसलिए दिखाता है ताकि ऐप दूसरे ऐप्स द्वारा चलाई जा रही ध्वनि कैप्चर कर सके। KaraokeLink केवल ध्वनि का उपयोग करता है; यह आपकी स्क्रीन की तस्वीर को कभी न रिकॉर्ड करता है, न भेजता है।
- **Bluetooth (आस-पास के डिवाइस):** केवल तब, जब आप आउटपुट के रूप में Bluetooth स्पीकर या हेडफ़ोन चुनते हैं, उनकी सूची दिखाने के लिए।
- **ऐप्स इंस्टॉल करना:** इन-ऐप अपडेटर को GitHub से डाउनलोड किया गया सत्यापित अपडेट Android के इंस्टॉलर को सौंपने देता है। हर इंस्टॉलेशन की पुष्टि आप करते हैं।
- **नेटवर्क एक्सेस (बिना पूछे):** आपके डिवाइस ढूँढने और आपके लोकल नेटवर्क पर ऑडियो भेजने के लिए, और ऊपर बताए गए इंटरनेट उपयोगों के लिए।

#### 6. बच्चे

KaraokeLink सामान्य दर्शकों के लिए बना ऐप है। यह बच्चों सहित किसी से भी व्यक्तिगत जानकारी एकत्र नहीं करता। ऐप से बनाई गई रिकॉर्डिंग आपके डिवाइस पर रहती हैं; बच्चों की रिकॉर्डिंग बनाई या शेयर की जाएँ या नहीं, यह माता-पिता और अभिभावक तय करते हैं।

#### 7. संपर्क

इस नीति के बारे में प्रश्नों के लिए, [GitHub](https://github.com/saycodedevelop/FREEMIC/issues) पर एक issue खोलें। Issues सार्वजनिक होते हैं, इसलिए कृपया वहाँ व्यक्तिगत जानकारी पोस्ट न करें।

#### 8. इस नीति में बदलाव

जब ऐप्स में ऐसा बदलाव होगा जो इस नीति को प्रभावित करता है, तो इसे यहाँ नई प्रभावी तिथि के साथ अपडेट किया जाएगा। हर बदलाव का इतिहास प्रोजेक्ट रिपॉज़िटरी में सार्वजनिक है, और ऐप्स हमेशा मौजूदा वर्शन से लिंक करते हैं। [उपयोग की शर्तें](TERMS.md#hi) भी देखें।

---

<a id="ar"></a>

## العربية

### سياسة خصوصية KaraokeLink

تاريخ السريان: 2026-12-04

يُعدّ KaraokeLink نظام كاريوكي مجانيًا ومفتوح المصدر لأنظمة Android وWindows ولمتصفحات الويب، من تطوير saycode development. توضّح هذه السياسة المعلومات التي تتعامل معها التطبيقات والوجهة التي تذهب إليها. باختصار: لا حسابات، ولا تحليلات، ولا إعلانات، ولا تتبّع، ولا يُرسَل أي شيء إلى المطوّرين.

#### 1. ما لا يفعله KaraokeLink

- لا تحتاج إلى حساب، ولا تسجّل الدخول أبدًا.
- لا تحتوي التطبيقات على أي خدمات للتحليلات أو الإعلانات أو التتبّع أو الإبلاغ عن الأعطال.
- لا يتلقى المطوّرون أي بيانات من التطبيقات: لا صوت ولا تسجيلات ولا أسماء ولا معرّفات أجهزة ولا معلومات استخدام. وليس لدى KaraokeLink خادم أو قاعدة بيانات خاصة به.

#### 2. الصوت والتحكم يبقيان على شبكتك المحلية

- ينتقل صوت الميكروفون والموسيقى وإعدادات المازج ورسائل التحكم مباشرةً بين أجهزتك أنت (الجهاز الرئيسي، والهواتف المستخدمة كميكروفونات أو كأجهزة إرسال للموسيقى، وصفحة ميكروفون الويب) عبر شبكة Wi-Fi أو شبكتك المحلية. ولا تُرسَل إلى الإنترنت.
- لكي يتمكن الجهاز الرئيسي من عرض جهاز الإرسال وتذكّره، يُبلغه جهاز الإرسال باسم عرض (افتراضيًا اسم جهاز الهاتف، ويمكنك تغييره) وبمعرّف جهاز عشوائي أنشأه التطبيق. وتبقى هذه المعلومات أيضًا على شبكتك المحلية.
- يُشفَّر الصوت القادم من هواتف Android التي تعمل بالتطبيق ⁦0.9.1⁩ أو أحدث أثناء انتقاله عبر الشبكة، بمفتاح جديد لكل اتصال؛ أما صوت ميكروفون الويب فيشفّره WebRTC. لا تُشفَّر رسائل التحكم ولا الصوت القادم من التطبيقات القديمة، لذا استخدم شبكة تثق بها.

#### 3. ما يذهب إلى الإنترنت، ولماذا

- **التحقق من التحديثات وتنزيلها (GitHub).** يسأل تطبيقا Windows وAndroid خدمة GitHub Releases من حين لآخر عمّا إذا كان هناك إصدار أحدث، ويُنزّلانه عندما تختار التحديث (`github.com`، `api.github.com`، `objects.githubusercontent.com`، `release-assets.githubusercontent.com`). لا تحتوي هذه الطلبات على أي معلومات شخصية، لكنها، مثل أي طلب عبر الإنترنت، تكشف عنوان IP الخاص بك لـ GitHub. ويُتحقَّق من التحديثات التي تم تنزيلها قبل تثبيتها.
- **صفحة ميكروفون الويب (GitHub Pages).** ميكروفون الويب صفحة على `saycodedevelop.github.io/FREEMIC`. يحمّل متصفحك الصفحة ورقم إصدارها وقائمة تغييراتها من خدمة GitHub Pages، التي تتلقى عنوان IP الخاص بك ومعلومات متصفحك مثل أي مستضيف ويب. وبعد ذلك لا ترسل الصفحة الصوت إلا إلى جهاز PC الخاص بك على الشبكة المحلية.
- **الاقتران على iPhone/Safari (ntfy.sh).** عندما يتعذّر على المتصفح الوصول إلى جهاز PC مباشرةً (إذ يحظر iPhone/Safari ذلك)، تتبادل صفحة ميكروفون الويب وجهاز PC رسالة اقتران قصيرة عبر خادم الترحيل العام `ntfy.sh`. تُشفَّر الرسالة تشفيرًا تامًّا بين الطرفين بمفتاح لا يوجد إلا في رمز QR، لذا لا يستطيع خادم الترحيل قراءتها أو تغييرها. ولا يرى خادم الترحيل سوى البيانات المشفّرة وحجمها وتوقيتها، وأسماء مواضيع (topics) لا تكشف المفتاح، وعناوين IP للأجهزة. يستغرق الاقتران بضع ثوانٍ، ولا يحتفظ ntfy.sh بالرسائل إلا لفترة قصيرة. ولا يمر الصوت عبر خادم الترحيل أبدًا. وطوال تشغيل الجهاز الرئيسي على جهاز PC، يبقى متصلًا بخادم الترحيل حتى يتمكن من الرد على عمليات الاقتران هذه.
- **نقطة الاتصال المحمولة (Mobile hotspot) في Windows.** إذا شغّلت Wi-Fi المدمج على جهاز PC واستخدم Windows ميزة Mobile hotspot، فبإمكان الهواتف التي تنضم إليها أيضًا استخدام اتصال جهاز PC بالإنترنت. حركة البيانات هذه تخص الهواتف ويتولاها Windows؛ ولا يقرؤها KaraokeLink. وأنت وحدك من يقرر تشغيل Wi-Fi المدمج أو عدم تشغيله. ولا يوفّر Wi-Fi المدمج في Android ولا وضع Wi-Fi Direct على جهاز PC أي وصول إلى الإنترنت.
- **الروابط التي تفتحها.** تُفتح الروابط الموجودة في التطبيقات (صفحة المشروع، والتنزيلات، والدعم، وهذه السياسات) في متصفحك. ولتلك المواقع سياسات خصوصية خاصة بها.

#### 4. ما يُخزَّن على أجهزتك

تبقى هذه المعلومات على الجهاز الذي تُنشأ عليه ولا تُرسَل أبدًا إلى المطوّرين. وتؤدي إزالة تثبيت التطبيق أو مسح بياناته أو مسح بيانات الموقع في متصفحك إلى حذفها؛ أما التسجيلات فهي ملفات تحتفظ بها أو تحذفها بنفسك.

- **الإعدادات:** اللغة، وإعدادات المازج والصوت، وأجهزة الصوت المختارة، وعلى جهاز PC: اسم Wi-Fi المدمج وكلمة مروره ونطاقه الترددي.
- **الأجهزة المحفوظة:** يتذكّر الجهاز الرئيسي ما يصل إلى 64 جهاز إرسال: الاسم الذي أرسله كل جهاز أو الذي أعطيته إياه، وإعدادات قناته، محفوظةً تحت قيمة تجزئة (hash) قصيرة للمعرّف العشوائي للجهاز (لا يُحتفَظ بالمعرّف نفسه).
- **هوية جهاز الإرسال:** يحتفظ هاتف Android بمعرّف جهازه العشوائي وبالاسم الذي يستخدمه بوصفه جهاز إرسال.
- **التسجيلات:** عندما تضغط «تسجيل»، يحفظ الجهاز الرئيسي المزيج الصوتي في ملف `.m4a` داخل المجلد `Music/KaraokeLink` (على Android 9 والإصدارات الأقدم، في مجلد Music الخاص بالتطبيق). تبقى التسجيلات على الجهاز حتى تحذفها، ولا تغادره إلا إذا شاركتها.
- **ميكروفون الويب:** يحتفظ التخزين المحلي (local storage) في المتصفح باسم الميكروفون ومعرّف جهازه العشوائي واللغة المختارة، لهذا الموقع فقط.
- **التحديثات:** لا يُحتفَظ بملفات التحديث التي تم تنزيلها إلا إلى أن تُثبَّت.

#### 5. الأذونات وسبب الحاجة إليها

- **الميكروفون:** لإرسال صوتك عند استخدام هاتف أو متصفح كميكروفون، ولالتقاط الموسيقى التي تشغّلها التطبيقات الأخرى على Android. ولا يذهب الصوت إلا إلى جهازك الرئيسي.
- **الكاميرا (Android):** فقط أثناء مسح رمز QR للاتصال. يُفكّ ترميز الصور على الهاتف، ولا تُحفَظ ولا تُرسَل إلى أي مكان أبدًا.
- **أجهزة Wi-Fi المجاورة (Android 13 والأحدث) أو الموقع (Android 12 والأقدم):** يتطلب Android هذا الإذن لتشغيل نقطة اتصال Wi-Fi الخاصة بالتطبيق. ولا يقرأ KaraokeLink موقعك ولا يخزّنه.
- **الإشعارات:** لعرض الإشعار الذي يتطلبه Android أثناء عمل الميكروفون أو إرسال الموسيقى أو الجهاز الرئيسي في الخلفية.
- **الموافقة على التقاط الشاشة (الموسيقى والآلات):** يعرض Android هذا الطلب حتى يتمكن التطبيق من التقاط الصوت الذي تشغّله التطبيقات الأخرى. يستخدم KaraokeLink الصوت فقط؛ ولا يسجّل أبدًا الصورة المعروضة على شاشتك ولا يرسلها.
- **Bluetooth (الأجهزة المجاورة):** فقط عندما تختار مكبّر صوت أو سماعات Bluetooth مخرجًا للصوت، لعرض قائمتها.
- **تثبيت التطبيقات:** يتيح لأداة التحديث داخل التطبيق تسليم تحديث تم التحقق منه ونُزِّل من GitHub إلى أداة التثبيت في Android. وأنت من يؤكد كل عملية تثبيت.
- **الوصول إلى الشبكة (دون مطالبة):** للعثور على أجهزتك وإرسال الصوت عبر شبكتك المحلية، ولاستخدامات الإنترنت المذكورة أعلاه.

#### 6. الأطفال

يُعدّ KaraokeLink تطبيقًا موجّهًا للجمهور العام. ولا يجمع معلومات شخصية من أي أحد، بمن في ذلك الأطفال. تبقى التسجيلات التي تُجرى بالتطبيق على جهازك؛ ويقرر الآباء والأوصياء ما إذا كانت تُجرى تسجيلات للأطفال أو تُشارَك.

#### 7. التواصل

للاستفسار عن هذه السياسة، افتح بلاغًا (issue) على [GitHub](https://github.com/saycodedevelop/FREEMIC/issues). البلاغات علنية، لذا يُرجى عدم نشر معلومات شخصية فيها.

#### 8. التغييرات على هذه السياسة

عندما تتغير التطبيقات بطريقة تؤثر في هذه السياسة، ستُحدَّث هنا مع تاريخ سريان جديد. وسجلّ كل تغيير متاح للعامة في مستودع المشروع، وتشير روابط التطبيقات دائمًا إلى الإصدار الحالي. راجع أيضًا [شروط الاستخدام](TERMS.md#ar).
