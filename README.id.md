# KaraokeLink

🌐 [ไทย](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [Tiếng Việt](README.vi.md) · **[Bahasa Indonesia](README.id.md)**

[![Build](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml/badge.svg)](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml)
[![Release](https://img.shields.io/github/v/release/saycodedevelop/FREEMIC)](https://github.com/saycodedevelop/FREEMIC/releases/latest)

Ubah ponsel menjadi mikrofon karaoke nirkabel untuk bernyanyi di rumah atau saat pesta.
Satu ponsel Android atau PC Windows memutar musik ke speaker, dan hingga **8 ponsel** bisa bernyanyi bersamaan lewat Wi-Fi yang sama.
Tanpa akun dan tanpa server milik kami: suara mikrofon tetap di jaringan lokal Anda.

Dikembangkan oleh **saycode development**

**[Unduh rilis terbaru](https://github.com/saycodedevelop/FREEMIC/releases/latest)** · [Riwayat versi](CHANGELOG.md)

| Untuk | Unduh / buka |
|---|---|
| 📱 Ponsel Android 9+ (pemutar dan mikrofon) | `KaraokeLink-<version>.apk` dari [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 💻 PC Windows x64 (pemutar) | Pemasang `…-windows-x64-setup.exe` atau `…-windows-x64.exe` portabel dari [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 🎤 Mikrofon web untuk iPhone atau Android (tanpa instalasi, bersama PC) | [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/) · buka dengan memindai kode QR di aplikasi PC |

## Tangkapan layar

<table><tr>
<td><img src="docs/screenshots/home.png" width="185" alt="Pilih pemutar atau mikrofon"></td>
<td><img src="docs/screenshots/microphone.png" width="185" alt="Layar mikrofon saat terhubung"></td>
<td><img src="docs/screenshots/mixer.png" width="185" alt="Mixer audio"></td>
<td><img src="docs/screenshots/getting-started.png" width="185" alt="Panduan mulai tiga langkah"></td>
</tr></table>

Layar aplikasi Android dengan data contoh dan antarmuka bahasa Thai.

## Mulai

**1. Ponsel Android sebagai pemutar + ponsel Android sebagai mikrofon**

1. Pasang APK yang sama di setiap ponsel dan sambungkan semuanya ke Wi-Fi yang sama.
2. Di ponsel yang tersambung ke speaker, ketuk **Buka pemutar musik**, cari lagu (atau tempel tautan HTTPS), lalu tekan putar pada video.
3. Di ponsel setiap penyanyi, ketuk **Gunakan ponsel ini sebagai mikrofon**, izinkan mikrofon dan notifikasi, pilih pemutar, lalu tunggu **Mikrofon siap**.

**2. PC Windows sebagai pemutar + ponsel sebagai mikrofon**

1. Pasang dan buka KaraokeLink di PC; Host berjalan sendiri. Saat Windows Firewall bertanya, izinkan di jaringan Pribadi (Private).
2. Ponsel Android dengan aplikasi: ketuk **Gunakan ponsel ini sebagai mikrofon** lalu pilih **KaraokeLink PC**.
3. Ponsel tanpa aplikasi (iPhone atau Android): pindai kode QR di layar PC untuk membuka mikrofon web.
4. Putar musik di PC dari aplikasi atau browser apa pun (YouTube, Spotify, dll.). Windows mencampurnya dengan mikrofon.

**3. Mikrofon web di iPhone atau Android (perlu aplikasi PC)**

1. Sambungkan ponsel ke Wi-Fi yang sama dengan PC lalu pindai kode QR PC (Kamera di iPhone, Chrome di Android).
2. Ketuk **Mulai mikrofon** dan izinkan mikrofon (di Chrome Android, izinkan juga akses Jaringan lokal).
3. Biarkan halaman tetap terbuka di depan selama bernyanyi.

Di Android, panduan 3 langkah muncul saat pertama kali. Bisa dilewati, dan dibuka lagi kapan saja lewat tombol **?** di atas.

---

_Ketuk topik di bawah untuk membuka detailnya._

<details>
<summary><b>Menemukan pemutar dan menghubungkan lewat IP</b></summary>

Ponsel mikrofon menemukan pemutar dan PC di Wi-Fi yang sama secara otomatis (mDNS, siaran UDP, dan jika tidak ada jawaban, pemindaian unicast singkat di subnet Wi-Fi lokal). Daftar menampilkan merek, model, dan IP setiap pemutar. Menemukan PC dengan cara ini bisa memakan beberapa detik.

Jika pemutar tidak muncul:

1. Pastikan pemutar terbuka dan kedua perangkat memakai Wi-Fi yang sama, lalu ketuk **Cari lagi**.
2. Di pemutar Android, ketuk kotak status untuk melihat IP-nya. Di PC, IP tercantum di **Hubungkan dengan IP**.
3. Di ponsel mikrofon, buka **Hubungkan lewat IP** dan ketik alamat itu.

Wi-Fi tamu, isolasi AP/klien, sebagian hotspot ponsel, dan VPN membuat perangkat tidak bisa saling berkomunikasi.

</details>

<details>
<summary><b>Mikrofon web (iPhone dan Android)</b></summary>

Mikrofon web adalah halaman di [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/). Halaman ini **hanya bekerja dengan aplikasi PC Windows** (tidak dengan pemutar Android). Buka dengan memindai kode QR di aplikasi PC: kodenya berisi alamat lokal PC dan kunci sekali pakai. Ada tombol Mulai, Bisukan, Hentikan, penggeser gain, meter level, dan lima bahasa.

- **Android (Chrome):** halaman terhubung langsung ke PC di LAN. Chrome meminta akses **Jaringan lokal (Local Network)** pada pemakaian pertama; izinkan bersama mikrofon.
- **iPhone (Safari):** Safari tidak mengizinkan halaman menjangkau PC di LAN secara langsung, jadi pemasangan dilakukan lewat relay publik [ntfy.sh](https://ntfy.sh). Pesan pemasangan dienkripsi ujung ke ujung (AES-256-GCM) dengan kunci di kode QR, sehingga relay hanya melihat data yang tidak terbaca. Ponsel dan PC sama-sama perlu internet selama beberapa detik itu. Dukungan iPhone masih baru.
- **Dengan kedua cara**, internet hanya diperlukan untuk membuka halaman dan memasangkan. Suaranya sendiri langsung dari ponsel ke PC melalui jaringan lokal (WebRTC, terenkripsi), tanpa server STUN/TURN.
- ntfy.sh membatasi penggunaan anonim per IP publik (saat ini sekitar 250 pesan per hari). Satu pemasangan iPhone memakai 3 pesan, jadi satu rumah dengan satu koneksi internet bisa memasangkan iPhone sekitar 80 kali per hari. Pemasangan langsung di Android tidak memakai kuota ini.
- Biarkan halaman di depan saat bernyanyi; mengunci layar atau berpindah aplikasi dapat menghentikan mikrofon browser. Saat aktif, halaman meminta browser menjaga layar tetap menyala.
- Setiap kali Host dimulai ulang, kode QR baru dibuat. Jika PC baru dinyalakan ulang, pindai lagi.

</details>

<details>
<summary><b>Host PC Windows</b></summary>

- **Kebutuhan:** Windows x64. Pemasang (`…-windows-x64-setup.exe`) mengurus Microsoft Edge WebView2; `…-windows-x64.exe` portabel memerlukan WebView2 yang sudah terpasang.
- **Firewall:** saat Windows bertanya, izinkan KaraokeLink di jaringan **Pribadi (Private)** dan pastikan Wi-Fi PC disetel sebagai jaringan Pribadi. Aplikasi memakai UDP 40100 (kontrol), 40101 (pencarian), 40102 (audio mikrofon Android), TCP 40103 (pemasangan mikrofon web), dan UDP 5353 (mDNS). Audio mikrofon web memakai WebRTC pada port UDP dinamis.
- **Host** berjalan otomatis saat aplikasi dibuka. Matikan sakelar **Jalankan Host** untuk melepaskan speaker dan jaringan; Host tetap mati sampai sakelar dinyalakan lagi.
- **Speaker mikrofon:** pilih speaker untuk suara mikrofon (diingat). Ketuk **Segarkan perangkat** setelah mencolokkan speaker USB. Speaker harus mendukung audio 48 kHz. Bisa diganti saat Host berjalan; mungkin ada jeda singkat.
- **Volume gabungan mikrofon** (0–200%) mengatur level semua mikrofon sekaligus. Setiap penyanyi mengatur volume dan efeknya sendiri di ponselnya.
- **Sakelar Suara mikrofon:** matikan untuk membisukan semua mikrofon di PC sekaligus tanpa memutus siapa pun (lencana **Dibisukan di PC** tampil). Setelah aplikasi dibuka ulang, mikrofon selalu bersuara lagi.
- **Musik:** putar musik dari aplikasi atau browser apa pun di PC. Windows mencampur musik dan mikrofon.
- **System tray:** jika **Tutup / perkecil ke system tray** aktif (bawaan), menutup atau memperkecil jendela akan menyembunyikannya dan Host tetap berjalan. Klik ikon tray atau pilih **Tampilkan KaraokeLink** untuk membukanya lagi, dan **Keluar** untuk menutup aplikasi.
- **Satu salinan saja:** membuka KaraokeLink lagi akan menampilkan jendela yang sedang berjalan (termasuk yang tersembunyi di tray), bukan membuka salinan kedua.
- PC tidak membuat hotspot Wi-Fi; gunakan router atau Mobile Hotspot Windows. PC hanya menerima suara sehingga tidak perlu izin mikrofon.

Detail lainnya (bahasa Inggris): [desktop/README.md](desktop/README.md)

</details>

<details>
<summary><b>Hingga 8 mikrofon, dan alasan batasnya</b></summary>

Satu pemutar (ponsel Android atau PC) menerima hingga **8 mikrofon** sekaligus. Di PC, mikrofon Android dan mikrofon web berbagi 8 tempat ini. Pemutar menampilkan jumlah yang terhubung (misalnya **3/8**); mikrofon ke-9 akan diberi tahu bahwa pemutar sudah penuh. Setiap mikrofon terhubung dan berhenti sendiri.

Mengapa 8: setiap mikrofon terus-menerus mengirim 200 paket per detik berukuran 504 byte (masing-masing 5 ms audio mono 48 kHz), sekitar 0,8 Mbps audio dan kira-kira 1 Mbps di Wi-Fi termasuk overhead. Delapan mikrofon berarti sekitar 8 Mbps lalu lintas yang terus-menerus dan peka jeda. Lebih dari itu, Wi-Fi rumah biasa lebih mudah membuat suara pecah dan terlambat. Jika banyak yang bernyanyi, tetap dekat router, gunakan 5 GHz bila ada, dan hindari jaringan tamu yang ramai.

</details>

<details>
<summary><b>Layar mati dan latar belakang (Android)</b></summary>

- **Ponsel mikrofon:** setelah terhubung, Anda bisa mematikan layar atau membuka aplikasi lain dan tetap bernyanyi. Notifikasi menunjukkan mikrofon sedang aktif. Ketuk **Bisukan mikrofon** di aplikasi untuk menjeda suara tanpa memutus koneksi (ketuk lagi untuk bernyanyi). Untuk selesai, ketuk **Putuskan** di aplikasi atau **Hentikan mikrofon** di notifikasi.
- **Ponsel pemutar:** layanan latar belakang menjaga mikrofon, jaringan, dan hotspot aplikasi saat layar mati atau aplikasi lain dibuka. Hentikan dengan **Hentikan pemutar** di notifikasi atau dengan mengonfirmasi kembali ke Beranda. Sebagian situs musik menjeda sendiri di latar belakang; agar musik tetap berputar, gunakan **Kunci sentuhan** alih-alih mematikan layar.
- Mikrofon maupun pemutar tidak berjalan lagi dengan sendirinya setelah ponsel dinyalakan ulang atau setelah Android menutup aplikasi.

</details>

<details>
<summary><b>Hotspot pemutar dan kode QR Wi-Fi (Android)</b></summary>

Tidak ada Wi-Fi bersama? Biarkan pemutar membuatnya: **Pengaturan suara → Hotspot Wi-Fi pemutar → Buat Wi-Fi dari pemutar**. Izinkan izin yang diminta (Perangkat di sekitar pada Android 13+, Lokasi pada Android lama). Layar akan menampilkan nama Wi-Fi, kata sandi, dan **kode QR Wi-Fi**.

Di setiap ponsel mikrofon, buka pengaturan Wi-Fi, ketuk pemindai QR, pindai kodenya, lalu konfirmasi. Jika diminta, tetap terhubung meski tanpa internet. Lalu kembali ke KaraokeLink dan pilih pemutar. Kode dibuat di ponsel itu sendiri; KaraokeLink tidak memerlukan izin kamera.

- Hotspot ini tidak membagikan internet. Musik online di pemutar mungkin perlu data seluler, dan beberapa ponsel memutus Wi-Fi yang sedang dipakai.
- Untuk berbagi internet atau memakai 5 GHz, gunakan **Buka pengaturan hotspot sistem**.
- Hotspot ponsel mungkin menerima kurang dari 8 perangkat.
- Hotspot berhenti saat Anda menghentikan pemutar atau kembali ke Beranda.

</details>

<details>
<summary><b>Mode latensi rendah (pemutar Android)</b></summary>

**Mode latensi rendah** aktif secara bawaan (di **Pengaturan suara** pemutar). Buffer penerima dimulai dari 15 ms, bukan 30 ms, dan buffer keluaran memakai 2 burst, bukan 4. Buffer tetap membesar otomatis saat jaringan tidak stabil. Angka ini adalah ukuran buffer, bukan total jeda dari mulut ke speaker.

Aplikasi PC juga punya opsi **Mikrofon latensi rendah** di pengaturannya (aktif secara bawaan); matikan jika suara di speaker PC pecah.

Jika suara pecah atau putus-putus, matikan mode ini. Untuk membandingkan jeda, setel **Tambahan jeda mikrofon** ke 0 dan matikan echo/reverb di mikrofon. Tips lain: [panduan uji jeda (bahasa Thai)](docs/LATENCY.md).

</details>

<details>
<summary><b>Layar penuh dan kunci sentuhan (pemutar Android)</b></summary>

- **Layar penuh** (kanan bawah halaman musik) memperbesar halaman tanpa memuat ulang lagu. Tombol layar penuh milik video juga berfungsi. Tekan Kembali untuk keluar; mikrofon tetap terhubung.
- **Kunci sentuhan** menutup layar dengan lapisan hitam sehingga ketukan dan tombol Kembali tidak berpengaruh. Tekan dan tahan **Tahan untuk membuka** untuk keluar. Tombol daya tetap bisa mematikan layar.

</details>

<details>
<summary><b>Catatan suara dan jaringan, batasan</b></summary>

- Di ponsel mikrofon: volume, echo, dan reverb, ditambah **Pengaturan suara lanjutan** (noise gate, mati secara bawaan; jeda dan umpan balik echo; bass, tengah, treble). Pilih mikrofon bawaan, berkabel, atau USB di **Pengaturan mikrofon dan perangkat** sebelum terhubung.
- Di pemutar Android: **Pengaturan suara** berisi **Mixer audio** (volume mikrofon utama dan volume musik di situs yang mendukung), pilihan speaker, dan info jaringan.
- Untuk bernyanyi langsung, gunakan speaker berkabel atau USB. **Bluetooth menambah jeda** yang bergantung pada perangkat dan tidak bisa dihilangkan; **Tambahan jeda mikrofon** hanya bisa menambah jeda.
- Pemutar meredam gangguan jaringan (mengurutkan ulang paket, buffer adaptif, peredaman saat kehilangan singkat, koreksi selisih jam), tetapi Wi-Fi yang padat tetap bisa membuat suara putus.
- Angka RTT dan antrean di pengaturan lanjutan menggambarkan jaringan, bukan jeda dari mulut ke speaker.
- **Audio mikrofon Android tidak dienkripsi** di LAN (UDP biasa). Gunakan di jaringan yang Anda percaya. Audio mikrofon web dienkripsi oleh WebRTC (DTLS).
- Wi-Fi tamu, isolasi AP/klien, dan VPN dapat menghalangi pencarian perangkat dan audio.
- Musik berasal dari situs web yang dibuka di dalam aplikasi; sebagian situs membatasi pemutaran di aplikasi, di latar belakang, atau layar penuh. Hanya tautan HTTPS yang bisa dibuka.

</details>

<details>
<summary><b>Privasi</b></summary>

- Tanpa akun, tanpa masuk (login), dan tanpa basis data milik kami.
- Suara mikrofon hanya berjalan di jaringan lokal Anda, dari ponsel ke pemutar.
- Internet dipakai untuk situs musik yang Anda buka, untuk memuat halaman mikrofon web (disajikan oleh GitHub Pages) dan, untuk iPhone/Safari, untuk beberapa detik pemasangan terenkripsi lewat ntfy.sh.
- Aplikasi PC hanya menerima suara dan tidak pernah meminta izin mikrofon.

</details>

<details>
<summary><b>Bahasa</b></summary>

Aplikasi Android, aplikasi PC, dan mikrofon web tersedia dalam bahasa Thai, Inggris, Mandarin Sederhana, Vietnam, dan Indonesia.

- **Android:** mengikuti bahasa ponsel (bahasa Inggris jika tidak didukung). Pilih **Bahasa** di Beranda, atau gunakan pengaturan bahasa aplikasi Android 13+. Ubah sebelum memulai.
- **PC:** pilih bahasa di bagian atas jendela (Ikuti sistem atau salah satu dari lima bahasa); pilihan diingat.
- **Mikrofon web:** mengikuti bahasa browser; ubah dengan pemilih di bagian atas halaman.

</details>

<details>
<summary><b>Tentang, Panduan pengguna, dan Riwayat versi di aplikasi</b></summary>

- **Android:** di layar Beranda, di bawah dua peran: **Panduan pengguna**, **Riwayat versi**, dan **Tentang KaraokeLink** (nomor versi dan tautan).
- **PC:** tombol **Tentang & bantuan** di bagian atas jendela, dengan tab Tentang, Panduan pengguna, dan Riwayat versi.
- **Mikrofon web:** tautan di bagian bawah halaman.

Riwayat versi di ketiganya dibaca dari [CHANGELOG.md](CHANGELOG.md) dan ditampilkan dalam bahasa aplikasi.

</details>

<details>
<summary><b>Pemasangan dan pembaruan</b></summary>

- Unduh dari [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest): `KaraokeLink-<version>.apk`, `KaraokeLink-<version>-windows-x64-setup.exe`, `KaraokeLink-<version>-windows-x64.exe`, dan `SHA256SUMS.txt` untuk memeriksanya.
- APK adalah build rilis yang ditandatangani dengan kunci permanen. Versi pratinjau lama memakai kunci lain, jadi copot sekali; setelah itu rilis baru bisa dipasang menimpa yang lama.
- Gunakan versi yang sama di PC dan semua ponsel.

</details>

<details>
<summary><b>Untuk pengembang</b></summary>

**Android** (`app/`): JDK 17 atau 21 (Gradle 8.11 tidak berjalan di JDK 25), Android SDK 35, NDK 27.0.12077973, dan CMake 3.22.1. Setel `JAVA_HOME` dan `ANDROID_HOME`, lalu jalankan:

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
```

Debug APK: `app/build/outputs/apk/debug/app-debug.apk`.

**PC Windows** (`desktop/`, Tauri 2): Rust stable (MSVC), Visual Studio C++ Build Tools dengan Windows SDK, WebView2, dan Node.js LTS.

```powershell
cd desktop
npm ci
npm run dev        # build pengembangan
npm test           # uji protokol dan audio native (Rust)
npm run test:ui    # uji antarmuka
npm run build      # EXE rilis + pemasang NSIS
```

Bangun keduanya dari folder utama repositori: `powershell -File scripts/build.ps1` (`-Target Android` atau `-Target Desktop` untuk salah satu).

**Mikrofon web** (`web-mic/`): Node 24+, `npm test` dan `npm run build` (menyalin `public/` ke `dist/`).

**Alur rilis:** setiap push ke `main` memilih satu nomor versi bersama, membangun dan menguji Android serta Windows secara paralel, dan hanya jika semuanya lulus menerbitkan satu GitHub Release berisi APK bertanda tangan, kedua EXE, `SHA256SUMS.txt`, dan catatan lima bahasa dari bagian `[Unreleased]` di [CHANGELOG.md](CHANGELOG.md). Pull request hanya membangun dan menguji. Mikrofon web di-deploy ke GitHub Pages oleh workflow tersendiri.

Dokumen: [Arsitektur](docs/ARCHITECTURE.md) · [Protokol LAN (bahasa Thai)](docs/PROTOCOL.md) · [Pengujian di perangkat](docs/TESTING.md) · [Proses rilis (bahasa Inggris)](docs/RELEASING.md) · [Uji jeda (bahasa Thai)](docs/LATENCY.md) · [Panduan pengguna (bahasa Thai)](docs/USER_GUIDE.md) · [Aplikasi PC (bahasa Inggris)](desktop/README.md) · [Mikrofon web (bahasa Inggris)](web-mic/README.md)

</details>
