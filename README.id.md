# KaraokeLink

🌐 [English](README.md) · [ไทย](README.th.md) · [简体中文](README.zh-CN.md) · [Tiếng Việt](README.vi.md) · **[Bahasa Indonesia](README.id.md)** · [Русский](README.ru.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md)

[![Build](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml/badge.svg)](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml)
[![Release](https://img.shields.io/github/v/release/saycodedevelop/FREEMIC)](https://github.com/saycodedevelop/FREEMIC/releases/latest)

Mixer karaoke nirkabel dari ponsel, untuk bernyanyi di rumah atau pesta.
Satu ponsel Android atau PC Windows menjadi **Perangkat utama**: terhubung ke speaker dan mencampur hingga **8 kanal**.
Ponsel lain menjadi **Pengirim suara**: masing-masing mengirim **Mikrofon** atau **Musik/instrumen** dari aplikasi di ponsel lewat Wi-Fi yang sama.
Tanpa akun dan tanpa server milik kami: audio tetap di jaringan lokal Anda.

Dikembangkan oleh **saycode development** · 💵 [Dukung pengembang](docs/SUPPORT.md)

Lisensi [MIT](LICENSE) · [Kebijakan penandatanganan kode](CODE_SIGNING_POLICY.md) · [Kebijakan privasi](docs/PRIVACY.md#id) · [Ketentuan penggunaan](docs/TERMS.md#id) · Jika Windows menampilkan "Windows protected your PC", pilih **More info → Run anyway** (file belum ditandatangani dengan sertifikat; sedang diproses)

**[Unduh rilis terbaru](https://github.com/saycodedevelop/FREEMIC/releases/latest)** · [Riwayat versi](CHANGELOG.md)

| Dipakai di | Unduh / buka |
|---|---|
| 📱 Ponsel Android 9+ (perangkat utama dan pengirim suara; mengirim musik perlu Android 10+) | `KaraokeLink-<version>.apk` dari [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 💻 PC Windows x64 (perangkat utama) | Installer `…-windows-x64-setup.exe` atau versi portabel `…-windows-x64.exe` dari [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 🎤 Mikrofon web untuk iPhone atau Android (tanpa instalasi, dipakai dengan perangkat utama PC) | [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/) · buka dengan memindai kode QR di aplikasi PC |

## Tangkapan layar

<table><tr>
<td><img src="docs/screenshots/android-start-en.png" width="185" alt="Layar awal: pilih Perangkat utama atau Pengirim suara"></td>
<td><img src="docs/screenshots/android-mixer-en.png" width="185" alt="Mixer perangkat utama Android"></td>
<td><img src="docs/screenshots/android-mic-en.png" width="185" alt="Pengirim mikrofon saat terhubung"></td>
<td><img src="docs/screenshots/android-music-en.png" width="185" alt="Pengirim Musik/instrumen"></td>
</tr></table>

<table><tr>
<td><img src="docs/screenshots/pc-mixer-en.png" width="560" alt="Mixer perangkat utama PC"></td>
<td><img src="docs/screenshots/web-mic-en.png" width="185" alt="Mikrofon web"></td>
</tr></table>

Aplikasi Android, aplikasi PC, dan mikrofon web dirender dengan data contoh (antarmuka bahasa Inggris) · [Panduan pengguna (bahasa Thai)](docs/USER_GUIDE.md)

## Mulai

**1. Ponsel Android sebagai perangkat utama + ponsel Android sebagai pengirim suara**

1. Pasang APK yang sama di semua ponsel dan hubungkan semuanya ke Wi-Fi yang sama (tidak ada Wi-Fi? perangkat utama bisa membuatnya di tab **Hubungkan**).
2. Di ponsel yang terhubung ke speaker, ketuk **Gunakan sebagai perangkat utama** dan biarkan aplikasi terbuka. Setiap pengirim yang terhubung mendapat kanalnya sendiri di tab **Mixer**.
3. Di ponsel penyanyi, ketuk **Gunakan sebagai pengirim suara** → **Kirim mikrofon**, izinkan mikrofon dan notifikasi, pilih perangkat utama, lalu tunggu **Mikrofon siap**.
4. Di ponsel yang memutar musik (Android 10+), ketuk **Gunakan sebagai pengirim suara** → **Kirim musik/instrumen**, pilih perangkat utama, ketuk **Mulai sekarang** saat Android meminta berbagi layar, lalu putar musik di aplikasi apa pun.

**2. PC Windows sebagai perangkat utama + pengirim Android dan mikrofon web**

1. Pasang dan buka KaraokeLink di PC. Aplikasi mulai menerima suara dengan sendirinya. Saat Windows Firewall bertanya, izinkan di jaringan Pribadi (Private), lalu pilih **Speaker output**.
2. Ponsel Android dengan aplikasi: ketuk **Gunakan sebagai pengirim suara**, pilih **Mikrofon** atau **Musik/instrumen**, lalu pilih **KaraokeLink PC**.
3. Ponsel tanpa aplikasi (iPhone atau Android): pindai kode QR di kartu **Pindai untuk terhubung** pada layar PC untuk membuka mikrofon web.
4. Putar musik di PC dari aplikasi atau browser apa pun (YouTube, Spotify, dan lainnya) dan Windows mencampurnya dengan keluaran mixer, atau kirim dari ponsel sebagai **Musik/instrumen**.

**3. Mikrofon web di iPhone atau Android (perlu perangkat utama PC)**

1. Hubungkan ponsel ke Wi-Fi yang sama dengan PC dan pindai kode QR di PC (Kamera di iPhone, Chrome di Android).
2. Ketuk **Mulai mikrofon** dan izinkan mikrofon (di Chrome Android, izinkan juga akses Jaringan Lokal/Local Network).
3. Biarkan halaman tetap terbuka dan di depan selama bernyanyi.

Di Android, panduan 3 langkah muncul pertama kali. Lewati saja, atau buka lagi kapan pun lewat tombol **?** di atas.

---

_Ketuk topik di bawah untuk membukanya._

<details>
<summary><b>Perangkat utama, pengirim suara, dan kanal</b></summary>

- **Perangkat utama** terhubung ke speaker (ponsel Android atau PC Windows). Perangkat ini menerima semua pengirim dan mencampurnya ke speaker. Tidak ada pemutar musik bawaan.
- **Pengirim suara** mengirim satu kanal ke perangkat utama: **Mikrofon** (APK atau mikrofon web) atau **Musik/instrumen** (APK di Android 10+).
- Setiap kanal mixer menampilkan jenisnya (mikrofon atau musik), IP, meter level, dan perkiraan buffer (≈ ms). Atur volumenya dari 0 sampai 200% dan ketuk **Bisukan** untuk membisukan kanal itu tanpa memutus koneksi. Pengirim baru di suatu kanal mulai dari 100% dan tidak dibisukan.
- **Volume utama** di atas kanal mengatur seluruh campuran.
- Semua suara diproses di perangkat utama. Volume, bass/treble, reverb, dan bisu tiap saluran adalah satu pengaturan bersama, bisa diatur di perangkat utama maupun di ponsel mikrofon itu sendiri (salah satu diubah, yang lain ikut; perangkat utama yang menentukan). Ponsel selalu mengirim suara mikrofon asli.

</details>

<details>
<summary><b>Mencari perangkat utama dan menghubungkan lewat IP</b></summary>

Pengirim mencari perangkat utama Android dan PC di Wi-Fi yang sama secara otomatis (mDNS, UDP broadcast, dan jika belum ada yang menjawab, pemindaian unicast singkat di subnet Wi-Fi). Daftar menampilkan merek, model, dan IP setiap perangkat. Menemukan PC dengan cara ini bisa memakan beberapa detik.

Jika perangkat utama tidak muncul:

1. Pastikan perangkat utama sedang berjalan dan semua perangkat memakai Wi-Fi yang sama, lalu ketuk **Cari lagi**.
2. Di perangkat utama Android, lihat IP di tab **Hubungkan** (atau di bawah status di atas). Di PC, lihat **Hubungkan lewat IP**.
3. Di pengirim, buka **Hubungkan lewat IP** dan masukkan alamat itu.

Wi-Fi tamu, isolasi AP/klien, sebagian hotspot ponsel, dan VPN dapat membuat perangkat tidak bisa saling terhubung.

- **Pindai kode QR (Android):** di pengirim ketuk **Pindai kode QR** lalu pindai QR di tab **Hubungkan** perangkat utama Android atau QR mikrofon web di aplikasi PC untuk langsung terhubung, bahkan saat jaringan memblokir penemuan otomatis.

</details>

<details>
<summary><b>Musik/instrumen (Android 10+)</b></summary>

Pengirim **Musik/instrumen** mengirim suara yang sedang diputar aplikasi lain di ponsel (aplikasi musik, aplikasi piano atau drum, dan lainnya) ke perangkat utama di kanalnya sendiri.

- Android meminta izin berbagi atau merekam layar **setiap kali terhubung**. Ketuk **Mulai sekarang**. Hanya audio yang dipakai; layar tidak pernah direkam.
- Sebagian aplikasi (sering kali aplikasi streaming dan ber-DRM) memblokir perekaman audio sehingga kanal tetap senyap. Aplikasi memberi peringatan jika lama tidak ada suara; coba aplikasi lain.
- Suara panggilan telepon tidak pernah direkam. **Senyapkan ponsel ini saat mengirim** (aktif secara bawaan) mengatur volume media pengirim ke 0 selama mengirim; pada ponsel yang ikut membisukan audio yang direkam, aplikasi mengembalikan volume dan menyarankan earphone.
- Musik dikirim dalam **stereo** (pemakaian Wi-Fi sekitar dua kali mikrofon); perangkat utama 0.5.0 menerima mono.
- Perangkat utama harus menjalankan KaraokeLink 0.5 atau lebih baru. Dengan perangkat utama 0.4, aplikasi meminta Anda memperbarui perangkat utama setelah koneksi habis waktu.
- Android 9 tidak bisa mengirim musik (tombolnya dinonaktifkan dengan penjelasan), tetapi tetap bisa menjadi perangkat utama atau pengirim mikrofon.
- Menghentikan berbagi dari notifikasi sistem akan menghentikan pengiriman musik. Pilih perangkat utama lagi untuk melanjutkan.

</details>

<details>
<summary><b>Mikrofon web (iPhone dan Android)</b></summary>

Mikrofon web adalah halaman [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/). Ini adalah pengirim **Mikrofon** yang **hanya bekerja dengan perangkat utama PC Windows** (tidak dengan perangkat utama Android). Buka dengan memindai kode QR di aplikasi PC; kode itu berisi alamat LAN PC dan kunci sekali pakai. Halaman ini punya tombol mulai, bisukan, berhenti, slider volume, bass, treble, dan reverb salurannya (tersinkron dengan PC), meter level, bagian **Diagnostik**, dan 14 bahasa.

- **Android (Chrome):** halaman terhubung langsung ke PC di LAN dan membaca suara langsung dari mikrofon agar jeda lebih kecil. Pertama kali, Chrome meminta akses **Jaringan Lokal (Local Network)**; izinkan bersama mikrofon.
- **iPhone (Safari):** Safari tidak mengizinkan halaman web menghubungi PC di LAN secara langsung, jadi pemasangan lewat relay publik [ntfy.sh](https://ntfy.sh). Pesan pemasangan dienkripsi ujung ke ujung (AES-256-GCM) dengan kunci di kode QR, sehingga relay hanya melihat data yang tidak terbaca. Ponsel dan PC perlu internet selama beberapa detik itu.
- **Keduanya** memakai internet hanya untuk memuat halaman dan memasangkan. Audio langsung dari ponsel ke PC di LAN (WebRTC terenkripsi), tanpa server STUN/TURN.
- ntfy.sh membatasi penggunaan anonim per IP publik (saat ini sekitar 250 pesan per hari). Satu pemasangan iPhone memakai 3 pesan, jadi rumah dengan satu sambungan internet dapat memasangkan iPhone sekitar 80 kali per hari. Pemasangan langsung di Android tidak memakai kuota ini.
- Biarkan halaman tetap terbuka dan di depan selama bernyanyi. Mengunci layar atau berpindah aplikasi bisa membuat browser menghentikan mikrofon. Selama aktif, halaman meminta browser menjaga layar tetap menyala.
- Setiap kali PC mulai menerima suara lagi, kode QR berubah. Jika PC baru dinyalakan ulang, pindai lagi.

</details>

<details>
<summary><b>Perangkat utama PC Windows</b></summary>

- **Persyaratan:** Windows x64. Installer (`…-windows-x64-setup.exe`) mengurus Microsoft Edge WebView2; versi portabel `…-windows-x64.exe` memerlukan WebView2 yang sudah terpasang.
- **Firewall:** saat Windows bertanya, izinkan KaraokeLink di jaringan **Pribadi (Private)** dan atur Wi-Fi PC sebagai jaringan Pribadi. Aplikasi memakai UDP 40100 (kontrol), 40101 (pencarian), 40102 (audio Android), TCP 40103 (pemasangan mikrofon web), dan UDP 5353 (mDNS). Audio mikrofon web memakai WebRTC lewat port UDP acak.
- Sakelar **Terima suara**: aktif saat aplikasi dibuka. Matikan untuk melepas speaker dan jaringan (tetap mati sampai Anda menyalakannya lagi).
- **Speaker output:** semua kanal mixer diputar lewat speaker ini (diingat). Tekan **Segarkan perangkat** setelah mencolokkan speaker USB. Speaker harus mendukung audio 48 kHz. Bisa diganti saat menerima suara; suara mungkin terhenti sebentar.
- **Mixer 8 kanal:** kartu setiap kanal menampilkan jenis (Mikrofon atau Musik/instrumen), sumber (Android atau Browser), IP, meter level, buffer, slider volume 0–200%, dan tombol bisukan.
- **Volume utama** mengatur seluruh campuran. Matikan sakelar **Semua suara** untuk membisukan semua kanal di PC sekaligus tanpa memutus siapa pun; suara selalu aktif lagi setelah aplikasi dibuka ulang.
- **Bisukan semua mik (0.8)** membisukan semua mikrofon sekaligus saat jeda atau pengumuman sementara musik tetap diputar; tombol yang sama mengaktifkan semuanya lagi. Di PC, Pengaturan desktop (mode latensi rendah, perangkat yang diingat) ada di tombol roda gigi di bagian kepala; kartu **Pindai untuk terhubung** berisi kode QR, Wi-Fi bawaan, dan alamat IP.
- **Pengiriman audio (0.8.3):** di Pengaturan desktop (PC) atau tab Pengaturan (Android). **Otomatis** (bawaan) mengirim suara tanpa kompresi dan mengalihkan ponsel yang suaranya sering putus ke kompresi Opus; **Latensi terendah** tidak pernah mengompresi; **Hemat Wi-Fi** mengompresi semua ponsel 0.8.3+ (data sekitar seperenam, paket separuhnya, jeda ~7 ms lebih) untuk Wi-Fi yang ramai atau jauh. **Kualitas musik** Standar / Tinggi mengatur bitrate musik terkompresi. Ponsel lama dan mikrofon web selalu tanpa kompresi. Saluran terkompresi menampilkan **Opus**. Sejak 0.8.7 (ponsel dan perangkat utama), setiap paket terkompresi juga membawa paket sebelumnya, jadi satu paket yang hilang tidak berpengaruh; musik terkompresi meminta paket yang hilang dikirim ulang; dan **Otomatis** hanya mengalihkan ponsel ke kompresi bila suaranya terus terputus beberapa saat (3 dari 6 jendela 5 detik terakhir).
- **Musik:** PC tidak punya pemutar bawaan. Putar musik di aplikasi atau browser apa pun di PC (Windows mencampurnya), atau kirim dari ponsel sebagai Musik/instrumen.
- **Tombol jendela:** **–** memperkecil ke taskbar, **Sembunyikan ke tray** menyembunyikan jendela dan penerimaan suara tetap berjalan (klik ikon tray untuk membukanya lagi), **□** memperbesar, **×** keluar dari aplikasi, dengan konfirmasi dulu jika ada pengirim suara yang terhubung atau perekaman sedang berjalan.
- **Satu instans:** membuka KaraokeLink lagi akan memunculkan jendela yang sudah berjalan (termasuk saat tersembunyi di tray), bukan membuka salinan kedua.
- **Pembaruan di dalam aplikasi:** versi yang dipasang dengan installer memeriksa rilis baru sendiri (atau tekan **Periksa pembaruan** di Tentang & bantuan); tekan **Perbarui** untuk mengunduh, memasang, dan membuka ulang. Penerimaan suara berhenti sebentar dan pengirim suara tersambung kembali sendiri. Versi portabel `…-windows-x64.exe` menampilkan tautan ke halaman unduhan sebagai gantinya. Versi pertama dengan pembaruan di dalam aplikasi harus dipasang manual sekali.
- Tidak ada router, atau router jauh dari ruangan? Nyalakan **Wi-Fi bawaan** di kartu **Pindai untuk terhubung** dan PC membuat Wi-Fi sendiri (Mobile Hotspot Windows bila PC terhubung internet, selain itu Wi-Fi Direct). PC tidak memerlukan izin mikrofon karena hanya menerima audio.

Detail lainnya (bahasa Inggris): [desktop/README.md](desktop/README.md)

</details>

<details>
<summary><b>Hingga 8 kanal, dan alasan batasannya</b></summary>

Satu perangkat utama (ponsel Android atau PC) menerima hingga **8 kanal** sekaligus. Mikrofon, pengirim Musik/instrumen, dan mikrofon web berbagi 8 tempat ini. Perangkat utama menampilkan jumlah yang terhubung (misalnya **3/8**). Pengirim kesembilan diberi tahu bahwa perangkat utama penuh. Setiap pengirim terhubung dan berhenti sendiri-sendiri.

Mengapa 8: setiap kanal mengirim 200 paket 504 byte per detik (masing-masing 5 ms audio mono 48 kHz). Itu sekitar 0,8 Mbps audio, atau sekitar 1 Mbps di Wi-Fi termasuk header, dan dikirim terus-menerus. Jadi 8 kanal berarti sekitar 8 Mbps lalu lintas yang stabil dan peka jeda. Lebih dari itu, Wi-Fi rumah biasa lebih mudah membuat suara pecah dan tertunda. Jika banyak pengirim sekaligus, dekatlah ke router, pakai 5 GHz jika ada, dan hindari jaringan tamu yang ramai.

</details>

<details>
<summary><b>Pengaturan saluran, ukur latensi, dan nama</b></summary>

Ketuk tombol pengaturan pada saluran di mixer perangkat utama (Android atau PC) untuk membuka **Pengaturan saluran**.
- **Nama:** pengirim mengirim namanya secara otomatis (ubah nama Anda di aplikasi Android atau mikrofon web). Perangkat utama dapat mengganti nama saluran, maksimal 32 karakter.
- **Bass / Treble:** ±12 dB di setiap saluran.
- **Reverb:** satu reverb bersama; tiap saluran memilih seberapa banyak yang dikirim, 0–100%.
- **Echo (0.8):** satu echo karaoke bersama yang mengulang suara setiap 200 ms lalu memudar, tanpa menunda suara; tiap saluran memilih seberapa banyak yang dikirim, 0–100%. Seperti volume, bass/treble, dan reverb, echo dibagikan dengan ponsel dan mikrofon web (perangkat utama 0.8 atau lebih baru).
- **Preset suara (0.8):** hanya saluran mikrofon: Alami, Hangat, Cerah, Ruang, Aula, dan Karaoke mengatur bass, treble, reverb, dan echo sekali ketuk; **Simpan sebagai Suara saya** menyimpan setelan Anda di perangkat itu. Mulai 0.8.1 ponsel dan mikrofon web juga menampilkan preset yang sama di kontrol salurannya sendiri.
- **Kecilkan saat ada suara (0.8):** hanya saluran musik, bawaannya mati: musik turun 10 dB saat ada yang bernyanyi atau berbicara ke mikrofon dan kembali sekitar 1 detik kemudian; selama itu saluran menampilkan **Dikecilkan**.
- **Mikrofon MC (talk-over) (0.8.8):** hanya saluran mikrofon, tab Alat bantu, bawaannya mati: selama mikrofon MC berbicara, semua saluran musik turun 18 dB dan kembali sekitar 2 detik setelah berhenti; musik menampilkan **Dikecilkan** dan mikrofon **Mik MC**. Diingat per perangkat.
- Pengaturan dikelompokkan dalam tiga tab: **Suara** (nada, reverb, echo, kunci, preset), **Alat bantu** (filter pop & angin, peredam feedback, level otomatis, hapus vokal, kecilkan saat ada suara) dan **Perangkat** (nama, buffer, latensi, putuskan/blokir, reset, lupakan).
- **Hapus vokal:** hanya saluran musik stereo. Mengurangi vokal di tengah lagu sambil menjaga bass; efektif untuk lagu dengan vokal di tengah.
- **Filter angin/letupan · Peredam feedback · Level otomatis:** hanya saluran mikrofon. Meredam letupan p/b, mendeteksi dengung (feedback) saat mikrofon dekat speaker lalu menekan frekuensi itu saja (tanpa menambah jeda), dan mendekatkan level penyanyi pelan dan keras (Mati / Ringan / Sedang). Aktif bawaan.
- **Kunci nada:** hanya saluran musik. Naikkan/turunkan ±6 semitone tanpa mengubah tempo; saluran itu mendapat tambahan jeda sekitar 20–35 ms (saluran mikrofon tidak terpengaruh).
- **Ukur latensi:** hanya saluran mikrofon. Ketuk **Ukur latensi**, lalu ada waktu 5 detik untuk mendekatkan ponsel ke speaker (bisa dibatalkan). Perangkat utama memutar 8 sapuan uji selama sekitar 10 detik (saluran dibisukan selama itu dan pengirim sementara melewati gerbang derau dan efeknya) lalu menampilkan jeda pulang-pergi sebenarnya dalam ms: speaker, udara, mikrofon, dan Wi-Fi. Jika tidak bisa mengukur, aplikasi memberi tahu alasannya, misalnya terlalu pelan atau terlalu bising.
- **Perangkat yang diingat:** perangkat utama mengingat nama, volume, bass/treble, reverb, dan hapus vokal hingga 64 pengirim dan memulihkannya saat terhubung lagi (status bisu tidak diingat). Gunakan **Reset kanal** untuk bawaan atau **Lupakan perangkat ini** untuk menghapus yang diingat.

</details>

<details>
<summary><b>Rekam</b></summary>

Ketuk **Rekam** di samping volume utama pada perangkat utama untuk menyimpan semua suara ke speaker (mikrofon, musik, dan efek) sebagai file M4A. Titik merah dan durasi tampil saat merekam; ketuk **Hentikan** untuk menyimpan.

- **PC:** `Music\KaraokeLink`, dengan tombol Buka folder
- **Android 10+:** folder Music/KaraokeLink
- **Android 9:** folder aplikasi sendiri (terhapus saat aplikasi dicopot)
- Saat penyimpanan hampir penuh, perekaman berhenti dan file tetap tersimpan serta bisa diputar.

</details>

<details>
<summary><b>Layar mati dan berjalan di latar belakang (Android)</b></summary>

- **Pengirim suara:** setelah terhubung, Anda bisa mematikan layar atau berpindah aplikasi. Notifikasi menunjukkan bahwa audio sedang dikirim. **Bisukan mikrofon** / **Bisukan musik** menjeda suara sambil tetap terhubung (ketuk lagi untuk melanjutkan). Untuk berhenti mengirim, ketuk **Putuskan** di aplikasi atau **Hentikan mikrofon** / **Hentikan musik** di notifikasi.
- **Perangkat utama:** layanan latar belakang menjaga mixer, koneksi, dan hotspot aplikasi saat layar mati atau aplikasi lain terbuka. Hentikan dengan **Hentikan perangkat utama** di aplikasi (dengan konfirmasi) atau di notifikasi.
- Perangkat utama maupun pengirim tidak mulai sendiri setelah ponsel dinyalakan ulang atau setelah Android menutup aplikasi.

</details>

<details>
<summary><b>Hotspot perangkat utama dan kode QR Wi-Fi (Android)</b></summary>

Tidak ada Wi-Fi bersama? Biarkan perangkat utama membuatnya: tab **Hubungkan** → **Buat Wi-Fi perangkat utama**, lalu izinkan izin yang diminta (Perangkat sekitar di Android 13+, atau Lokasi di Android lama). Layar menampilkan nama Wi-Fi, kata sandi, dan kode QR untuk bergabung.

Di setiap pengirim, buka pengaturan Wi-Fi, ketuk tombol pindai QR, pindai kodenya, lalu konfirmasi. Jika diminta, tetap terhubung walau tanpa internet. Lalu kembali ke KaraokeLink dan pilih perangkat utama. Kode dibuat di ponsel; aplikasi tidak memerlukan izin kamera.

- Hotspot ini tidak berbagi internet, dan sebagian ponsel memutus Wi-Fi yang sedang dipakai.
- Untuk berbagi internet atau 5 GHz, gunakan **Buka pengaturan hotspot sistem**.
- Sebagian hotspot ponsel menerima kurang dari 8 perangkat.
- Hotspot berhenti saat perangkat utama berhenti.

</details>

<details>
<summary><b>Mode latensi rendah (Android dan PC)</b></summary>

**Mode latensi rendah** di perangkat utama Android aktif secara bawaan (di tab **Mixer**). Mode ini menurunkan buffer penerimaan awal setiap kanal dari 30 menjadi 15 ms. Buffer tetap membesar sendiri saat jaringan tidak stabil. Angka ini adalah ukuran buffer, bukan total jeda dari mulut ke speaker.

Perangkat utama PC punya **Mode latensi rendah** di **Pengaturan desktop** (aktif secara bawaan) untuk buffer PC terpendek. Matikan (mode stabil) jika suara pecah.

Jika suara pecah atau putus-putus, matikan mode ini. Untuk membandingkan jeda, atur **Tambahan jeda mikrofon** di perangkat utama Android ke 0, atau gunakan **Ukur latensi** di Pengaturan saluran. Lihat [Uji latensi (bahasa Inggris)](docs/LATENCY.md).

</details>

<details>
<summary><b>Catatan suara, jaringan, dan batasan</b></summary>

- Di pengirim mikrofon: slider **Volume, Bass, Treble, dan Reverb** untuk salurannya sendiri di perangkat utama, dan tombol bisu mikrofon (bersama perangkat utama). Noise gate (mati bawaan) ada di **Pengaturan mikrofon dan perangkat**, tempat Anda juga memilih mikrofon bawaan, kabel, atau USB sebelum terhubung.
- Di perangkat utama Android: tab **Pengaturan** memilih output kabel/USB atau Bluetooth dan berisi pengaturan lanjutan serta info koneksi. Pilih juga speaker yang sama di output media Android.
- Untuk bernyanyi langsung, gunakan speaker kabel atau USB. **Bluetooth menambah jeda** yang bergantung pada perangkat dan tidak bisa dihilangkan; **Tambahan jeda mikrofon** hanya bisa menambah jeda.
- Perangkat utama meredam gangguan jaringan (pengurutan ulang paket, buffer adaptif, penyamaran kehilangan singkat, koreksi selisih jam), tetapi Wi-Fi yang padat tetap bisa membuat suara putus.
- Nilai RTT dan antrean di pengaturan lanjutan adalah informasi jaringan, bukan jeda dari mulut ke speaker.
- Mikrofon adalah mono 48 kHz; Musik/instrumen adalah stereo 48 kHz (mono ke perangkat utama 0.5.0).
- **Audio dari pengirim Android dienkripsi** di LAN sejak 0.9.1 (kunci baru untuk setiap koneksi, XChaCha20-Poly1305); kanal dari aplikasi versi lama menampilkan “Tidak terenkripsi” di perangkat utama. Audio mikrofon web dienkripsi oleh WebRTC (DTLS).
- Wi-Fi tamu, isolasi AP/klien, dan VPN dapat mencegah pencarian atau membuat tidak ada suara.

</details>

<details>
<summary><b>Privasi</b></summary>

- Tanpa akun, tanpa login, dan tanpa basis data milik kami.
- Audio hanya berjalan di jaringan lokal Anda, dari pengirim ke perangkat utama.
- Musik/instrumen hanya memakai audio; layar tidak pernah direkam atau dikirim.
- Internet dipakai untuk memuat halaman mikrofon web (di-host di GitHub Pages) dan, untuk iPhone/Safari, beberapa detik pemasangan terenkripsi lewat ntfy.sh.
- Aplikasi PC hanya menerima audio dan tidak meminta izin mikrofon.
- Kamera hanya dipakai untuk memindai kode QR koneksi. Aplikasi meminta izin kamera saat Anda pertama kali mengetuk Pindai; kode dibaca di ponsel dan gambar tidak disimpan atau dikirim.

</details>

<details>
<summary><b>Bahasa</b></summary>

Aplikasi Android, aplikasi PC, dan mikrofon web tersedia dalam 14 bahasa: Thai, Inggris, Tionghoa Sederhana, Vietnam, Indonesia, Rusia, Jepang, Korea, Spanyol, Portugis (Brasil), Prancis, Jerman, Hindi, dan Arab (kanan ke kiri). Riwayat versi dan catatan rilis hanya ada dalam 5 bahasa pertama; bahasa lain menampilkan bahasa Inggris.

- **Android:** mengikuti bahasa ponsel (bahasa Inggris jika tidak didukung). Pilih **Bahasa** di layar awal, atau gunakan pengaturan bahasa per aplikasi di Android 13+.
- **PC:** pilih bahasa di bagian atas jendela (bahasa sistem atau salah satu dari 14 bahasa); pilihan diingat.
- **Mikrofon web:** mengikuti bahasa browser; ubah dari pemilih di bagian atas halaman.

</details>

<details>
<summary><b>Tentang, Panduan pengguna, dan Riwayat versi di aplikasi</b></summary>

- **Android:** di layar awal: **Panduan pengguna**, **Riwayat versi**, dan **Tentang KaraokeLink** (nomor versi dan tautan).
- **PC:** tombol **Tentang & bantuan** di bagian atas jendela, dengan tab Tentang, Panduan pengguna, dan Riwayat versi.
- **Mikrofon web:** tautan Tentang, Panduan pengguna, dan Riwayat versi di bagian bawah halaman.

Ketiganya membaca riwayat versi dari [CHANGELOG.md](CHANGELOG.md) dan menampilkannya sesuai bahasa aplikasi.

</details>

<details>
<summary><b>Pasang dan perbarui</b></summary>

- Unduh dari [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest): `KaraokeLink-<version>.apk`, `KaraokeLink-<version>-windows-x64-setup.exe`, `KaraokeLink-<version>-windows-x64.exe`, dan `SHA256SUMS.txt` untuk memeriksa file.
- APK adalah build rilis yang ditandatangani dengan kunci permanen. Versi pratinjau lama memakai kunci berbeda, jadi copot sekali; setelah itu rilis baru bisa diperbarui langsung.
- Perbarui perangkat utama dan semua pengirim ke versi yang sama. Pengirim 0.5 memerlukan perangkat utama 0.5; mengirim musik ke perangkat utama 0.4 menampilkan pesan untuk memperbarui perangkat utama.
- Sejak 0.5.0 aplikasi Android tidak lagi punya pemutar musik, pencarian YouTube, layar penuh, dan kunci sentuh. Kirim musik dari pengirim Musik/instrumen atau putar di aplikasi pada PC.

</details>

<details>
<summary><b>Dukung pengembang</b></summary>

KaraokeLink gratis dan open source. Jika bermanfaat bagi Anda, Anda bisa mendukung pengembangannya di sini.

- 💵 **USDT · BEP20 (BNB Smart Chain):** `0x8993da4718C78DCF237c219A8EF5EC8cBc48Bd38`
- 💵 **USDT · TRC20 (Tron):** `TNZcck1BLEaGZZi5wCrKqzuv3snpYbmRVK`

> ⚠️ Kirim hanya USDT di jaringan yang tertulis. Token yang dikirim lewat jaringan lain atau koin lain akan hilang dan tidak bisa dikembalikan.

</details>

<details>
<summary><b>Untuk pengembang</b></summary>

Codec Opus (libopus v1.5.2) adalah git submodule: clone dengan `git clone --recurse-submodules`, atau jalankan `git submodule update --init` di clone yang sudah ada, sebelum membangun aplikasi Android atau PC.

**Android** (`app/`, Kotlin + Jetpack Compose + Oboe): JDK 17 atau 21 (Gradle 8.11 tidak bisa berjalan di JDK 25), Android SDK 35, NDK 27.0.12077973, dan CMake 3.22.1. Atur `JAVA_HOME` dan `ANDROID_HOME`, lalu jalankan:

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
```

APK debug ada di `app/build/outputs/apk/debug/app-debug.apk`.

**PC Windows** (`desktop/`, Tauri 2 + React/shadcn): Rust stable (MSVC), Visual Studio C++ Build Tools dengan Windows SDK, WebView2, dan Node.js LTS.

```powershell
cd desktop
npm ci
npm run dev           # build pengembangan
npm test              # uji protokol dan audio native (Rust)
npm run test:ui       # pemeriksaan TypeScript dan uji antarmuka (Vitest)
npm run test:browser  # build antarmuka lalu uji di browser
npm run build         # build antarmuka React, lalu EXE + installer NSIS
```

Build dari folder utama: `powershell -File scripts/build.ps1` (APK debug Android dan aplikasi PC; tambahkan `-Target Android` atau `-Target Desktop` untuk salah satunya).

**Mikrofon web** (`web-mic/`, React/shadcn + Vite): Node 24 atau lebih baru.

```powershell
cd web-mic
npm ci
npm test              # uji unit
npm run test:browser  # uji di browser
npm run build         # build halaman ke dist/
```

**Rilis:** setiap push ke `main` memilih satu nomor versi bersama, membangun dan menguji Android serta Windows secara paralel, dan jika semuanya lolos membuat satu GitHub Release berisi APK bertanda tangan, kedua file EXE, `SHA256SUMS.txt`, dan catatan rilis 5 bahasa dari bagian `[Unreleased]` di [CHANGELOG.md](CHANGELOG.md). Pull request hanya membangun dan menguji. Mikrofon web di-deploy ke GitHub Pages dengan workflow-nya sendiri.

Dokumen: [Kontrak mixer (bahasa Inggris)](docs/MIXER.md) · [Arsitektur (bahasa Inggris)](docs/ARCHITECTURE.md) · [Protokol LAN (bahasa Inggris)](docs/PROTOCOL.md) · [Pengujian di perangkat (bahasa Inggris)](docs/TESTING.md) · [Proses rilis (bahasa Inggris)](docs/RELEASING.md) · [Uji latensi (bahasa Inggris)](docs/LATENCY.md) · [Panduan pengguna (bahasa Thai)](docs/USER_GUIDE.md) · [Aplikasi PC (bahasa Inggris)](desktop/README.md) · [Mikrofon web (bahasa Inggris)](web-mic/README.md)

</details>
