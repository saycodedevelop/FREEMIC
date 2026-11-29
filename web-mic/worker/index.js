const assets = /* ASSET_MAP */ {};
const ID = /^[0-9a-f]{32}$/;
const PEER = /^[a-zA-Z0-9-]{16,64}$/;
const TOKEN = /^[0-9a-f]{64}$/;
const now = () => Math.floor(Date.now() / 1000);
const random = (size) => [...crypto.getRandomValues(new Uint8Array(size))].map((n) => n.toString(16).padStart(2, '0')).join('');
const hash = async (value) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))].map((n) => n.toString(16).padStart(2, '0')).join('');
function json(value, status = 200) { return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } }); }
async function body(request) {
  if (Number(request.headers.get('Content-Length') || 0) > 24576) throw new Error('body');
  const reader = request.body?.getReader(); if (!reader) return {};
  const chunks = []; let size = 0;
  try { while (true) {
    const { value, done } = await reader.read(); if (done) break;
    size += value.byteLength;
    if (size > 24576) { await reader.cancel(); throw new Error('body'); }
    chunks.push(value);
  } } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes) || '{}');
}
async function api(request, env, url) {
  if (!env.DB) return json({ error: 'unavailable' }, 503);
  if (request.headers.get('Origin') && request.headers.get('Origin') !== url.origin) return json({ error: 'origin' }, 403);
  if (request.method === 'POST' && url.pathname === '/api/rooms') {
    const timestamp = now();
    const creator = await hash(request.headers.get('CF-Connecting-IP') || 'unknown');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM peers WHERE room IN (SELECT id FROM rooms WHERE expires < ?)').bind(timestamp),
      env.DB.prepare('DELETE FROM rooms WHERE expires < ?').bind(timestamp),
    ]);
    const rate = await env.DB.prepare('SELECT count(*) AS count FROM rooms WHERE creator = ? AND created > ?').bind(creator, timestamp - 60).first();
    const active = await env.DB.prepare('SELECT count(*) AS count FROM rooms').first();
    if (rate.count >= 20 || active.count >= 1000) return json({ error: 'busy' }, 429);
    const id = random(16), hostKey = random(32), joinKey = random(32);
    await env.DB.prepare('INSERT INTO rooms (id,host_hash,join_hash,host_seen,expires,created,creator) VALUES (?,?,?,?,?,?,?)')
      .bind(id, await hash(hostKey), await hash(joinKey), timestamp, timestamp + 120, timestamp, creator).run();
    return json({ id, hostKey, joinKey, expires: timestamp + 120 }, 201);
  }
  const match = /^\/api\/rooms\/([^/]+)(?:\/peers(?:\/([^/]+))?)?$/.exec(url.pathname);
  if (!match || !ID.test(match[1]) || (match[2] && !PEER.test(match[2]))) return json({ error: 'not_found' }, 404);
  const roomId = match[1], peerId = match[2];
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  if (!TOKEN.test(token)) return json({ error: 'unauthorized' }, 401);
  const room = await env.DB.prepare('SELECT * FROM rooms WHERE id = ? AND expires >= ?').bind(roomId, now()).first();
  if (!room) return json({ error: 'offline' }, 410);
  const digest = await hash(token), isHost = digest === room.host_hash, isJoin = digest === room.join_hash;
  if (!isHost && !isJoin) return json({ error: 'unauthorized' }, 401);
  if (request.method === 'DELETE' && !url.pathname.includes('/peers')) {
    if (!isHost) return json({ error: 'unauthorized' }, 403);
    await env.DB.batch([env.DB.prepare('DELETE FROM peers WHERE room = ?').bind(roomId), env.DB.prepare('DELETE FROM rooms WHERE id = ?').bind(roomId)]);
    return json({ ok: true });
  }
  if (request.method === 'GET' && !peerId && isHost) {
    const timestamp = now();
    await env.DB.batch([
      env.DB.prepare('UPDATE rooms SET host_seen = ?, expires = ? WHERE id = ? AND host_seen < ?').bind(timestamp, timestamp + 120, roomId, timestamp - 5),
      env.DB.prepare('DELETE FROM peers WHERE room = ? AND answer IS NULL AND created < ?').bind(roomId, timestamp - 35),
    ]);
    const peers = await env.DB.prepare('SELECT id,offer,answer,error FROM peers WHERE room = ?').bind(roomId).all();
    return json({ active: peers.results.map((p) => p.id), offers: peers.results.filter((p) => !p.answer && !p.error).map(({ id, offer }) => ({ id, offer })) });
  }
  if (request.method === 'POST' && !peerId && isJoin) {
    if (room.host_seen < now() - 15) return json({ error: 'offline' }, 410);
    const data = await body(request);
    if (!PEER.test(data.id || '') || !TOKEN.test(data.secret || '') || typeof data.offer !== 'string' || data.offer.length > 20000 || !data.offer.includes('m=application')) return json({ error: 'offer' }, 400);
    const secret = await hash(data.secret);
    const existing = await env.DB.prepare('SELECT secret_hash FROM peers WHERE id = ? AND room = ?').bind(data.id, roomId).first();
    if (existing) return existing.secret_hash === secret ? json({ ok: true }) : json({ error: 'unauthorized' }, 403);
    const result = await env.DB.prepare('INSERT INTO peers (id,room,secret_hash,offer,created) SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM peers WHERE room = ?) < 2')
      .bind(data.id, roomId, secret, data.offer, now(), roomId).run();
    return result.meta.changes ? json({ ok: true }, 201) : json({ error: 'full' }, 409);
  }
  if (!peerId) return json({ error: 'not_found' }, 404);
  const peer = await env.DB.prepare('SELECT * FROM peers WHERE room = ? AND id = ?').bind(roomId, peerId).first();
  if (!peer) return json({ error: 'offline' }, 410);
  if (isJoin) {
    const secret = request.headers.get('X-Peer-Secret') || '';
    if (!TOKEN.test(secret) || await hash(secret) !== peer.secret_hash) return json({ error: 'unauthorized' }, 403);
  }
  if (request.method === 'GET' && isJoin) {
    if (room.host_seen < now() - 15) return json({ error: 'offline' }, 410);
    return json(peer.error ? { state: 'error', error: peer.error } : peer.answer ? { state: 'answer', answer: peer.answer } : { state: 'pending' });
  }
  if (request.method === 'POST' && isHost) {
    const data = await body(request);
    if (data.error && !['full', 'connection', 'offline'].includes(data.error)) return json({ error: 'answer' }, 400);
    if (!data.error && (typeof data.answer !== 'string' || data.answer.length > 20000 || !data.answer.includes('m=application'))) return json({ error: 'answer' }, 400);
    await env.DB.prepare('UPDATE peers SET answer = ?, error = ? WHERE room = ? AND id = ?').bind(data.answer || null, data.error || null, roomId, peerId).run();
    return json({ ok: true });
  }
  if (request.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM peers WHERE room = ? AND id = ?').bind(roomId, peerId).run();
    return json({ ok: true });
  }
  return json({ error: 'not_found' }, 404);
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/health') return json({ ok: true, storage: Boolean(env.DB) });
      if (url.pathname.startsWith('/api/')) return await api(request, env, url);
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
      const asset = assets[url.pathname === '/' ? '/index.html' : url.pathname];
      if (!asset) return new Response('Not found', { status: 404 });
      return new Response(request.method === 'HEAD' ? null : asset.body, { headers: {
        'Content-Type': asset.type, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
        'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
        'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; worker-src 'self'; media-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'",
      } });
    } catch { return json({ error: 'request' }, 400); }
  },
};
