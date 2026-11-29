# KaraokeLink HTTPS microphone

Public microphone UI and temporary SDP pairing API for the Windows host. A current PC QR supplies a room ID and join token in its fragment. The page removes the fragment from the address bar and starts capture only after a user taps Start. No audio is uploaded to this service. Native desktop WebRTC receives PCM directly over the LAN with no STUN/TURN. Both devices must use the same router and the page must remain in the foreground.

Use Node 24+. Run npm test for pairing and resampling tests; npm run build emits a standalone Worker ESM into dist/server/index.js with embedded assets. Drizzle schema is in db/; use npm ci and npm run db:generate when changing schema. Generated migrations are applied through Sites deployment packaging; no tables are created during API requests. D1 binding is DB in .openai/hosting.json.

The API uses random host/join keys and per-phone secrets, stores SHA-256 authorization hashes, bounds body and SDP size, limits two pending peers per room, and expires rooms after two minutes without host refresh. SDP can contain local network addresses and is transient pairing data. Keep QR invitations private. The UI uses same-origin assets, no analytics, a restrictive CSP and microphone-only permissions.

Publish using the Sites source helper with the persisted identity and a separate ignored checkout, then save/deploy the exact pushed source and archive. Preserve the public audience unless the owner requests a change. Sites manages the Worker runtime, database binding, migrations and platform logs; no standalone Wrangler deployment is configured. Never save source write credentials or bypass tokens here. Changing origin.txt requires rebuilding the desktop app.

Browser smoke tests live in desktop/tests/browser.cjs and use installed Edge with fake media; set BROWSER_PATH to another Chromium executable if needed. They do not access a real microphone.
