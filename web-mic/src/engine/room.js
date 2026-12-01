// Reads the pairing data the PC QR code carries in the URL fragment
// (#hosts=<private IPv4,...>&port=<tcp>&key=<64 hex>) and removes it from the address bar.
// It also recognises the Android main device's QR (#app&hosts=...), which only the app can use.
// After the first load the values live only in history.state, so a reload keeps working but
// the key never stays visible or ends up in bookmarks/screenshots of the address bar.

export function privateIPv4(host) {
  const parts = host.split('.'); if (parts.length !== 4 || !parts.every(v => /^\d{1,3}$/.test(v) && Number(v) <= 255 && String(Number(v)) === v)) return false;
  const [a, b] = parts.map(Number); return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

/** Pure parser: fragment (without '#') plus the previous history.state. */
export function parseRoom(fragment, previous) {
  const params = new URLSearchParams(fragment || '');
  previous = previous || {};
  const hosts = (params.get('hosts') || previous.hosts || '').split(',').filter(Boolean).slice(0, 8);
  const port = Number(params.get('port') || previous.port || 40103);
  const key = params.get('key') || previous.key || '';
  // `#app&hosts=...&port=40100` is the Android main device's "scan to connect" QR (docs/MIXER.md):
  // meant for the KaraokeLink app, never paired with here.
  const app = params.has('app');
  const valid = !app && hosts.length > 0 && hosts.every(privateIPv4) && Number.isInteger(port) && port >= 1024 && port <= 65535 && /^[0-9a-f]{64}$/.test(key);
  return { hosts, port, key, valid, app };
}

/** Parses the current location and, for a valid room, strips the fragment from the address bar. */
export function readRoom(location = window.location, history = window.history) {
  const room = parseRoom(location.hash.slice(1), history.state);
  if (room.valid) history.replaceState({ hosts: room.hosts.join(','), port: room.port, key: room.key }, '', location.pathname);
  return room;
}
