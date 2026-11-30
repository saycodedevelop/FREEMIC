import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
// relay.js only needs browser globals node also has (WebCrypto, CompressionStream, TextEncoder).
import { KaraokeRelay as R } from '../src/engine/relay.js';
import { CSP } from '../csp.mjs';
const bytes = (value) => new TextEncoder().encode(value);
const iv = (start) => Uint8Array.from({ length: 12 }, (_, i) => start + i);

// Shared with desktop/src-tauri/src/relay.rs (`interop_vectors`). Both sides must produce
// and accept exactly these values.
const VECTOR = {
  key: '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f',
  id: '11111111-1111-4111-8111-111111111111',
  requestTopic: 'kl12b82b8d2cc41278745cd5808e7b83fbe2f13925',
  replyTopic: 'kl589d6cf4f12785efabe9914fe737b9e2e63ce9dd',
  bye: '{"v":1,"type":"bye","id":"11111111-1111-4111-8111-111111111111","secret":"' + 'b'.repeat(64) + '","ts":1700000000000}',
  byeBody: 'oKGio6SlpqeoqaqrRzrK-VaQHZmmi3ejpb7xtL4DwCJmJ7FWdejQFjRhDRq5UFrPI0XQmaS-6O2fdOQe7BGBBFO8Be5MWeqb3V7nvJbFiDvrRGrjDkIq1sZxzoeNypR68KC48ecqbbbdoz2Pn9pKxX0DjcViTXC4d833pMOI8NGmak3NG66IQ2E9Oq-DPtxYL_K55-DkZJFmQxRKfIu0GwLyu1eO60FlJ-2NO_tbrSVwZmwfLfw1KcWhTw',
  error: '{"v":1,"type":"error","id":"11111111-1111-4111-8111-111111111111","error":"full"}',
  errorBody: 'sLGys7S1tre4ubq7Bdlq1D7iq0-c8cba3AerGIIeI-yGpBsp6Bojcs0_R01CP96UXzNMHLmhtDWN2B4f6kHe9qYRZTfT4_ouD_XKg5xBVk9DAlw_rBrd1zYMtcknqAj1RASgw2gpATXrWdCkGg',
  // 0x01 || deflate-raw(answer JSON), as the PC sends a large answer to a phone that offered z:1.
  compressedBody: 'wMHCw8TFxsfIycrL8gBO8I8djYCZ7PKhlSlJicrQZt-xY1CR_44u-HYv281qkaMHOzDnefU-D1SIlV6fA5sXzTMbvgEFK1eO5rDvQi8nzROUhuv0U86PDVwC',
  compressedAnswer: 'v=0\r\n'.repeat(40),
};

test('derives the same topics and ciphertexts as the Rust host', async () => {
  const keys = await R.derive(VECTOR.key);
  assert.equal(keys.topic, VECTOR.requestTopic);
  assert.equal(await keys.replyTopic(VECTOR.id), VECTOR.replyTopic);
  assert.match(keys.topic, /^kl[0-9a-f]{40}$/);
  assert.ok(!keys.topic.includes(VECTOR.key.slice(0, 8)));
  assert.equal(await R.seal(keys, keys.topic, bytes(VECTOR.bye), iv(0xa0)), VECTOR.byeBody);
  assert.equal(await R.seal(keys, VECTOR.replyTopic, bytes(VECTOR.error), iv(0xb0)), VECTOR.errorBody);
  assert.deepEqual(await R.decode(keys, keys.topic, VECTOR.byeBody), JSON.parse(VECTOR.bye));
  const answer = await R.decode(keys, VECTOR.replyTopic, VECTOR.compressedBody);
  assert.deepEqual(answer, { v: 1, type: 'answer', id: VECTOR.id, answer: VECTOR.compressedAnswer });
});

test('rejects tampered bodies, wrong topics (AAD) and wrong keys', async () => {
  const keys = await R.derive(VECTOR.key);
  const flipped = VECTOR.byeBody.slice(0, 40) + (VECTOR.byeBody[40] === 'A' ? 'B' : 'A') + VECTOR.byeBody.slice(41);
  await assert.rejects(R.decode(keys, keys.topic, flipped));
  await assert.rejects(R.decode(keys, VECTOR.replyTopic, VECTOR.byeBody));
  await assert.rejects(R.decode(await R.derive('ff'.repeat(32)), keys.topic, VECTOR.byeBody));
  await assert.rejects(R.decode(keys, keys.topic, 'not base64!'));
  await assert.rejects(R.decode(keys, keys.topic, 'AAAA'));
  await assert.rejects(R.derive('abc'));
});

test('keeps realistic offers uncompressed and compresses only oversized ones under the 4096-byte limit', async () => {
  const keys = await R.derive(VECTOR.key);
  // Real Edge data-channel offer with 4 host candidates measured at 898 bytes.
  const candidate = (n) => 'a=candidate:' + (2368091480 + n) + ' 1 udp 2122260223 192.168.1.' + n + ' 6246' + (n % 10) + ' typ host generation 0 network-id ' + n + '\r\n';
  const sdp = (count) => 'v=0\r\no=- 8269506745053401262 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\na=group:BUNDLE 0\r\nm=application 62466 UDP/DTLS/SCTP webrtc-datachannel\r\n' + Array.from({ length: count }, (_, n) => candidate(n)).join('') + 'a=ice-ufrag:WUwI\r\na=ice-pwd:9Qa9GhWDbiKjZt1ZfmAO34uy\r\na=fingerprint:sha-256 ' + 'C6:'.repeat(31) + 'CD\r\na=setup:actpass\r\na=mid:0\r\na=sctp-port:5000\r\n';
  const message = (count) => ({ v: 1, type: 'connect', id: VECTOR.id, secret: 'c'.repeat(64), offer: sdp(count), z: 1, ts: Date.now() });
  const small = await R.encode(keys, keys.topic, message(4));
  assert.ok(small.length < 2000, small.length);
  assert.notEqual((await R.open(keys, keys.topic, small))[0], 1, 'small offers stay plain JSON');
  const large = await R.encode(keys, keys.topic, message(40));
  assert.ok(large.length <= R.LIMIT, large.length);
  assert.equal((await R.open(keys, keys.topic, large))[0], 1, 'large offers are compressed');
  assert.equal((await R.decode(keys, keys.topic, large)).offer, sdp(40));
  const random = { v: 1, offer: R.hex(crypto.getRandomValues(new Uint8Array(4000))) };
  await assert.rejects(R.encode(keys, keys.topic, random), /size/);
});

test('the CSP allows only ntfy.sh as the extra connect origin and the relay has one base URL', () => {
  assert.match(CSP, /connect-src 'self' http: https:\/\/ntfy\.sh(;|$)/);
  assert.equal(R.BASE, 'https://ntfy.sh');
  const source = fs.readFileSync(new URL('../src/engine/relay.js', import.meta.url), 'utf8');
  assert.equal(source.match(/https:\/\/ntfy\.sh/g).length, 1, 'one constant, rewritten by the browser test');
  assert.match(fs.readFileSync(new URL('../src/engine/mic-engine.js', import.meta.url), 'utf8'), /import \{ KaraokeRelay \} from '\.\/relay\.js'/);
});
