# KaraokeLink HTTPS microphone

Static microphone page hosted on GitHub Pages (`origin.txt`). There is no backend or database: the Windows host runs a small pairing server on LAN TCP port 40103 and keeps sessions in memory.

The PC QR fragment carries the host's private LAN IPv4 addresses, the port and a random 64-hex host key (`#hosts=...&port=40103&key=...`). The page removes the fragment from the address bar, accepts only private/link-local IPv4 hosts, probes `/health` on each listed address, then posts its WebRTC offer to `/connect` with the host key and a per-phone secret. Native desktop WebRTC receives PCM directly over the LAN with no STUN/TURN. Both devices must use the same router and the page must stay in the foreground.

The host only answers requests whose `Origin` is `https://saycodedevelop.github.io`, checks the bearer key in constant time, bounds body and SDP size and allows up to 8 microphones in total (shared with Android). Chrome on Android asks for the Local Network permission on first use in addition to the microphone permission; if it is denied the page shows how to fix it and does not start capture. Android/Chrome is the supported target; iPhone/Safari is not verified.

Use Node 24+. `npm test` runs the resampling tests and `npm run build` copies `public/` to `dist/`. Pushing to `main` deploys through `.github/workflows/web-mic.yml`. Changing `origin.txt` or the host origin requires rebuilding the desktop app.

Browser smoke tests live in desktop/tests/browser.cjs and use installed Edge with fake media; set BROWSER_PATH to another Chromium executable if needed.
