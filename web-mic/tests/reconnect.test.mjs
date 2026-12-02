// The link to the PC dropped while live (0.8.6): when a link counts as lost, the 2-minute retry
// window, and the wording in all 13 languages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RECONNECT_MS, RETRY_MS, SILENT_MS, createLinkWatch, createRetryWindow } from '../src/engine/reconnect.js';
import { messages } from '../src/engine/messages.js';

test('a live link is lost after 4 s without a pong, but only once pongs were heard', () => {
  let now = 10_000;
  const watch = createLinkWatch(() => now);
  // An older PC that never answers pings: silence alone is no loss.
  now += 60_000; assert.equal(watch.lost('connected'), false);
  watch.pong();
  now += SILENT_MS - 1; assert.equal(watch.lost('connected'), false);
  now += 1; assert.equal(watch.lost('connected'), true);
  watch.pong(); assert.equal(watch.lost('connected'), false);
  // A new link starts over.
  watch.reset(); now += 30_000; assert.equal(watch.lost('connected'), false);
});

test('the connection state: failed or closed at once, disconnected after 4 s', () => {
  let now = 0;
  const watch = createLinkWatch(() => now);
  assert.equal(watch.lost('failed'), true);
  assert.equal(watch.lost('closed'), true);
  assert.equal(watch.lost('disconnected'), false);
  now += 3000; assert.equal(watch.lost('disconnected'), false);
  // Back to connected: the clock starts over.
  assert.equal(watch.lost('connected'), false);
  now += 2000; assert.equal(watch.lost('disconnected'), false);
  now += SILENT_MS; assert.equal(watch.lost('disconnected'), true);
});

test('the retry window lasts 2 minutes and can be stopped', () => {
  let now = 500;
  const retry = createRetryWindow(() => now);
  assert.equal(retry.active(), false); assert.equal(retry.expired(), false);
  retry.start();
  assert.equal(retry.active(), true);
  now += RECONNECT_MS - 1; assert.equal(retry.expired(), false);
  now += 1; assert.equal(retry.expired(), true);
  retry.stop(); assert.equal(retry.active(), false); assert.equal(retry.expired(), false);
  assert.equal(RECONNECT_MS, 120_000); assert.equal(RETRY_MS, 2000);
});

test('the engine reconnects a live link and stops a first connection as before', () => {
  const engine = fs.readFileSync(path.join(import.meta.dirname, '..', 'src', 'engine', 'mic-engine.js'), 'utf8');
  // The link's close, a failed connection and the silent-link watch all go through lost().
  assert.match(engine, /data\.onclose = \(\) => \{ if \(mine\(\)\) lost\(epoch\); \};/);
  assert.match(engine, /connectionState === 'failed'\) lost\(epoch\)/);
  assert.match(engine, /watch\.lost\(connection\.connectionState\)\) lost\(epoch\)/);
  assert.doesNotMatch(engine, /onclose = \(\) => \{ if \(mine\(\)\) stop\(/);
});

test('every language has the reconnect wording', () => {
  for (const [language, table] of Object.entries(messages)) {
    for (const key of ['reconnecting', 'reconnectHint', 'manualReconnect']) assert.ok(typeof table[key] === 'string' && table[key].trim(), language + '.' + key);
    assert.match(table.reconnectHint, /2/, language + ': the 2 minutes');
    assert.ok(table.reconnectHint.includes(table.stop), language + ': names the Stop button');
  }
});

// ---- The engine with fake browser APIs (as in identity.test.mjs) ----
const channels = [];
let health = true, connects = 0, deletes = 0, captures = 0;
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
    queueMicrotask(() => {
      this.connectionState = 'connected';
      this.channel.readyState = 'open';
      this.channel.onopen?.();
      this.channel.onmessage?.({ data: JSON.stringify({ session: 40 + connects }) });
    });
  }
  close() { this.connectionState = 'closed'; }
}
class FakeContext {
  constructor() { this.sampleRate = 48000; this.baseLatency = 0; this.outputLatency = 0; this.destination = {}; this.audioWorklet = { addModule: async () => {} }; }
  async resume() {}
  async close() {}
  createGain() { return { gain: { value: 1 }, connect: (node) => node }; }
  createMediaStreamSource() { return { connect: (node) => node }; }
}
class FakeWorkletNode { constructor() { this.port = {}; } connect(node) { return node; } disconnect() {} }
const track = { stopped: false, stop() { this.stopped = true; }, getSettings() { return {}; }, readyState: 'live' };
globalThis.document = { visibilityState: 'visible', addEventListener() {} };
Object.assign(globalThis, { isSecureContext: true, addEventListener() {}, AudioContext: FakeContext, AudioWorkletNode: FakeWorkletNode });
globalThis.window = globalThis;
globalThis.RTCPeerConnection = FakePeer;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getUserMedia: async () => { captures++; return { getTracks: () => [track], getAudioTracks: () => [track] }; } } } });
globalThis.fetch = async (url, options = {}) => {
  if (url.endsWith('/health')) { if (!health) throw new TypeError('Failed to fetch'); return { ok: true, json: async () => ({ ok: true, protocol: 'KaraokeLink/1' }) }; }
  if (options.method === 'POST') { connects++; return { ok: true, json: async () => ({ answer: 'answer' }) }; }
  if (options.method === 'DELETE') deletes++;
  return { ok: true, json: async () => ({}) };
};
const waitFor = async (check, ms = 8000) => { const end = Date.now() + ms; while (!check()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 20)); } };

test('a dropped live link reconnects by itself with the same microphone, and Stop ends the retries', async () => {
  const { createMicEngine } = await import('../src/engine/mic-engine.js');
  const engine = createMicEngine({ hosts: ['192.168.1.5'], port: 8787, key: 'k', valid: true });
  const states = [];
  engine.subscribe(() => states.push(engine.getState().status));
  await engine.start();
  assert.equal(engine.getState().status, 'live', engine.getState().problem);
  assert.equal(connects, 1); assert.equal(captures, 1);
  // The user's own mute carries over.
  engine.toggleMute();
  // The Wi-Fi drops: the PC cannot be reached and the data channel closes.
  health = false;
  const first = channels.at(-1);
  first.readyState = 'closed'; first.onclose();
  assert.equal(engine.getState().status, 'reconnecting');
  assert.equal(engine.getState().active, true);
  assert.equal(engine.getState().problem, '');
  assert.equal(track.stopped, false, 'the microphone stays open');
  // Attempts fail while the PC is unreachable; the Wi-Fi comes back: live again by itself.
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(engine.getState().status, 'reconnecting');
  health = true;
  await waitFor(() => engine.getState().status === 'live');
  assert.equal(connects, 2, 'one new pairing'); assert.equal(captures, 1, 'no new microphone');
  assert.ok(deletes >= 1, 'the old pairing is freed');
  const second = channels.at(-1);
  assert.notEqual(second, first);
  const sentJson = second.sent.filter((m) => typeof m === 'string').map((m) => JSON.parse(m));
  assert.ok(sentJson.some((m) => m.type === 'hello'), 'hello again: the PC restores the settings');
  assert.ok(sentJson.some((m) => m.type === 'ping' && m.set?.muted === true), 'the mute is asked for again');
  assert.equal(engine.getState().muted, true);
  // Stop while reconnecting ends everything.
  health = false;
  second.readyState = 'closed'; second.onclose();
  assert.equal(engine.getState().status, 'reconnecting');
  await engine.stop();
  assert.equal(engine.getState().status, 'stopped');
  assert.equal(track.stopped, true);
  const before = connects;
  health = true;
  await new Promise((r) => setTimeout(r, 2500));
  assert.equal(connects, before, 'no pairing after Stop');
  assert.ok(states.includes('reconnecting'));
});
