// KaraokeLink end-to-end encrypted pairing relay (browser side).
//
// Used only when the page cannot reach the PC host directly over the LAN (for example
// iPhone/Safari, which blocks https -> http LAN requests as mixed content). Only the small
// WebRTC offer/answer exchange goes through the relay; microphone audio still flows over
// WebRTC directly on the LAN.
//
// What the relay (public ntfy.sh, no account) can see: two topic names derived from the QR
// key with SHA-256 (they do not reveal the key), message sizes, timing, client IP addresses
// and opaque AES-256-GCM blobs. It cannot read or forge offers, answers or peer secrets,
// because the key only travels inside the QR code. The topic string is the GCM additional
// data, so a blob cannot be replayed into another topic; the PC also rejects stale
// timestamps and duplicate messages.
//
// Wire format (must match desktop/src-tauri/src/relay.rs):
//   enc key      = SHA-256("KaraokeLink relay key v1"   || K)
//   request      = "kl" + hex(SHA-256("KaraokeLink relay topic v1" || K))[0..40]
//   reply(id)    = "kl" + hex(SHA-256("KaraokeLink relay reply v1" || K || utf8(id)))[0..40]
//   body         = base64url_nopad(IV[12] || AES-256-GCM(plaintext, aad = utf8(topic)))
//   plaintext    = UTF-8 JSON (first byte "{"), or 0x01 || deflate-raw(JSON) when compressed.
globalThis.KaraokeRelay = (() => {
  'use strict';
  const BASE = 'https://ntfy.sh';
  const LIMIT = 4096; // ntfy.sh turns larger bodies into attachments
  const COMPRESSED = 1;
  const text = new TextEncoder(), utf8 = new TextDecoder();
  const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const unhex = (value) => { if (!/^([0-9a-f]{2})+$/.test(value)) throw new Error('relay'); return Uint8Array.from(value.match(/../g), (h) => parseInt(h, 16)); };
  const concat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
  const sha = async (...parts) => new Uint8Array(await crypto.subtle.digest('SHA-256', concat(...parts)));
  const b64url = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64url = (value) => {
    if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('relay');
    const s = atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  };
  const transform = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  const canCompress = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

  async function derive(keyHex) {
    const k = unhex(keyHex); if (k.length !== 32) throw new Error('relay');
    const raw = await sha(text.encode('KaraokeLink relay key v1'), k);
    const key = await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
    const topic = 'kl' + hex(await sha(text.encode('KaraokeLink relay topic v1'), k)).slice(0, 40);
    const replyTopic = async (id) => 'kl' + hex(await sha(text.encode('KaraokeLink relay reply v1'), k, text.encode(id))).slice(0, 40);
    return { key, topic, replyTopic };
  }
  async function seal(keys, topic, plaintext, iv = crypto.getRandomValues(new Uint8Array(12))) {
    const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(topic) }, keys.key, plaintext));
    return b64url(concat(iv, sealed));
  }
  async function open(keys, topic, body) {
    const bytes = unb64url(body); if (bytes.length < 12 + 16 + 1) throw new Error('relay');
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: text.encode(topic) }, keys.key, bytes.slice(12)));
  }
  // Encrypts a JSON value, compressing only when the plain form would exceed the relay limit.
  async function encode(keys, topic, value) {
    const plain = text.encode(JSON.stringify(value));
    let body = await seal(keys, topic, plain);
    if (body.length <= LIMIT) return body;
    if (canCompress()) {
      body = await seal(keys, topic, concat(Uint8Array.of(COMPRESSED), await transform(plain, new CompressionStream('deflate-raw'))));
      if (body.length <= LIMIT) return body;
    }
    throw new Error('size');
  }
  async function decode(keys, topic, body) {
    let bytes = await open(keys, topic, body);
    if (bytes[0] === COMPRESSED) { if (!canCompress()) throw new Error('relay'); bytes = await transform(bytes.slice(1), new DecompressionStream('deflate-raw')); }
    return JSON.parse(utf8.decode(bytes));
  }
  async function post(topic, body, signal, keepalive = false) {
    // A string body is sent as text/plain, a CORS "simple" request with no preflight.
    const response = await fetch(BASE + '/' + topic, { method: 'POST', body, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive, signal });
    if (!response.ok) throw new Error('relay');
  }
  function timeoutSignal(ms) { if (AbortSignal.timeout) return AbortSignal.timeout(ms); const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; }

  // Opens the per-phone reply subscription first (resolves once the relay confirms it), so
  // the answer can never be published before anyone listens.
  async function session(keyHex, id, { openTimeout = 8000 } = {}) {
    if (!globalThis.crypto?.subtle || typeof EventSource !== 'function') throw new Error('relay');
    const keys = await derive(keyHex); const reply = await keys.replyTopic(id);
    const since = Math.floor(Date.now() / 1000) - 10; // reconnects re-deliver a cached answer
    const source = new EventSource(BASE + '/' + reply + '/sse?since=' + since);
    const waiting = [];
    let closed = false;
    const close = () => { if (closed) return; closed = true; source.close(); for (const w of waiting.splice(0)) w.reject(new Error('relay')); };
    source.onmessage = async (event) => {
      let value;
      try {
        const message = JSON.parse(event.data);
        if (message.event !== 'message' || typeof message.message !== 'string') return;
        value = await decode(keys, reply, message.message);
      } catch { return; } // not ours or tampered: ignore
      if (value?.v !== 1 || value.id !== id) return;
      for (const w of waiting.splice(0)) w.resolve(value);
    };
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { close(); reject(new Error('relay')); }, openTimeout);
      source.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
      source.onerror = () => { if (source.readyState === EventSource.CLOSED) { clearTimeout(timer); close(); reject(new Error('relay')); } };
    });
    return {
      close,
      async request(value, timeout = 15000) {
        if (closed) throw new Error('relay');
        const answer = new Promise((resolve, reject) => { waiting.push({ resolve, reject }); setTimeout(() => reject(new Error('relayTimeout')), timeout); });
        answer.catch(() => {});
        await post(keys.topic, await encode(keys, keys.topic, { v: 1, ...value, ts: Date.now() }), timeoutSignal(10000));
        return answer;
      },
    };
  }
  async function send(keyHex, value) {
    const keys = await derive(keyHex);
    // keepalive lets a "bye" sent from pagehide outlive the page.
    await post(keys.topic, await encode(keys, keys.topic, { v: 1, ...value, ts: Date.now() }), timeoutSignal(10000), true);
  }
  return { BASE, LIMIT, canCompress, derive, seal, open, encode, decode, session, send, hex, unhex, b64url, unb64url };
})();
