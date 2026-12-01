// MEASURE from the PC (docs/PROTOCOL.md): "measure": true in pong replies while the PC measures
// this channel's latency; the page then sends the plain microphone and shows a notice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMeasure, MEASURE_TIMEOUT_MS } from '../src/engine/measure.js';
import { messages } from '../src/engine/messages.js';

test('pongs switch the plain-microphone mode on and off', () => {
  let now = 1000;
  const measure = createMeasure(() => now);
  assert.equal(measure.active(), false);
  assert.equal(measure.gain(0.4), 0.4, 'the user gain applies normally');
  assert.equal(measure.pong({ type: 'pong', t: 1 }), false, 'older hosts never send the field');
  assert.equal(measure.pong({ type: 'pong', t: 1, measure: true }), true);
  assert.equal(measure.active(), true);
  assert.equal(measure.gain(0.4), 1, 'unity gain while measuring');
  assert.equal(measure.gain(0), 1, 'even at 0 %');
  now += 1000;
  assert.equal(measure.pong({ type: 'pong', t: 2, measure: true }), false, 'repeats change nothing');
  assert.equal(measure.pong({ type: 'pong', t: 3 }), true, 'a pong without the field ends it');
  assert.equal(measure.active(), false);
  assert.equal(measure.gain(0.4), 0.4);
  for (const value of [{ measure: 'true' }, { measure: 1 }, null, undefined, {}]) {
    measure.pong(value);
    assert.equal(measure.active(), false, JSON.stringify(value));
  }
});

test('a host that goes quiet cannot leave the microphone unprocessed: 20 s safety timeout', () => {
  let now = 0;
  const measure = createMeasure(() => now);
  measure.pong({ measure: true });
  now += MEASURE_TIMEOUT_MS - 1;
  assert.equal(measure.active(), true);
  now += 1;
  assert.equal(measure.active(), false);
  assert.equal(MEASURE_TIMEOUT_MS, 20000);
  measure.pong({ measure: true });
  assert.equal(measure.reset(), true, 'stop ends it');
  assert.equal(measure.active(), false);
});

test('the notice is translated in every language and says to hold the phone still', () => {
  for (const [language, table] of Object.entries(messages)) {
    assert.ok(table.measuring?.trim(), language);
    assert.notEqual(table.measuring, table.live, language);
    assert.doesNotMatch(table.manualSound, /\b3\b/, language + ': the old 3-second wording is gone');
    assert.match(table.manualSound, /5/, language);
    assert.match(table.manualSound, /10/, language);
  }
  assert.equal(new Set(Object.values(messages).map(table => table.measuring)).size, 13);
});
