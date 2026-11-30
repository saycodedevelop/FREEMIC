A wireless karaoke mixer made of phones. One Android phone or Windows PC is the main device connected to the speaker and mixes up to 8 channels; other phones are senders that send their microphone or music & instruments over the same Wi-Fi.

### What's changed

{changes}

### Download and install

- **Android (main device and every sender):** `KaraokeLink-{version}.apk`. Android 9 or later; sending music & instruments needs Android 10 or later. Install the same APK on all phones.
- **Windows x64 PC (main device):** install with `KaraokeLink-{version}-windows-x64-setup.exe`, or run `KaraokeLink-{version}-windows-x64.exe` directly if Microsoft Edge WebView2 is already installed.
- **Web microphone (iPhone or Android, PC main device only):** nothing to install. Scan the QR code shown in the PC app.
- Update the main device and every sender to the same version. A 0.5 sender needs a 0.5 main device.
- Coming from an old preview build? Uninstall it once (different signing key). Later releases update in place.
- If Windows shows "Windows protected your PC", choose **More info → Run anyway**. Verify the file with SHA256SUMS.txt (code-signing certificate in progress).

### Good to know

- One main device mixes up to 8 channels at once. Microphone senders, music & instruments senders and web microphones share those 8 places, and each channel has its own volume and mute.
- Music & instruments captures audio from other apps on the phone. Android asks to share the screen on every connection (only the audio is used), and some apps block capture.
- iPhone/Safari pairs with the PC through an end-to-end encrypted relay, so it needs internet for a few seconds while pairing. The audio itself stays on your local network.
- All devices must be on the same Wi-Fi/router. Guest Wi-Fi or AP isolation can block them from reaching each other.
- On the PC, allow KaraokeLink through Windows Firewall on Private networks when asked.

Check downloads against `SHA256SUMS.txt` (covers the APK and both EXE files).
