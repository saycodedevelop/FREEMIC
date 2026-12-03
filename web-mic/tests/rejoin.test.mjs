// The PC disconnected this microphone (docs/PROTOCOL.md "KICK and cooldowns"): parsing of
// {"error":"kicked","seconds":N}, the countdown and its wording in all 14 languages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MAX_REJOIN_SECONDS, createCountdown, parseKick } from '../src/engine/rejoin.js';
import { messages } from '../src/engine/messages.js';

test('a kicked error carries whole seconds 0..3600; anything else is not a kick', () => {
  assert.equal(parseKick({ error: 'kicked', seconds: 30 }), 30);
  assert.equal(parseKick({ error: 'kicked', seconds: 0 }), 0, '0: rejoin at once');
  assert.equal(parseKick({ error: 'kicked', seconds: MAX_REJOIN_SECONDS }), 3600);
  for (const value of [
    { error: 'kicked', seconds: 3601 }, { error: 'kicked', seconds: -1 }, { error: 'kicked', seconds: 1.5 },
    { error: 'kicked', seconds: '30' }, { error: 'kicked' }, { error: 'kicked', seconds: NaN }, { error: 'kicked', seconds: Infinity },
    { error: 'full', seconds: 30 }, { error: 'full' }, { type: 'pong', t: 1 }, null, undefined, 'kicked', 30,
  ]) assert.equal(parseKick(value), null, JSON.stringify(value));
});

test('the countdown rounds up, ends on time and can start over or stop', () => {
  let now = 1000;
  const countdown = createCountdown(() => now);
  assert.equal(countdown.remaining(), null);
  assert.equal(countdown.due(), false);
  countdown.start(30);
  assert.equal(countdown.active(), true);
  assert.equal(countdown.remaining(), 30);
  now += 1; assert.equal(countdown.remaining(), 30, 'whole seconds rounded up');
  now += 999; assert.equal(countdown.remaining(), 29);
  now += 28_500; assert.equal(countdown.remaining(), 1); assert.equal(countdown.due(), false);
  now += 500; assert.equal(countdown.remaining(), 0); assert.equal(countdown.due(), true);
  now += 5000; assert.equal(countdown.remaining(), 0, 'never negative');
  // Kicked again after pairing (still blocked): it simply starts over.
  countdown.start(10); assert.equal(countdown.remaining(), 10); assert.equal(countdown.due(), false);
  countdown.stop(); assert.equal(countdown.remaining(), null); assert.equal(countdown.due(), false); assert.equal(countdown.active(), false);
  // 0 is due at once.
  countdown.start(0); assert.equal(countdown.due(), true); assert.equal(countdown.remaining(), 0);
});

test('the countdown text follows docs/MIXER.md "rejoin" in every language', () => {
  const doc = fs.readFileSync(path.join(import.meta.dirname, '..', '..', 'docs', 'MIXER.md'), 'utf8');
  const row = (name) => doc.match(new RegExp('^\\| ' + name + ' \\| (.+) \\|$', 'm'))[1].split(' | ');
  const columns = row('key'), terms = row('rejoin');
  assert.equal(terms.length, 14);
  columns.forEach((language, index) => {
    assert.equal(messages[language].rejoin, terms[index].replace('%d', '{seconds}'), language + '.rejoin');
    assert.ok(messages[language].rejoinHint.trim() && messages[language].manualRejoin.trim(), language);
    assert.ok(messages[language].manualRejoin.includes(messages[language].stop), language + ': the manual names the Stop button');
  });
  assert.equal(new Set(Object.values(messages).map(table => table.rejoinHint)).size, 14, 'translated, not copied');
});

test('the engine stops sending, keeps the capture and pairs again by itself after a kick', () => {
  const engine = fs.readFileSync(path.join(import.meta.dirname, '..', 'src', 'engine', 'mic-engine.js'), 'utf8');
  // Only a valid kick waits; other errors stop as before (older PCs, "full").
  assert.match(engine, /const seconds = parseKick\(value\);\s*if \(seconds !== null\) kicked\(seconds\); else stop\(/);
  // The kick drops only the link (no bye: the PC already removed the session), never the capture.
  const kicked = engine.slice(engine.indexOf('function kicked('), engine.indexOf('async function relink('));
  assert.match(kicked, /dropLink\(false\)/);
  assert.doesNotMatch(kicked, /getTracks|terminate\(|\.close\(\)|stop\(/);
  // Re-pairing never asks for the microphone or an AudioContext again (no user gesture needed).
  const relink = engine.slice(engine.indexOf('async function relink('), engine.indexOf('// Per-second snapshot'));
  assert.match(relink, /await pair\(epoch\)[\s\S]*await connectLink\(epoch\)/);
  assert.doesNotMatch(relink, /getUserMedia|createContext|startDirect|startWorklet/);
  // A link is ignored once dropped, so its close never stops the waiting page (0.8.6: a live
  // link's close reconnects, see reconnect.test.mjs).
  assert.match(engine, /data\.onclose = \(\) => \{ if \(mine\(\)\) lost\(epoch\); \};/);
});
