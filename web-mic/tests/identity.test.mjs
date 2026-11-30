// Web microphone identity: device id persistence, name rules, and the engine's hello on the
// data channel (with fake browser APIs, no network or audio).
import { test } from 'node:test';
import assert from 'node:assert/strict';

class MemoryStorage {
  constructor() { this.map = new Map(); }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); }
  removeItem(key) { this.map.delete(key); }
}
const storage = new MemoryStorage();
Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });

const identity = await import('../src/engine/identity.js');

test('device id is random, valid and persisted', () => {
  const store = new MemoryStorage();
  const id = identity.deviceId(store);
  assert.match(id, /^[0-9a-f]{32}$/);
  assert.equal(identity.deviceId(store), id);
  assert.equal(store.getItem(identity.DEVICE_ID_KEY), id);
  assert.notEqual(identity.deviceId(new MemoryStorage()), id);
  // A damaged value is replaced.
  store.setItem(identity.DEVICE_ID_KEY, 'bad id!');
  assert.match(identity.deviceId(store), /^[0-9a-f]{32}$/);
  // Storage that throws (private mode): still an id, stable for this page.
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() {} };
  assert.match(identity.deviceId(broken), /^[0-9a-f]{32}$/);
  assert.match(identity.deviceId(null), /^[0-9a-f]{32}$/);
  assert.equal(identity.deviceId(null), identity.deviceId(null));
});

test('name defaults to "Web mic" plus a short id and follows the host rules', () => {
  const store = new MemoryStorage();
  const id = identity.deviceId(store);
  assert.equal(identity.micName(store), 'Web mic ' + id.slice(0, 4).toUpperCase());
  assert.equal(identity.setMicName('  Nok‮  the\n\tsinger\u0000 ', store), 'Nok the singer');
  assert.equal(identity.micName(store), 'Nok the singer');
  assert.equal([...identity.setMicName('🎤'.repeat(40), store)].length, identity.MAX_NAME_CHARS);
  assert.equal(identity.cleanName('a'.repeat(31) + ' bcd'), 'a'.repeat(31));
  assert.equal(identity.setMicName('   ', store), 'Web mic ' + id.slice(0, 4).toUpperCase());
  assert.equal(store.getItem(identity.NAME_KEY), null);
  assert.deepEqual(JSON.parse(identity.helloMessage(store)), { type: 'hello', deviceId: id, name: 'Web mic ' + id.slice(0, 4).toUpperCase() });
  assert.ok(identity.helloMessage(store).length < 504);
});

test('typing is limited to 32 characters; the saved name is trimmed and survives a reload', () => {
  const store = new MemoryStorage();
  assert.equal(identity.limitNameInput('a'.repeat(40)), 'a'.repeat(32));
  assert.equal(identity.limitNameInput('Nok '), 'Nok ', 'a trailing space can still be typed');
  assert.equal([...identity.limitNameInput('🎤'.repeat(40))].length, 32, 'counts characters, not UTF-16 units');
  assert.equal(identity.limitNameInput('นกน้อย'), 'นกน้อย');
  assert.equal(identity.limitNameInput(undefined), '');
  assert.equal(identity.setMicName('   คุณนก   ร้องเพลง  ', store), 'คุณนก ร้องเพลง');
  assert.equal(store.getItem(identity.NAME_KEY), 'คุณนก ร้องเพลง');
  // A later page load (same storage) reads the same name and device id.
  const id = identity.deviceId(store);
  assert.equal(identity.micName(store), 'คุณนก ร้องเพลง');
  assert.deepEqual(JSON.parse(identity.helloMessage(store)), { type: 'hello', deviceId: id, name: 'คุณนก ร้องเพลง' });
  assert.equal(identity.setMicName(identity.limitNameInput('x'.repeat(31) + '   y'), store), 'x'.repeat(31));
});

// ---- Engine with fake browser APIs ----
const channels = [];
class FakeChannel {
  constructor() { this.readyState = 'connecting'; this.sent = []; this.bufferedAmount = 0; channels.push(this); }
  send(data) { this.sent.push(data); }
  close() { this.readyState = 'closed'; }
}
class FakePeer {
  constructor() { this.iceGatheringState = 'complete'; this.connectionState = 'new'; this.localDescription = null; }
  createDataChannel() { this.channel = new FakeChannel(); return this.channel; }
  async createOffer() { return { type: 'offer', sdp: 'offer' }; }
  async setLocalDescription(description) { this.localDescription = description; }
  async setRemoteDescription() {
    // The host answers; the data channel opens and the host assigns the session.
    queueMicrotask(() => {
      this.channel.readyState = 'open';
      this.channel.onopen?.();
      this.channel.onmessage?.({ data: JSON.stringify({ session: 42 }) });
    });
  }
  close() {}
}
class FakeContext {
  constructor() { this.sampleRate = 48000; this.baseLatency = 0; this.outputLatency = 0; this.destination = {}; this.audioWorklet = { addModule: async () => {} }; }
  async resume() {}
  async close() {}
  createGain() { return { gain: { value: 1 }, connect: (node) => node }; }
  createMediaStreamSource() { return { connect: (node) => node }; }
}
class FakeWorkletNode { constructor() { this.port = {}; } connect(node) { return node; } disconnect() {} }
const track = { stop() {}, getSettings() { return {}; }, readyState: 'live' };
globalThis.document = { visibilityState: 'visible', addEventListener() {} };
Object.assign(globalThis, { isSecureContext: true, addEventListener() {}, AudioContext: FakeContext, AudioWorkletNode: FakeWorkletNode });
globalThis.window = globalThis;
globalThis.RTCPeerConnection = FakePeer;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track], getAudioTracks: () => [track] }) } } });
globalThis.fetch = async (url, options = {}) => {
  const body = url.endsWith('/health') ? { ok: true, protocol: 'KaraokeLink/1' } : options.method === 'POST' ? { answer: 'answer' } : {};
  return { ok: true, json: async () => body };
};

test('the engine sends hello once per session after the host assigns it', async () => {
  const { createMicEngine } = await import('../src/engine/mic-engine.js');
  const engine = createMicEngine({ hosts: ['192.168.1.5'], port: 8787, key: 'k', valid: true });
  await engine.start();
  assert.equal(engine.getState().status, 'live', engine.getState().problem);
  const channel = channels.at(-1);
  const hellos = () => channel.sent.filter((m) => typeof m === 'string' && JSON.parse(m).type === 'hello').map((m) => JSON.parse(m));
  const id = identity.deviceId();
  assert.deepEqual(hellos(), [{ type: 'hello', deviceId: id, name: identity.micName() }]);
  assert.equal(engine.getState().name, identity.micName());
  // A repeated session message does not send it again.
  channel.onmessage({ data: JSON.stringify({ session: 42 }) });
  assert.equal(hellos().length, 1);
  // Renaming while live announces the new name at once.
  assert.equal(engine.setName('Nok'), 'Nok');
  assert.deepEqual(hellos().at(-1), { type: 'hello', deviceId: id, name: 'Nok' });
  assert.equal(engine.getState().name, 'Nok');
  await engine.stop();
  assert.ok(channel.sent.some((m) => typeof m === 'string' && JSON.parse(m).type === 'bye'));
  // The next session (same browser) sends the same device id again.
  await engine.start();
  const next = channels.at(-1);
  assert.notEqual(next, channel);
  const nextHellos = next.sent.filter((m) => typeof m === 'string' && JSON.parse(m).type === 'hello').map((m) => JSON.parse(m));
  assert.deepEqual(nextHellos, [{ type: 'hello', deviceId: id, name: 'Nok' }]);
  // No hello before the host assigned a session (closed engine: nothing to send).
  await engine.stop();
  const sentBefore = next.sent.length;
  engine.setName('Later');
  assert.equal(next.sent.length, sentBefore);
  identity.setMicName('');
});
