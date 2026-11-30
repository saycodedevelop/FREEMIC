# KaraokeLink HTTPS microphone

Static microphone page hosted on GitHub Pages (`origin.txt`). There is no backend or database of our own: the Windows host runs a small pairing server on LAN TCP port 40103 and keeps sessions in memory. Browsers that cannot reach that server directly (iPhone/Safari) pair through an end-to-end encrypted relay on the public ntfy.sh service; audio always flows directly over the LAN.

The PC QR fragment carries the host's private LAN IPv4 addresses, the port and a random 64-hex host key (`#hosts=...&port=40103&key=...`). The page removes the fragment from the address bar, accepts only private/link-local IPv4 hosts, probes `/health` on each listed address, then posts its WebRTC offer to `/connect` with the host key and a per-phone secret. Native desktop WebRTC receives PCM directly over the LAN with no STUN/TURN. Both devices must use the same router and the page must stay in the foreground.

The host only answers requests whose `Origin` is `https://saycodedevelop.github.io`, checks the bearer key in constant time, bounds body and SDP size and allows up to 8 microphones in total (shared with Android). Chrome on Android asks for the Local Network permission on first use in addition to the microphone permission.

## Encrypted pairing relay (iPhone/Safari)

Safari/WebKit blocks `https://` pages from calling `http://<LAN IP>` as mixed content, so the direct `/health` probe fails immediately there. The page then falls back to the relay (`src/engine/relay.js`, base URL `https://ntfy.sh`, one constant; the desktop side is `desktop/src-tauri/src/relay.rs` with its own single constant):

1. Both sides derive from the 32-byte QR key `K`: AES-256-GCM key `SHA-256("KaraokeLink relay key v1" || K)`, request topic `"kl" + hex(SHA-256("KaraokeLink relay topic v1" || K))[0..40]` and a per-phone reply topic `"kl" + hex(SHA-256("KaraokeLink relay reply v1" || K || id))[0..40]`.
2. The phone subscribes to its reply topic (EventSource, waits for `open`) before it starts the microphone, so an unreachable relay never starts capture. It then captures, creates the offer and publishes `{v:1,type:"connect",id,secret,offer,z,ts}` encrypted to the request topic.
3. The host keeps a subscription to the request topic while the web microphone runs (reconnecting with backoff and resuming from the last message id), decrypts, applies exactly the same checks as `/connect` (shared code: slot limit, same id + secret returns the same answer, different secret refused) and publishes `{v:1,type:"answer",id,answer}` or `{type:"error",error:"full"|"offline"|"connection"}` to the reply topic. Stop sends an encrypted `bye`.
4. A body is `base64url(12-byte random IV || ciphertext+tag)` with the topic name as GCM additional data. The plaintext is JSON, or `0x01 || deflate-raw(JSON)` when it would not fit ntfy's 4096-byte body limit (the phone says with `z:1` that it can inflate). Measured Edge data-channel offers are about 900 bytes of SDP (4 host candidates), about 1.5 KB as an encrypted connect message and about 1.1 KB for the answer, so compression is only a fallback for hosts with many interfaces; if it still does not fit, ICE-TCP candidates are dropped.

What the relay sees: topic names (hashes that do not reveal `K`), message sizes and timing, client IP addresses and opaque encrypted blobs. It cannot read or forge offers, answers or peer secrets. The host ignores anything that fails authentication, carries a timestamp older than 60 s or more than 30 s in the future, repeats an already accepted blob, or has a malformed id, secret or offer. Pairing over the relay needs internet on both the phone and the PC for those few seconds; if ntfy.sh is unreachable the LAN path keeps working and the PC dashboard only shows a soft note. Anonymous ntfy.sh use is rate limited per public IP (currently 250 messages per day and 60 requests per 5 minutes); one relay pairing costs 3 messages (connect, answer, bye), so a household sharing one public IP has roughly 80 iPhone pairings per day. Direct LAN pairing uses none.

## Structure

The page is a Vite + React + TypeScript app styled with Tailwind CSS v4 and shadcn/ui components (zinc dark tokens and the monochrome logo from `docs/MIXER.md` / `docs/brand/logo.svg`). Dark theme only. In the UI the PC is the main device ("เครื่องหลัก") and this phone is a sender in microphone mode.

- `src/engine/`: framework-agnostic modules with no DOM access: `mic-engine.js` (pairing, capture, KLA1 packets, mute/gain, level meter sink, wake lock, diagnostics), `relay.js` (encrypted pairing relay; byte-compatible with `desktop/src-tauri/src/relay.rs`), `room.js` (QR fragment parsing), `changelog.js`, `messages.js` (5 languages), `info.js`. The engine is created once outside React; the UI subscribes to a handful of state changes per session. Per-packet work (200/s) never touches React: the level meter is drawn at most once per animation frame straight into the DOM and diagnostics are read once a second while the panel is open.
- `public/`: `capture-worker.js` + `pcm-blocks.js` (direct MediaStreamTrackProcessor capture in a worker, Chromium) and `pcm-worklet.js` (AudioWorklet fallback, Safari), plus `favicon.svg`. They are plain same-origin files loaded relative to the page.
- `src/components/ui/`: shadcn/ui components (Button, Badge, Card, Slider, Sheet, Collapsible, Separator, NativeSelect). `src/App.tsx` and `src/components/` build the screen and the About / User manual / Version history sheets. All text is rendered as React text; nothing is inserted as HTML.

### Content Security Policy

`csp.mjs` holds the policy that `vite build` writes into `dist/index.html` (GitHub Pages cannot send headers): `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self' http: https://ntfy.sh; img-src 'self' data:; worker-src 'self'; media-src 'self' blob:; manifest-src 'self'; base-uri 'none'; form-action 'none'`. The build emits one external module script and one CSS file. React and Radix set styles only through the CSSOM, which CSP allows; the one Radix dependency that injects a `<style>` element (`react-remove-scroll-bar`, used for the sheet scroll lock) is aliased to `src/lib/remove-scroll-bar.ts`, which keeps its lock attribute and leaves the styling to the stylesheet. The language picker is a native `<select>` (Radix Select would inject a `<style>`). The browser test fails on any CSP violation.

## Development

Use Node 24+. `npm ci`, then:

- `npm run dev`: Vite dev server (without the CSP, which only goes into the production page).
- `npm run build`: type-checks, runs `vite build` (relative `base: './'`, so the same build works at `/FREEMIC/` on GitHub Pages and at `/` locally) and `scripts/build.mjs`, which adds `changelog.md` (from the repository `CHANGELOG.md`), `version.json` (`VERSION`, else `dev`, and the short `GITHUB_SHA`) and `.nojekyll` to `dist/`.
- `npm test`: engine, resampler, room parsing, changelog, i18n completeness (every key the components use, role names from `docs/MIXER.md`), CSP and, after a build, the `dist/` output. The relay test shares fixed vectors with the Rust unit tests so both implementations provably interoperate. These tests need no installed dependencies.
- `npm run test:browser` (after `npm run build`): end-to-end test of `dist/` in installed Edge (Windows default) or the Chromium at `BROWSER_PATH` (CI: `/usr/bin/google-chrome`) with fake media: direct LAN pairing with a stand-in PC host and real PCM over WebRTC on both the direct capture path and the forced AudioWorklet fallback (level meter, gain, mute/unmute, stop, diagnostics), pairing through a local mock relay with the LAN blocked, the relay-down error without capture, the sheets and no horizontal scroll or clipped text in all five languages at 360x740, and no CSP violations. `SCREENSHOT_DIR=<dir>` saves screenshots.

Pushing to `main` deploys through `.github/workflows/web-mic.yml` (npm ci, build, tests, browser test, upload `dist/`). Changing `origin.txt` or the host origin requires rebuilding the desktop app.
