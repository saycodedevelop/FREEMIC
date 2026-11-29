import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import worker from '../worker/index.js';
function database() {
  const db = new DatabaseSync(':memory:');
  const migrations = fs.readdirSync(new URL('../drizzle/', import.meta.url)).filter((name) => name.endsWith('.sql')).sort();
  for (const name of migrations) db.exec(fs.readFileSync(new URL('../drizzle/' + name, import.meta.url), 'utf8'));
  function statement(sql) {
    let args = [];
    return { bind(...values) { args = values; return this; },
      async first() { return db.prepare(sql).get(...args) || null; },
      async all() { return { results: db.prepare(sql).all(...args) }; },
      async run() { return { meta: { changes: Number(db.prepare(sql).run(...args).changes) } }; } };
  }
  return { raw: db, prepare: statement, async batch(statements) { return Promise.all(statements.map((item) => item.run())); } };
}
async function fixture() {
  const DB = database();
  async function call(path, method = 'GET', token, value, secret) {
    const headers = {}; if (token) headers.Authorization = 'Bearer ' + token;
    if (secret) headers['X-Peer-Secret'] = secret;
    const request = new Request('https://mic.test' + path, { method, headers, ...(value ? { body: JSON.stringify(value) } : {}) });
    const response = await worker.fetch(request, { DB }); return { status: response.status, body: await response.json() };
  }
  const created = await call('/api/rooms', 'POST'); assert.equal(created.status, 201);
  return { DB, call, room: created.body, root: '/api/rooms/' + created.body.id };
}
const offer = 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
const secret = 'a'.repeat(64);
const peer = (index) => 'client-phone-0000000000000000' + index;

test('pairing secrets separate host controls and each phone answer', async () => {
  const { call, room, root } = await fixture();
  assert.equal((await call(root + '/peers', 'GET', room.joinKey)).status, 404);
  assert.equal((await call(root + '/peers', 'POST', room.joinKey, { id: peer(1), secret, offer })).status, 201);
  const pending = await call(root + '/peers/' + peer(1), 'GET', room.joinKey, null, secret);
  assert.equal(pending.body.state, 'pending');
  const poll = await call(root + '/peers', 'GET', room.hostKey);
  assert.equal(poll.body.offers[0].offer, offer);
  assert.deepEqual(poll.body.active, [peer(1)]);
  assert.equal((await call(root + '/peers/' + peer(1), 'POST', room.hostKey, { answer: offer })).status, 200);
  assert.equal((await call(root + '/peers/' + peer(1), 'GET', room.joinKey, null, 'b'.repeat(64))).status, 403);
  const answer = await call(root + '/peers/' + peer(1), 'GET', room.joinKey, null, secret);
  assert.equal(answer.body.answer, offer);
  assert.equal(JSON.stringify(answer.body).includes(room.hostKey), false);
});

test('two web peers fill a room, and a stopped phone releases its place', async () => {
  const { call, room, root } = await fixture();
  for (const index of [1, 2]) assert.equal((await call(root + '/peers', 'POST', room.joinKey, { id: peer(index), secret, offer })).status, 201);
  assert.equal((await call(root + '/peers', 'POST', room.joinKey, { id: peer(3), secret, offer })).status, 409);
  assert.equal((await call(root + '/peers/' + peer(1), 'DELETE', room.joinKey, null, secret)).status, 200);
  assert.equal((await call(root + '/peers', 'POST', room.joinKey, { id: peer(3), secret, offer })).status, 201);
});

test('offline hosts cannot accept phone offers, and only a host may remove a room', async () => {
  const { DB, call, room, root } = await fixture();
  DB.raw.prepare('UPDATE rooms SET host_seen = 0 WHERE id = ?').run(room.id);
  assert.equal((await call(root + '/peers', 'POST', room.joinKey, { id: peer(1), secret, offer })).status, 410);
  assert.equal((await call(root, 'DELETE', room.joinKey)).status, 403);
  assert.equal((await call(root + '/peers', 'GET', room.hostKey)).status, 200);
  assert.equal((await call(root + '/peers', 'POST', room.joinKey, { id: peer(1), secret, offer })).status, 201);
  assert.equal((await call(root, 'DELETE', room.hostKey)).status, 200);
  assert.equal((await call(root + '/peers', 'GET', room.hostKey)).status, 410);
});

test('invalid tokens and malformed offers do not create peers', async () => {
  const { call, room, root } = await fixture();
  assert.equal((await call(root + '/peers', 'POST', 'wrong', { id: peer(1), secret, offer })).status, 401);
  assert.equal((await call(root + '/peers', 'POST', room.joinKey, { id: '../phone', secret, offer })).status, 400);
  assert.equal((await call(root + '/peers', 'POST', room.joinKey, { id: peer(1), secret, offer: 'audio data' })).status, 400);
  const poll = await call(root + '/peers', 'GET', room.hostKey);
  assert.deepEqual(poll.body.active, []);
});

test('chunked oversized SDP is rejected before its stream is buffered', async () => {
  const { DB, room, root } = await fixture(); let cancelled = false;
  const body = new ReadableStream({ pull(controller) { controller.enqueue(new Uint8Array(16384).fill(32)); }, cancel() { cancelled = true; } });
  const response = await worker.fetch(new Request('https://mic.test' + root + '/peers', { method: 'POST', headers: { Authorization: 'Bearer ' + room.joinKey }, body, duplex: 'half' }), { DB });
  assert.equal(response.status, 400); assert.equal(cancelled, true);
  assert.equal(DB.raw.prepare('SELECT count(*) AS count FROM peers').get().count, 0);
});
