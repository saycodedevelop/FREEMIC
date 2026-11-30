Mixer karaoke nirkabel dari ponsel. Satu ponsel Android atau PC Windows menjadi perangkat utama yang terhubung ke speaker dan mencampur hingga 8 kanal; ponsel lain menjadi pengirim suara yang mengirim mikrofon atau musik/instrumen lewat Wi-Fi yang sama.

### Yang berubah

{changes}

### Unduh dan pasang

- **Android (perangkat utama dan setiap pengirim suara):** `KaraokeLink-{version}.apk`, perlu Android 9 atau lebih baru; mengirim musik/instrumen perlu Android 10 atau lebih baru. Pasang APK yang sama di semua ponsel.
- **PC Windows x64 (perangkat utama):** pasang dengan `KaraokeLink-{version}-windows-x64-setup.exe`, atau jalankan langsung `KaraokeLink-{version}-windows-x64.exe` jika Microsoft Edge WebView2 sudah terpasang.
- **Mikrofon web (iPhone atau Android, hanya dengan perangkat utama PC):** tanpa instalasi. Pindai kode QR yang tampil di aplikasi PC.
- Perbarui perangkat utama dan semua pengirim suara ke versi yang sama. Pengirim 0.5 memerlukan perangkat utama 0.5.
- Pernah memasang versi pratinjau lama? Copot sekali (kunci tanda tangan berbeda). Rilis berikutnya bisa diperbarui langsung.
- Jika Windows menampilkan "Windows protected your PC", pilih **More info → Run anyway**. Periksa file dengan SHA256SUMS.txt (sertifikat penandatanganan kode sedang diproses).

### Perlu diketahui

- Satu perangkat utama mencampur hingga 8 kanal sekaligus. Pengirim mikrofon, pengirim musik/instrumen, dan mikrofon web berbagi 8 tempat ini, dan setiap kanal punya volume dan bisukan sendiri.
- Musik/instrumen merekam suara dari aplikasi lain di ponsel. Android meminta izin berbagi layar setiap kali terhubung (hanya audio yang dipakai), dan sebagian aplikasi memblokir perekaman.
- iPhone/Safari dipasangkan dengan PC lewat relay terenkripsi ujung ke ujung, jadi perlu internet beberapa detik saat pemasangan. Audionya tetap di jaringan lokal Anda.
- Semua perangkat harus di Wi-Fi/router yang sama. Wi-Fi tamu atau isolasi AP bisa membuat perangkat tidak saling terhubung.
- Di PC, izinkan KaraokeLink melalui Windows Firewall di jaringan Pribadi (Private) saat diminta.

Periksa unduhan dengan `SHA256SUMS.txt` (mencakup APK dan kedua file EXE).
