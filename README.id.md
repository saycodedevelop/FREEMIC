# KaraokeLink

🌐 [ไทย](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [Tiếng Việt](README.vi.md) · **[Bahasa Indonesia](README.id.md)**

Jadikan ponsel mikrofon nirkabel dan putar karaoke di ponsel lain melalui Wi-Fi yang sama. Satu pemutar mendukung **hingga 8 mikrofon sekaligus**. Pasang APK yang sama pada semua ponsel. Memerlukan Android 9 atau lebih baru.

**[Unduh rilis terbaru](https://github.com/saycodedevelop/FREEMIC/releases/latest)** · [Catatan perubahan multibahasa](CHANGELOG.md)

| Untuk | Unduh / buka |
|---|---|
| 📱 Ponsel Android (pemutar + mikrofon) | [APK](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 💻 PC Windows (mikrofon ke speaker PC) | [Pemasang atau EXE](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 🎤 Mikrofon web (tanpa instal) | [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/) · Pindai QR dari aplikasi PC |

Hingga **8 mikrofon** sekaligus per pemutar · aplikasi memiliki **Panduan · Tentang · Riwayat versi**

## Tampilan

![Pilih pemutar atau mikrofon](docs/screenshots/home.png)

[Mikrofon](docs/screenshots/microphone.png) · [Mixer](docs/screenshots/mixer.png) · [Panduan](docs/screenshots/getting-started.png)

Pratinjau dirender di Android dengan status simulasi dan teks Thai. [Panduan pengguna (Thai)](docs/USER_GUIDE.md).

## Mulai

1. Pasang APK pada pemutar dan setiap mikrofon; hubungkan semuanya ke Wi-Fi yang sama.
2. Pada ponsel yang tersambung ke speaker, pilih **Buka pemutar musik**, lalu cari lagu atau tempel tautan HTTPS.
3. Pada setiap ponsel untuk bernyanyi, pilih **Gunakan ponsel ini sebagai mikrofon**, izinkan akses mikrofon/notifikasi, lalu pilih pemutar yang sama.

Panduan awal dapat dilewati dan dibuka lagi melalui tombol **?** di setiap layar.

---

_Ketuk topik di bawah untuk membuka detail._

<details>
<summary><b>Temukan pemutar dan hubungkan mikrofon</b></summary>

Pencarian memakai Android NSD/mDNS bersama siaran UDP dan mengonfirmasi pemutar lewat probe unicast. Hasil menampilkan merek/model dan IP. Mikrofon yang terhubung ditampilkan sebagai jumlah dari 8 (misalnya **2/8**); menghentikan satu tidak memutus yang lain. Batas ini mencegah Wi-Fi padat: tiap mikrofon memakai sekitar 1 Mbps, jadi dekatlah ke router atau gunakan 5 GHz saat banyak yang bernyanyi.

Jika pemutar tidak ditemukan, ketuk status pemutar untuk melihat IP, lalu pilih **Hubungkan lewat IP** pada mikrofon. Wi-Fi tamu, isolasi AP/klien, beberapa hotspot, dan VPN dapat memblokir komunikasi. Jaringan harus mengizinkan perangkat saling mengakses.

</details>

<details>
<summary><b>Bernyanyi saat layar mikrofon mati</b></summary>

Mikrofon yang terhubung tetap mengirim audio saat layar mati atau aplikasi lain dibuka. Hentikan lewat notifikasi atau tombol **Hentikan mikrofon** di aplikasi. Perekaman tidak dimulai ulang otomatis setelah ponsel dimulai ulang atau proses dihentikan.

Pemutar mempertahankan audio dan koneksi mikrofon di latar belakang; musik dari beberapa situs dapat dijeda sesuai kebijakan situs.

</details>

<details>
<summary><b>Suara dan jaringan</b></summary>

- Setiap mikrofon memiliki gain dan efek. Noise gate mati secara bawaan dan dapat diaktifkan di pengaturan lanjutan.
- Ada pengurutan ulang paket, buffer adaptif, pelemahan suara saat paket hilang sesaat, dan kompensasi pergeseran clock.
- Gunakan speaker kabel atau USB untuk bernyanyi langsung. Bluetooth menambah jeda sesuai perangkat dan dapat tersendat.
- Volume musik HTML5 hanya dapat diatur pada situs yang mendukungnya. Android mencampur musik dan audio mikrofon.
- RTT dan antrean tidak mengukur jeda dari mulut ke speaker. Penambahan jeda tidak menghilangkan jeda Bluetooth.
- Audio mikrofon di LAN saat ini belum dienkripsi; gunakan jaringan tepercaya.

</details>

<details>
<summary><b>Bahasa</b></summary>

Tersedia bahasa Thai, Inggris, Mandarin Sederhana, Vietnam, dan Indonesia. Aplikasi mengikuti bahasa ponsel dengan bahasa Inggris sebagai cadangan. Pilih **Bahasa** di beranda atau gunakan pengaturan bahasa aplikasi Android 13 ke atas. Ubah bahasa sebelum memulai sesi. Catatan rilis mencakup kelima bahasa.

</details>

<details>
<summary><b>Hotspot pemutar dan latensi rendah</b></summary>

Pada pemutar, buka **Pengaturan suara → Hotspot Wi-Fi pemutar → Buat Wi-Fi dari pemutar**. Berikan izin lalu hubungkan setiap mikrofon ke nama Wi-Fi dan kata sandi yang ditampilkan. Kembali ke aplikasi mikrofon dan pilih pemutar. Didukung hingga 8 mikrofon; hotspot ponsel mungkin membatasi jumlah perangkat. Layanan pemutar mempertahankan hotspot saat Activity dibuat ulang dan melepasnya saat sesi pemutar dihentikan.

Hotspot lokal tidak berbagi Internet; musik daring mungkin memerlukan data seluler dan beberapa ponsel memutus Wi-Fi sebelumnya. Gunakan pengaturan hotspot sistem untuk berbagi Internet atau memilih 5 GHz.

**Mode latensi rendah** aktif secara bawaan. Buffer penerima awal berkurang dari 30 menjadi 15 ms dan buffer keluaran dari empat menjadi dua burst; buffer tetap menyesuaikan jitter dan ukuran callback. Angka ini bukan hasil pengukuran jeda mulut ke speaker. Matikan mode jika suara berderak atau terputus. Saat membandingkan, atur tambahan jeda ke 0 dan matikan echo/reverb mikrofon. Hotspot dapat mengurangi variasi jaringan tetapi tidak menghilangkan jeda perangkat keras audio.

[Panduan pengujian jeda (Thai)](docs/LATENCY.md)

Saat hotspot siap, layar menampilkan **kode QR Wi-Fi**. Pada setiap mikrofon, buka pengaturan Wi-Fi, pindai kode pada pemutar, konfirmasi koneksi, lalu kembali ke KaraokeLink dan pilih pemutar. Kode dibuat secara lokal dan diperbarui mengikuti informasi hotspot. Aplikasi tidak memerlukan izin kamera.

</details>

<details>
<summary><b>Layar penuh, kunci sentuhan, dan pemutar saat layar mati</b></summary>

Ketuk **Layar penuh** di kanan bawah bingkai web untuk memperbesar halaman tanpa memuat ulang. Tombol layar penuh video di halaman juga didukung. Kembali memulihkan tampilan tanpa memutus mikrofon.

**Kunci sentuhan** menampilkan lapisan hitam pencegah sentuhan tidak sengaja. Ketukan singkat dan Kembali tidak menutupnya; tahan **Tahan untuk membuka**. Tombol daya tetap dapat mematikan layar.

Layanan pemutar latar depan mempertahankan audio mikrofon, jaringan, dan hotspot saat layar mati, berpindah aplikasi, atau Activity dibuat ulang. Hentikan lewat notifikasi **Hentikan pemutar** atau konfirmasi kembali ke beranda aplikasi. Beberapa situs menjeda musik di latar belakang/saat layar mati; kunci sentuhan menjaga halaman di latar depan. Musik web tidak dijamin berlanjut setelah Activity dihancurkan. Sesi tidak dimulai ulang otomatis setelah proses dihentikan atau ponsel dimulai ulang.

</details>

<details>
<summary><b>Windows PC Host</b></summary>

Tersedia [host Windows PC](desktop/README.md) untuk hingga 8 mikrofon (Android dan web digabung). Setelah push ke main, CI membangun dan menguji kedua platform; jika berhasil, satu GitHub Release menyediakan APK, EXE Windows x64, pemasang, dan SHA256SUMS.txt dengan nomor versi yang sama.

Mikrofon web: pindai QR PC, ketuk Mulai dan izinkan mikrofon, tanpa memasang aplikasi. Internet untuk membuka halaman dan memasangkan; audio langsung melalui LAN. Ponsel dan PC harus memakai router yang sama; biarkan halaman di depan. Web dan Android berbagi 8 slot yang sama. Pemasangan berjalan langsung antara halaman GitHub Pages dan PC melalui LAN tanpa basis data milik kami. iPhone/Safari tidak dapat memanggil PC di LAN dari halaman HTTPS, jadi dipasangkan lewat relay publik ntfy.sh dengan enkripsi ujung ke ujung memakai kunci di QR (relay hanya melihat data yang tidak terbaca); ini perlu internet beberapa detik dan audio tetap di LAN. Panel PC berukuran tetap menampilkan meter, QR dan opsi tutup/perkecil ke tray; klik ikon untuk memulihkan atau pilih Keluar.

</details>

<details>
<summary><b>Instalasi dan pengembangan</b></summary>

Berkas resmi adalah `KaraokeLink-<version>.apk` yang ditandatangani dengan kunci rilis tetap, beserta `SHA256SUMS.txt`. Versi pratinjau lama memakai kunci berbeda sehingga perlu dihapus sekali; rilis resmi berikutnya dapat diperbarui langsung.

Gunakan JDK 17 atau 21, Android SDK 35, NDK 27.0.12077973, dan CMake 3.22.1. Atur `JAVA_HOME` dan `ANDROID_HOME`, lalu jalankan:

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
```

APK debug: `app/build/outputs/apk/debug/app-debug.apk`.

[Arsitektur (Thai/Inggris)](docs/ARCHITECTURE.md) · [Protokol LAN (Thai)](docs/PROTOCOL.md) · [Pengujian perangkat (Thai/Inggris)](docs/TESTING.md) · [Proses rilis (Inggris)](docs/RELEASING.md)

</details>
