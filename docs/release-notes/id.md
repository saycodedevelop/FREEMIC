Mikrofon nirkabel dan pemutar karaoke untuk ponsel Android pada Wi-Fi yang sama.

### Perubahan

{changes}

### Unduh dan pasang

- Unduh `KaraokeLink-{version}.apk` dari berkas di bawah. Memerlukan Android 9 atau lebih baru.
- Windows x64: pasang host PC dengan `KaraokeLink-{version}-windows-x64-setup.exe`, atau jalankan `KaraokeLink-{version}-windows-x64.exe` setelah memasang WebView2. Hubungkan hingga 8 mikrofon (aplikasi Android atau browser) pada Wi-Fi yang sama.
- Pasang APK yang sama pada pemutar dan semua mikrofon. Satu pemutar mendukung hingga 8 mikrofon sekaligus.
- Versi pratinjau lama memakai kunci tanda tangan berbeda sehingga perlu dihapus sekali; rilis resmi berikutnya dapat diperbarui langsung.

### Validasi

Alur penerbitan memeriksa build/Lint Android, antarmuka pemutar, layanan mikrofon latar depan, pencarian perangkat dan banyak mikrofon, serta pengujian C++ dengan sanitizer dan simulasi jitter/pergeseran clock.
Kualitas Bluetooth, pengelolaan baterai, dan audio bersamaan masih perlu diuji pada perangkat nyata.

Penerbitan juga memerlukan build Windows, pemformatan Rust/Clippy, serta pengujian protokol dan audio native.

Gunakan `SHA256SUMS.txt` untuk memverifikasi APK dan kedua berkas EXE.
