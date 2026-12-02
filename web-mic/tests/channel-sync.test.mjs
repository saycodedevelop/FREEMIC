// Shared channel settings with the PC (docs/PROTOCOL.md "STATE / SET"): the page asks ("set" in
// its pings), the PC answers ("state" in a pong) and its state wins once it has seen the request.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createChannelSync, parseState, DEFAULTS, MIN_GAP_MS } from '../src/engine/channel-sync.js';
import { messages } from '../src/engine/messages.js';

const state = (v, ack, values = {}) => ({ v, ack, ...DEFAULTS, ...values });

test('states are validated', () => {
  assert.deepEqual(parseState(state(2, 1, { gain: 1.234 })), { version: 2, ack: 1, state: { ...DEFAULTS, gain: 1.23 } });
  for (const bad of [null, 5, {}, { ...state(1, 0), muted: 'yes' }, { ...state(1, 0), gain: 3 }, { ...state(1, 0), bass: NaN },
    { ...state(1, 0), reverb: '0.5' }, { ...state(-1, 0) }, { ...state(1.5, 0) }, { ...state(1, 2 ** 31) }]) {
    assert.equal(parseState(bad), null, JSON.stringify(bad));
  }
});

test('the echo is optional: a 0.8 PC sends it, a 0.7 PC does not', () => {
  assert.deepEqual(parseState(state(2, 1, { echo: 0.456 })).state, { ...DEFAULTS, echo: 0.46 });
  assert.equal('echo' in parseState(state(2, 1)).state, false);
  for (const echo of [1.5, -0.1, '0.3', NaN, null]) assert.equal(parseState(state(2, 1, { echo })), null, String(echo));
  const sync = createChannelSync(() => 0);
  sync.pong(state(1, 0, { echo: 0.2 }));
  sync.request({ echo: 0.333 });
  assert.deepEqual(sync.set(), { id: 1, echo: 0.33 });
  assert.equal(sync.state().echo, 0.33);
  sync.pong(state(2, 1, { echo: 0.33 }));
  assert.deepEqual(sync.state(), { ...DEFAULTS, echo: 0.33 });
});

test('announces until the PC answers, then is silent until something changes', () => {
  let now = 0;
  const sync = createChannelSync(() => now);
  assert.equal(sync.supported(), false);
  assert.deepEqual(sync.set(), { id: 0 });
  assert.deepEqual(sync.set(), { id: 0 }, 'repeated with every ping until a state arrives');
  assert.equal(sync.pong(state(1, 0, { gain: 1.5 })), true);
  assert.equal(sync.supported(), true);
  assert.equal(sync.state().gain, 1.5);
  assert.equal(sync.set(), null, 'nothing to ask');
  assert.equal(sync.wait(), null);
  assert.equal(sync.pong(undefined), false, 'pongs without state change nothing');
});

test('requests show at once, go out at most every 100 ms, and the PC wins once it saw them', () => {
  let now = 0;
  const sync = createChannelSync(() => now);
  sync.set(); sync.pong(state(1, 0));
  now = 1000;
  sync.request({ gain: 1.7, reverb: 0.333 });
  assert.deepEqual(sync.state(), { ...DEFAULTS, gain: 1.7, reverb: 0.33 });
  assert.equal(sync.wait(), 0);
  assert.deepEqual(sync.set(), { id: 1, gain: 1.7, reverb: 0.33 });
  now = 1040; sync.request({ gain: 1.8 });
  assert.equal(sync.wait(), MIN_GAP_MS - 40, 'a drag: the next request waits for the 100 ms limit');
  // A state from before the request keeps the page's value on screen (no jumping back).
  assert.equal(sync.pong(state(1, 0, { gain: 1 })), false);
  assert.equal(sync.state().gain, 1.8);
  now = 1100;
  assert.deepEqual(sync.set(), { id: 2, gain: 1.8, reverb: 0.33 });
  assert.deepEqual(sync.set(), { id: 2, gain: 1.8, reverb: 0.33 }, 'repeated with pings until confirmed');
  assert.equal(sync.pong(state(0, 2, { gain: 0.1 })), false, 'older (reordered) states are ignored');
  sync.pong(state(2, 2, { gain: 1.8, reverb: 0.33 }));
  assert.equal(sync.set(), null, 'confirmed');
  // The PC changes it later: the PC's value is shown, nothing goes back (no loop).
  assert.equal(sync.pong(state(3, 2, { gain: 0.5, reverb: 0.33, muted: true })), true);
  assert.deepEqual(sync.state(), { ...DEFAULTS, gain: 0.5, reverb: 0.33, muted: true });
  assert.equal(sync.set(), null);
  sync.request({ bogus: 1, gain: NaN });
  assert.equal(sync.wait(), null, 'invalid requests are dropped');
  sync.reset();
  assert.equal(sync.supported(), false);
  assert.deepEqual(sync.set(), { id: 0 });
});

test('converges over a lossy, reordering link without ping-pong', () => {
  let seed = 3;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let round = 0; round < 20; round++) {
    let now = 0, version = 0, ack = 0, sent = null, sentAt = -Infinity;
    let pc = { ...DEFAULTS };
    const page = createChannelSync(() => now);
    let messages = 0;
    for (; now <= 20000; now += 50) {
      if (now < 8000 && random() < 0.05) page.request({ gain: Math.round(random() * 200) / 100, muted: random() < 0.5 });
      if (now < 8000 && random() < 0.05) pc = { ...pc, bass: Math.round(random() * 24 - 12), muted: random() < 0.5 };
      // The page pings once a second and right after a change (100 ms limit).
      const wait = page.wait();
      if (now % 1000 === 0 || wait === 0) {
        const set = page.set();
        messages++;
        if (set && random() > 0.4) {
          if (set.id > ack) { ack = set.id; const { id, ...changes } = set; pc = { ...pc, ...changes }; }
        }
        // The pong carries the state when it changed or every 3 s (the PC's rules).
        const changed = JSON.stringify(pc) !== JSON.stringify(sent);
        if (changed || set || now - sentAt >= 3000) {
          if (changed) version++;
          sent = { ...pc }; sentAt = now;
          if (random() > 0.4) page.pong({ v: version, ack, ...pc });
        }
      }
    }
    assert.deepEqual(page.state(), pc, 'round ' + round);
    assert.ok(messages < 400, 'round ' + round + ': ' + messages);
    assert.equal(page.set(), null, 'round ' + round + ': nothing left to ask');
  }
});

test('the hints and control names are translated in every language', () => {
  for (const [language, table] of Object.entries(messages)) {
    for (const key of ['gain', 'bass', 'treble', 'reverb', 'echo', 'channelHint', 'adjustOnMain', 'mutedByHost', 'manualMute']) assert.ok(table[key]?.trim(), language + '.' + key);
    assert.ok(table.mutedByHost.includes(table.unmute), language + ': names the Unmute button');
  }
  assert.equal(new Set(Object.values(messages).map(table => table.mutedByHost)).size, 13);
});
