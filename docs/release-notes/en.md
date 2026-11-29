Wireless microphones and a karaoke player for Android phones on the same Wi-Fi.

### What's changed

{changes}

### Download and install

- Download `KaraokeLink-{version}.apk` from the assets below. Requires Android 9 or later.
- Windows x64: install the PC host with `KaraokeLink-{version}-windows-x64-setup.exe`, or run `KaraokeLink-{version}-windows-x64.exe` directly with WebView2 installed. Connect up to 8 microphones (Android app or browser) on the same Wi-Fi.
- Install the same APK on the player and every microphone phone. One player supports up to 8 microphones at once.
- Old preview builds require one uninstall because their signing key differs. Later official releases can update in place.

### Validation

The publishing workflow checks Android build/lint, player UI, microphone foreground service, discovery and multi-microphone behavior, plus C++ sanitizer tests and jitter/clock-drift simulations.
Bluetooth quality, battery management, and simultaneous audio still need verification on real devices.

Publication also requires the Windows build, Rust formatting/Clippy and protocol/native audio tests.

Use `SHA256SUMS.txt` to verify the APK and both EXE files.
