// End-to-end test of the built web microphone (dist/) in a real Chromium browser (installed
// Edge by default; set BROWSER_PATH to another Chromium, e.g. /usr/bin/google-chrome) with fake
// media. Run `npm run build` first. Covers: QR fragment handling, direct LAN pairing with a
// stand-in PC host delivering real PCM over WebRTC (direct MediaStreamTrackProcessor capture and
// the forced AudioWorklet fallback), level meter, gain, mute/unmute, stop, diagnostics, pairing
// through the encrypted relay with the LAN blocked (local ntfy.sh mock), the relay-down error
// without capture, the strict CSP (no violations), the "Your name on the PC" field (hello with the
// name, renamed while live, kept after a reload), the PC disconnecting the microphone (countdown,
// pairing again by itself without reopening the microphone, 0 = at once, Stop while waiting, in
// all 14 languages), About/manual/history sheets and no horizontal
// scroll in all 14 languages at 360x740, Arabic right to left (mirrored layout, level meter and
// sliders from the right, numbers left to right, real Arabic glyphs), and the privacy/terms pages
// (language choice, Arabic right to left, no external requests). SCREENSHOT_DIR=<dir> saves
// screenshots.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { messages, LANGUAGES as LANGUAGE_LIST } from '../src/engine/messages.js';
import { intlLocale, textDirection } from '../src/engine/locale.js';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
if (!existsSync(path.join(dist, 'index.html'))) { console.error('dist/ missing: run `npm run build` first'); process.exit(1); }
const shots = process.env.SCREENSHOT_DIR ? path.resolve(process.env.SCREENSHOT_DIR) : '';
if (shots) mkdirSync(shots, { recursive: true });
const LANGUAGES = LANGUAGE_LIST.map(([code]) => code);
assert.equal(LANGUAGES.length, 14);
const KEY = 'b'.repeat(64);
const VIEWPORT = { width: 360, height: 740 };

function defaultBrowser() {
  if (process.platform === 'win32') return 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
  if (process.platform === 'darwin') return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  return '/usr/bin/google-chrome';
}

// Local stand-in for ntfy.sh: POST /<topic> stores a message, GET /<topic>/sse streams an
// "open" event, stored messages and then live ones. CORS is open like the real service.
const relayState = { down: false, posts: [], subscribers: new Set() };
const relayServer = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const url = new URL(req.url, 'http://localhost');
  const topic = url.pathname.split('/')[1];
  if (relayState.down || !/^kl[0-9a-f]{40}$/.test(topic)) { res.writeHead(503).end(); return; }
  if (req.method === 'POST' && url.pathname === '/' + topic) {
    let body = ''; req.setEncoding('utf8'); req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const message = { id: 'm' + relayState.posts.length, time: Math.floor(Date.now() / 1000), event: 'message', topic, message: body };
      relayState.posts.push(message);
      for (const subscriber of relayState.subscribers) if (subscriber.topic === topic) subscriber.res.write('data: ' + JSON.stringify(message) + '\n\n');
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ id: message.id }));
    });
    return;
  }
  if (req.method === 'GET' && url.pathname === '/' + topic + '/sse') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    res.write('event: open\ndata: ' + JSON.stringify({ event: 'open', topic }) + '\n\n');
    const since = Number(url.searchParams.get('since') || 0);
    for (const message of relayState.posts) if (message.topic === topic && message.time >= since) res.write('data: ' + JSON.stringify(message) + '\n\n');
    const subscriber = { topic, res }; relayState.subscribers.add(subscriber);
    req.on('close', () => relayState.subscribers.delete(subscriber));
    return;
  }
  res.writeHead(404).end();
});
await new Promise(resolve => relayServer.listen(0, '127.0.0.1', resolve));
const relayBase = 'http://127.0.0.1:' + relayServer.address().port;
// Point the relay at the local mock (production code keeps the single https://ntfy.sh constant).
const toMock = (text) => text.replaceAll('https://ntfy.sh', relayBase);

// Static server for dist/ at /FREEMIC/ (as on GitHub Pages) and at / (local), plus an
// unrestricted page that loads the relay module for the in-browser stand-in PC host.
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8' };
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/relay-host') {
      res.setHeader('Content-Type', 'text/html');
      res.end('<!doctype html><title>host</title><script type="module">import { KaraokeRelay } from "/engine/relay.js"; window.KaraokeRelay = KaraokeRelay; window.relayReady = true;</script>');
      return;
    }
    if (url.pathname === '/engine/relay.js') {
      res.setHeader('Content-Type', 'text/javascript');
      res.end(toMock(await fs.readFile(path.join(root, 'src/engine/relay.js'), 'utf8')));
      return;
    }
    let name = decodeURIComponent(url.pathname.replace(/^\/FREEMIC\//, '/')).slice(1) || 'index.html';
    if (name.endsWith('/')) name += 'index.html';
    const file = path.resolve(dist, name);
    if (!file.startsWith(dist + path.sep)) throw Error('path');
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
    let content = await fs.readFile(file);
    if (name.startsWith('assets/') && file.endsWith('.js')) content = toMock(content.toString('utf8'));
    res.end(content);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const pageUrl = origin + '/FREEMIC/#hosts=127.0.0.1&port=40103&key=' + KEY;

// Records CSP violations; runs before the page's own scripts.
const watchCsp = () => { window.cspViolations = []; document.addEventListener('securitypolicyviolation', e => window.cspViolations.push(e.violatedDirective + ' ' + e.blockedURI)); };

// Stand-in for the PC's LAN pairing server (TCP 40103) and WebRTC receiver.
const lanHost = () => {
  const realFetch = window.fetch.bind(window);
  const qa = window.qa = { packets: 0, audible: 0, silent: 0, tracks: [] };
  const capture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async options => { const stream = await capture(options); qa.tracks.push(...stream.getTracks()); return stream; };
  let receiver, answer;
  window.fetch = async (url, options = {}) => {
    if (!String(url).startsWith('http://127.0.0.1:40103/')) return realFetch(url, options);
    if (qa.deny) throw new TypeError('Local network denied');
    if (options.targetAddressSpace !== 'loopback') qa.invalid = true;
    if (options.headers?.Authorization !== 'Bearer ' + 'b'.repeat(64)) qa.invalid = true;
    if (String(url).endsWith('/health')) return new Response(JSON.stringify({ ok: true, protocol: 'KaraokeLink/1' }));
    if (options.method === 'POST') {
      // The PC unreachable for a while (0.8.6 reconnect): pairings fail like a lost Wi-Fi.
      if (qa.refuse) { qa.refused = (qa.refused || 0) + 1; throw new TypeError('Failed to fetch'); }
      qa.quiet = false;
      qa.connects = (qa.connects || 0) + 1;
      receiver = new RTCPeerConnection({ iceServers: [] });
      receiver.ondatachannel = event => {
        const channel = event.channel; channel.binaryType = 'arraybuffer';
        channel.onopen = () => channel.send(JSON.stringify({ session: 42 }));
        channel.onmessage = event => {
          if (typeof event.data === 'string') {
            // Like the PC host: echo the page's ping time so it can show the round trip.
            let value; try { value = JSON.parse(event.data); } catch { return; }
            // The PC disconnected this microphone (qa.kick = seconds): its next ping gets the error
            // instead of a pong (docs/PROTOCOL.md "KICK and cooldowns").
            if (value?.type === 'ping' && qa.kick !== undefined) { channel.send(JSON.stringify({ error: 'kicked', seconds: qa.kick })); qa.kick = undefined; qa.kicks = (qa.kicks || 0) + 1; return; }
            // Shared settings like the PC (qa.pc null = an older PC): apply each new "set" once,
            // answer with "state".
            if (value?.type === 'ping' && value.set) {
              qa.sets = (qa.sets || 0) + 1; qa.lastSet = value.set;
              if (qa.pc && value.set.id > qa.pc.ack) { const { id, ...changes } = value.set; qa.pc = { ...qa.pc, ...changes, ack: id, v: qa.pc.v + 1 }; }
            }
            const state = qa.pc ? { state: { ...qa.pc } } : {};
            // qa.quiet: the PC stops answering (a dead link that stays open, 0.8.6).
            if (value?.type === 'ping' && typeof value.t === 'number' && !qa.quiet) { qa.pings = (qa.pings || 0) + 1; channel.send(JSON.stringify({ type: 'pong', t: value.t, ...(qa.measure ? { measure: true } : {}), ...state })); }
            if (value?.type === 'bye') qa.byes = (qa.byes || 0) + 1;
            if (value?.type === 'hello') (qa.hellos ||= []).push(value);
            return;
          }
          const view = new DataView(event.data);
          if (view.byteLength !== 504 || view.getUint32(0) !== 0x4b4c4131 || view.getUint32(4) !== 42 || view.getUint32(16) !== 48000 || view.getUint16(20) !== 240 || view.getUint8(22) !== 1 || view.getUint8(23) !== 1) { qa.invalid = true; return; }
          qa.packets++; let peak = 0; for (let i = 24; i < 504; i += 2) peak = Math.max(peak, Math.abs(view.getInt16(i)));
          if (peak) qa.audible++; else qa.silent++;
        };
      };
      await receiver.setRemoteDescription({ type: 'offer', sdp: JSON.parse(options.body).offer });
      await receiver.setLocalDescription(await receiver.createAnswer());
      while (receiver.iceGatheringState !== 'complete') await new Promise(r => setTimeout(r, 20));
      answer = receiver.localDescription.sdp;
    }
    if (options.method === 'DELETE') { qa.deleted = (qa.deleted || 0) + 1; receiver?.close(); }
    return new Response(JSON.stringify({ answer }), { headers: { 'Content-Type': 'application/json' } });
  };
};

const text = (page, selector) => page.$eval(selector, node => node.textContent);
// In the page: no horizontal scroll and every element inside the viewport (left and right, also when mirrored).
const fits = () => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('body *')].every(node => { const r = node.getBoundingClientRect(); return r.width === 0 || (r.left >= -1 && r.right <= innerWidth + 1); });
async function newPage(browser, ...scripts) {
  const page = await browser.newPage({ viewport: VIEWPORT });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(watchCsp);
  for (const script of scripts) await page.addInitScript(script);
  return { page, errors };
}
async function noViolations(page) { assert.deepEqual(await page.evaluate(() => window.cspViolations), [], 'CSP violations'); }

// Real capture, PCM, meter, gain, mute/unmute and stop over the LAN path; the diagnostics panel
// must name the capture path in use and show the round trip measured with ping/pong.
async function lanRun(page, pathLabel) {
  await page.goto(pageUrl);
  await page.waitForSelector('#start:not([disabled])');
  assert.equal(new URL(page.url()).hash, '', 'the QR fragment is removed from the address bar');
  assert.equal(new URL(page.url()).pathname, '/FREEMIC/');
  assert.equal(await text(page, '#status'), messages.en.ready);
  assert.equal(await page.evaluate(() => qa.tracks.length), 0, 'no capture before Start');
  await page.click('#start');
  await page.waitForFunction(() => qa.audible > 10, null, { timeout: 30000 });
  await page.waitForFunction(live => document.getElementById('status').textContent === live, messages.en.live);
  assert.equal(await page.evaluate(() => qa.invalid), undefined);
  await page.waitForFunction(() => Number(document.getElementById('level').getAttribute('aria-valuenow')) > 0, null, { timeout: 5000 });
  await page.click('#diagnostics-trigger');
  await page.waitForFunction(label => document.getElementById('diagnostics-body').textContent.includes(label), pathLabel, { timeout: 10000 });
  await page.waitForFunction(() => qa.pings > 0 && /\d ms \(min/.test(document.getElementById('diagnostics-body').textContent), null, { timeout: 10000 });
  const liveDiagnostics = await text(page, '#diagnostics-body');
  if (shots && pathLabel.startsWith('direct')) await page.screenshot({ path: path.join(shots, 'web-mic-en-live.png'), fullPage: true });
  // An older PC (no "state" in pongs): no channel controls, a hint where to adjust instead.
  assert.equal(await text(page, '#channel-hint'), messages.en.adjustOnMain);
  assert.equal(await page.$('#gain'), null);
  // The PC measures this channel (pong "measure": true): a notice; the page always sends the
  // plain microphone.
  assert.equal(await page.$('#measuring'), null);
  await page.evaluate(() => { qa.measure = true; });
  await page.waitForFunction(notice => document.getElementById('measuring')?.textContent === notice, messages.en.measuring, { timeout: 5000 });
  let heard = await page.evaluate(() => qa.audible);
  await page.waitForFunction(before => qa.audible > before + 10, heard);
  await page.evaluate(() => { qa.measure = false; });
  await page.waitForFunction(() => !document.getElementById('measuring'), null, { timeout: 5000 });
  await page.click('#mute');
  assert.equal(await text(page, '#status'), messages.en.muted);
  assert.equal(await text(page, '#mute'), messages.en.unmute);
  if (shots && pathLabel.startsWith('direct')) await page.screenshot({ path: path.join(shots, 'web-mic-en-muted.png') });
  let before = await page.evaluate(() => qa.silent);
  await page.waitForFunction(before => qa.silent > before + 10, before);
  await page.waitForFunction(() => document.getElementById('level').getAttribute('aria-valuenow') === '0');
  await page.click('#mute'); let audible = await page.evaluate(() => qa.audible);
  await page.waitForFunction(before => qa.audible > before + 10, audible);
  // A PC that shares the channel: its values appear as Volume / Bass / Treble / Reverb.
  await page.evaluate(() => { qa.pc = { v: 1, ack: 0, muted: false, gain: 1.5, bass: 0, treble: -3, reverb: 0.2 }; });
  await page.waitForFunction(() => document.getElementById('gain-value')?.textContent === '150%', null, { timeout: 5000 });
  assert.equal(await text(page, '#channel-hint'), messages.en.channelHint);
  assert.equal(await text(page, '#treble-value'), '-3 dB');
  assert.equal(await text(page, '#reverb-value'), '20%');
  // A 0.7 PC has no echo: no echo control and no presets.
  assert.equal(await page.$('#echo'), null);
  assert.equal(await page.$('#presets'), null);
  // A 0.8 PC adds the echo.
  await page.evaluate(() => { qa.pc = { ...qa.pc, echo: 0.3, v: qa.pc.v + 1 }; });
  await page.waitForFunction(() => document.getElementById('echo-value')?.textContent === '30%', null, { timeout: 5000 });
  // 0.8.1: presets (only with a 0.8 PC): one tap, one request with the four values; the chip is pressed.
  await page.click('#preset-karaoke');
  await page.waitForFunction(() => qa.pc.bass === 2 && qa.pc.treble === 3 && qa.pc.reverb === 0.25 && qa.pc.echo === 0.35, null, { timeout: 3000 });
  assert.equal(await page.getAttribute('#preset-karaoke', 'aria-pressed'), 'true');
  assert.equal(await text(page, '#echo-value'), '35%');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no horizontal scroll with the presets');
  if (shots && pathLabel.startsWith('direct')) await page.screenshot({ path: path.join(shots, 'web-mic-en-channel.png'), fullPage: true });
  // The page's slider asks the PC (shown at once, applied there); the sound sent stays raw.
  await page.focus('#gain [role=slider]'); await page.keyboard.press('End');
  assert.equal(await text(page, '#gain-value'), '200%');
  await page.waitForFunction(() => qa.pc.gain === 2, null, { timeout: 3000 });
  audible = await page.evaluate(() => qa.audible);
  await page.waitForFunction(before => qa.audible > before + 10, audible);
  // A drag of 20 key presses sends a handful of requests, not 20.
  const setsBefore = await page.evaluate(() => qa.sets);
  await page.focus('#bass [role=slider]');
  for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => qa.pc.bass === 12, null, { timeout: 3000 }); // from the Karaoke preset's +2
  const sets = await page.evaluate(before => qa.sets - before, setsBefore);
  assert.ok(sets <= 12, 'requests while dragging: ' + sets);
  // The PC changes the treble: the page follows; nothing is sent back for it.
  await page.evaluate(() => { qa.pc = { ...qa.pc, treble: 6, v: qa.pc.v + 1 }; });
  await page.waitForFunction(() => document.getElementById('treble-value').textContent === '+6 dB', null, { timeout: 3000 });
  assert.equal(await page.evaluate(() => 'treble' in qa.lastSet), false);
  // Mute on the page: silent here at once, the PC applies it; no "by the PC" notice.
  await page.click('#mute');
  await page.waitForFunction(() => qa.pc.muted === true, null, { timeout: 900 });
  assert.equal(await page.$('#muted-by-host'), null, 'muted on the page itself');
  await page.click('#mute');
  await page.waitForFunction(() => qa.pc.muted === false, null, { timeout: 900 });
  // The PC mutes the channel: the page follows and says so.
  await page.evaluate(() => { qa.pc = { ...qa.pc, muted: true, v: qa.pc.v + 1 }; });
  await page.waitForFunction(notice => document.getElementById('muted-by-host')?.textContent === notice, messages.en.mutedByHost, { timeout: 5000 });
  assert.equal(await text(page, '#status'), messages.en.muted);
  before = await page.evaluate(() => qa.silent);
  await page.waitForFunction(before => qa.silent > before + 10, before);
  if (shots && pathLabel.startsWith('direct')) await page.screenshot({ path: path.join(shots, 'web-mic-en-muted-by-pc.png'), fullPage: true });
  // Unmute on the page unmutes everywhere; later pongs keep it unmuted.
  await page.click('#mute');
  await page.waitForFunction(() => !document.getElementById('muted-by-host') && qa.pc.muted === false, null, { timeout: 3000 });
  await page.waitForTimeout(2200);
  assert.equal(await text(page, '#status'), messages.en.live);
  audible = await page.evaluate(() => qa.audible);
  await page.waitForFunction(before => qa.audible > before + 10, audible);
  await page.evaluate(() => { qa.pc = null; });
  await page.click('#stop');
  await page.waitForFunction(() => qa.tracks.every(track => track.readyState === 'ended'));
  await page.waitForFunction(() => qa.deleted === 1 && qa.byes === 1, null, { timeout: 5000 });
  assert.equal(await text(page, '#status'), messages.en.stopped);
  assert.equal(await page.evaluate(() => qa.invalid), undefined);
  return liveDiagnostics;
}

let browser;
try {
  const executablePath = process.env.BROWSER_PATH || defaultBrowser();
  browser = await chromium.launch({ executablePath, headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--lang=en-US'] });

  // Without a QR fragment the page asks to scan and cannot start; the build also works at /.
  {
    const { page, errors } = await newPage(browser);
    await page.goto(origin + '/FREEMIC/');
    await page.waitForSelector('#start');
    assert.equal(await page.isDisabled('#start'), true);
    assert.equal(await text(page, '#status'), messages.en.scan);
    await page.goto(origin + '/#hosts=127.0.0.1&port=40103&key=' + KEY);
    await page.waitForSelector('#start:not([disabled])');
    assert.equal(new URL(page.url()).hash, '');
    // The Android main device's connect QR opened by a camera app: point to the app, never pair.
    // (another path, so this is a new page load rather than a hash change)
    await page.goto(origin + '/FREEMIC/#app&hosts=192.168.1.20&port=40100');
    await page.waitForFunction((expected) => document.querySelector('#status')?.textContent === expected, messages.en.appQr);
    assert.equal(await page.isDisabled('#start'), true);
    await noViolations(page); assert.deepEqual(errors, []);
    await page.close();
  }

  const { page: mic, errors: micErrors } = await newPage(browser, lanHost);
  const directDiag = await lanRun(mic, 'direct (MediaStreamTrackProcessor)');
  assert.match(directDiag, /Capture to send/);

  // Fallback: without MediaStreamTrackProcessor the page captures through the AudioWorklet.
  {
    const { page, errors } = await newPage(browser, () => { delete window.MediaStreamTrackProcessor; }, lanHost);
    const diag = await lanRun(page, 'AudioWorklet');
    assert.ok(!diag.includes('direct'), diag);
    assert.match(diag, /AudioContext latency/);
    await noViolations(page); assert.deepEqual(errors, []);
    await page.close();
  }

  // "Your name on the PC": saved before Start it goes out in the session's hello; renamed while
  // live, hello is sent again with the same device id; the name survives a reload.
  {
    const { page, errors } = await newPage(browser, lanHost);
    await page.goto(pageUrl);
    await page.waitForSelector('#start:not([disabled])');
    const fallback = await text(page, '#mic-name');
    assert.match(fallback, /^Web mic [0-9A-F]{4}$/);
    await page.click('#name-edit');
    assert.equal(await page.inputValue('#name-input'), '', 'the default name is the placeholder, not a value');
    assert.equal(await page.getAttribute('#name-input', 'placeholder'), fallback);
    await page.fill('#name-input', '  Nok   the singer  ');
    await page.click('#name-save');
    assert.equal(await text(page, '#mic-name'), 'Nok the singer');
    // Typing stops at 32 characters; Escape keeps the saved name.
    await page.click('#name-edit');
    assert.equal(await page.inputValue('#name-input'), 'Nok the singer');
    await page.fill('#name-input', 'x'.repeat(40));
    assert.equal(await page.inputValue('#name-input'), 'x'.repeat(32));
    await page.keyboard.press('Escape');
    assert.equal(await text(page, '#mic-name'), 'Nok the singer');
    await page.click('#start');
    await page.waitForFunction(() => qa.hellos?.length === 1, null, { timeout: 30000 });
    const [hello] = await page.evaluate(() => qa.hellos);
    assert.equal(hello.name, 'Nok the singer');
    assert.match(hello.deviceId, /^[0-9a-f]{32}$/);
    assert.equal(hello.deviceId, await page.evaluate(() => localStorage.getItem('karaokelink.deviceId')));
    await page.click('#name-edit');
    await page.fill('#name-input', 'คุณนก');
    await page.press('#name-input', 'Enter');
    await page.waitForFunction(() => qa.hellos.length === 2, null, { timeout: 5000 });
    assert.deepEqual((await page.evaluate(() => qa.hellos))[1], { type: 'hello', deviceId: hello.deviceId, name: 'คุณนก' });
    assert.equal(await text(page, '#mic-name'), 'คุณนก');
    assert.equal(await text(page, '#status'), messages.en.live, 'renaming does not interrupt the microphone');
    await page.click('#stop');
    await page.waitForFunction(() => qa.byes === 1, null, { timeout: 5000 });
    await page.reload();
    await page.waitForSelector('#start:not([disabled])');
    assert.equal(await text(page, '#mic-name'), 'คุณนก', 'the name is kept for this browser');
    // Blank restores the default name.
    await page.click('#name-edit'); await page.fill('#name-input', '   '); await page.click('#name-save');
    assert.equal(await text(page, '#mic-name'), fallback);
    await noViolations(page); assert.deepEqual(errors, []);
    await page.close();
  }

  // The PC disconnects this microphone ({"error":"kicked","seconds":N}): the link and its pairing
  // end (DELETE), the microphone stays open, a live countdown, then the page pairs again by itself
  // and sound flows again; 0 pairs at once; Stop during the countdown ends everything.
  {
    const { page, errors } = await newPage(browser, lanHost);
    await page.goto(pageUrl);
    await page.waitForSelector('#start:not([disabled])');
    await page.click('#start');
    await page.waitForFunction(live => document.getElementById('status').textContent === live, messages.en.live, { timeout: 30000 });
    await page.waitForFunction(() => qa.audible > 10, null, { timeout: 10000 });
    const tracks = await page.evaluate(() => qa.tracks.length);
    // A mute of the user's own carries over to the next session.
    await page.click('#mute');
    await page.evaluate(() => { qa.kick = 3; });
    await page.waitForFunction(text => document.getElementById('status').textContent === text, messages.en.rejoin.replace('{seconds}', '3'), { timeout: 5000 });
    assert.equal(await text(page, '#rejoin-hint'), messages.en.rejoinHint);
    assert.equal(await page.isDisabled('#mute'), true, 'nothing to mute while waiting');
    assert.equal(await page.isDisabled('#stop'), false);
    await page.waitForFunction(() => qa.deleted === 1, null, { timeout: 5000 });
    assert.equal(await page.evaluate(() => qa.byes), undefined, 'no bye: the PC already removed the session');
    await page.waitForFunction(text => document.getElementById('status').textContent === text, messages.en.rejoin.replace('{seconds}', '2'), { timeout: 2000 });
    assert.equal(await page.evaluate(() => qa.connects), 1, 'no pairing during the countdown');
    assert.equal(await page.getAttribute('#level', 'aria-valuenow'), '0', 'the meter rests while nothing is sent');
    if (shots) await page.screenshot({ path: path.join(shots, 'web-mic-en-rejoin.png'), fullPage: true });
    await page.waitForFunction(muted => document.getElementById('status').textContent === muted, messages.en.muted, { timeout: 15000 });
    assert.equal(await page.evaluate(() => qa.connects), 2);
    assert.equal(await page.evaluate(() => qa.tracks.length), tracks, 'the microphone was not opened again');
    assert.ok(await page.evaluate(() => qa.tracks.every(track => track.readyState === 'live')));
    await page.waitForFunction(() => qa.lastSet?.muted === true, null, { timeout: 3000 });
    await page.click('#mute');
    let audible = await page.evaluate(() => qa.audible);
    await page.waitForFunction(before => qa.audible > before + 10, audible, { timeout: 10000 });
    // 0: straight back.
    await page.evaluate(() => { qa.kick = 0; });
    await page.waitForFunction(() => qa.connects === 3, null, { timeout: 10000 });
    await page.waitForFunction(live => document.getElementById('status').textContent === live, messages.en.live, { timeout: 10000 });
    audible = await page.evaluate(() => qa.audible);
    await page.waitForFunction(before => qa.audible > before + 10, audible, { timeout: 10000 });
    // A long block: the countdown in Thai, English and German (no overflow), then Stop.
    await page.evaluate(() => { qa.kick = 60; });
    await page.waitForSelector('#rejoin-hint', { timeout: 5000 });
    for (const language of LANGUAGES) {
      await page.selectOption('#language', language);
      await page.waitForFunction(language => document.documentElement.lang === language, language);
      assert.match(await text(page, '#status'), new RegExp('^' + messages[language].rejoin.replace('{seconds}', '(60|59|58|57)') + '$'), language);
      assert.equal(await text(page, '#rejoin-hint'), messages[language].rejoinHint);
      // The seconds are an isolated left-to-right number (inside Arabic text too).
      assert.match(await page.$eval('#status span[dir=ltr]', node => node.textContent + ' ' + getComputedStyle(node).unicodeBidi), /^(60|59|58|57) isolate$/, language);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('[data-slot=badge], #rejoin-hint, button')].every(node => node.scrollHeight <= node.clientHeight + 1 && node.scrollWidth <= node.clientWidth + 1)), language + ': countdown clipped or overflowing');
      if (shots && ['th', 'en', 'de'].includes(language)) await page.screenshot({ path: path.join(shots, 'web-mic-' + language + '-rejoin.png'), fullPage: true });
    }
    await page.selectOption('#language', 'en');
    await page.click('#stop');
    await page.waitForFunction(stopped => document.getElementById('status').textContent === stopped, messages.en.stopped, { timeout: 5000 });
    await page.waitForFunction(() => qa.tracks.every(track => track.readyState === 'ended'));
    assert.equal(await page.$('#rejoin-hint'), null);
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => qa.connects), 3, 'Stop ends the wait: no pairing afterwards');
    assert.equal(await page.evaluate(() => qa.invalid), undefined);
    await noViolations(page); assert.deepEqual(errors, []);
    await page.close();
  }

  // 0.8.6: the link drops while live (the PC stops answering, then cannot be reached for a while):
  // the microphone stays open, "Reconnecting", the old pairing is freed, the page keeps trying and
  // pairs again by itself; the mute carries over and sound flows again. Stop while reconnecting ends
  // the retries.
  {
    const { page, errors } = await newPage(browser, lanHost);
    await page.goto(pageUrl);
    await page.waitForSelector('#start:not([disabled])');
    await page.click('#start');
    await page.waitForFunction(live => document.getElementById('status').textContent === live, messages.en.live, { timeout: 30000 });
    await page.waitForFunction(() => qa.audible > 10 && qa.pings > 1, null, { timeout: 10000 });
    const tracks = await page.evaluate(() => qa.tracks.length);
    await page.click('#mute');
    await page.evaluate(() => { qa.quiet = true; qa.refuse = true; });
    await page.waitForFunction(text => document.getElementById('status').textContent === text, messages.en.reconnecting, { timeout: 8000 });
    assert.equal(await text(page, '#reconnect-hint'), messages.en.reconnectHint);
    assert.equal(await page.isDisabled('#mute'), true, 'nothing to mute while reconnecting');
    assert.equal(await page.isDisabled('#stop'), false);
    assert.equal(await page.$('#message.sr-only') !== null, true, 'no error shown');
    await page.waitForFunction(() => qa.deleted >= 1, null, { timeout: 5000 });
    await page.waitForFunction(() => qa.refused >= 2, null, { timeout: 10000 });
    assert.equal(await page.getAttribute('#level', 'aria-valuenow'), '0', 'the meter rests while nothing is sent');
    if (shots) await page.screenshot({ path: path.join(shots, 'web-mic-en-reconnecting.png'), fullPage: true });
    await page.evaluate(() => { qa.refuse = false; });
    await page.waitForFunction(muted => document.getElementById('status').textContent === muted, messages.en.muted, { timeout: 10000 });
    assert.equal(await page.evaluate(() => qa.connects), 2);
    assert.equal(await page.evaluate(() => qa.tracks.length), tracks, 'the microphone was not opened again');
    assert.ok(await page.evaluate(() => qa.tracks.every(track => track.readyState === 'live')));
    await page.waitForFunction(() => qa.lastSet?.muted === true, null, { timeout: 3000 });
    assert.ok(await page.evaluate(() => qa.hellos.length >= 2), 'hello again: the PC restores the settings');
    await page.click('#mute');
    const audible = await page.evaluate(() => qa.audible);
    await page.waitForFunction(before => qa.audible > before + 10, audible, { timeout: 10000 });
    // Again, then the wording in every language (no overflow), then Stop.
    await page.evaluate(() => { qa.quiet = true; qa.refuse = true; });
    await page.waitForSelector('#reconnect-hint', { timeout: 8000 });
    for (const language of LANGUAGES) {
      await page.selectOption('#language', language);
      await page.waitForFunction(language => document.documentElement.lang === language, language);
      assert.equal(await text(page, '#status'), messages[language].reconnecting, language);
      assert.equal(await text(page, '#reconnect-hint'), messages[language].reconnectHint);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('[data-slot=badge], #reconnect-hint, button')].every(node => node.scrollHeight <= node.clientHeight + 1 && node.scrollWidth <= node.clientWidth + 1)), language + ': reconnecting clipped or overflowing');
      if (shots && ['th', 'en', 'de'].includes(language)) await page.screenshot({ path: path.join(shots, 'web-mic-' + language + '-reconnecting.png'), fullPage: true });
    }
    await page.selectOption('#language', 'en');
    await page.click('#stop');
    await page.waitForFunction(stopped => document.getElementById('status').textContent === stopped, messages.en.stopped, { timeout: 5000 });
    await page.waitForFunction(() => qa.tracks.every(track => track.readyState === 'ended'));
    assert.equal(await page.$('#reconnect-hint'), null);
    const refused = await page.evaluate(() => qa.refused);
    await page.evaluate(() => { qa.refuse = false; });
    await page.waitForTimeout(2500);
    assert.equal(await page.evaluate(() => qa.connects), 2, 'Stop ends the retries: no pairing afterwards');
    assert.equal(await page.evaluate(() => qa.refused), refused);
    assert.equal(await page.evaluate(() => qa.invalid), undefined);
    await noViolations(page); assert.deepEqual(errors, []);
    await page.close();
  }

  // Arabic, right to left (0.9.0): the page mirrors (html dir="rtl"; the language picker, its
  // chevron and the sheet's close button at the other side), the level meter and the Radix sliders
  // run from the right (ArrowLeft raises), numbers stay left to right ("-3 dB", diagnostics) and
  // nothing leaves the screen. Then English again: everything from the left. The layout checks
  // need real Arabic glyphs (a missing font draws boxes of another width), so that is checked first.
  {
    const { page, errors } = await newPage(browser, () => localStorage.setItem('karaokelink.webLanguage', 'ar'), lanHost);
    await page.goto(pageUrl);
    await page.waitForSelector('#start:not([disabled])');
    assert.deepEqual(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir, document.getElementById('language').value]), ['ar', 'rtl', 'ar']);
    assert.equal(await text(page, '#start'), messages.ar.start);
    await page.evaluate(() => document.fonts.ready);
    const glyphs = await page.evaluate(() => {
      const context = document.createElement('canvas').getContext('2d');
      context.font = '16px ' + getComputedStyle(document.body).fontFamily;
      const width = (text) => Math.round(context.measureText(text).width * 10) / 10;
      return { alef: width('ا'), meem: width('م'), joined: width('ببب'), apart: 3 * width('ب') };
    });
    assert.ok(glyphs.alef > 0 && Math.abs(glyphs.alef - glyphs.meem) >= 1 && glyphs.joined < glyphs.apart - 1, 'a font with Arabic glyphs and joining is installed: ' + JSON.stringify(glyphs));
    const header = await page.evaluate(() => {
      const center = (node) => { const r = node.getBoundingClientRect(); return r.left + r.width / 2; };
      return { logo: center(document.querySelector('header svg')), picker: center(document.getElementById('language')), chevron: center(document.querySelector('[data-slot=native-select-icon]')), middle: innerWidth / 2 };
    });
    assert.ok(header.logo > header.middle && header.picker < header.middle && header.chevron < header.picker, 'Arabic: header mirrored ' + JSON.stringify(header));
    assert.ok(await page.evaluate(fits), 'Arabic: start screen overflows');
    await page.click('#start');
    await page.waitForFunction(live => document.getElementById('status').textContent === live, messages.ar.live, { timeout: 30000 });
    await page.waitForFunction(() => qa.audible > 10, null, { timeout: 10000 });
    // The meter's bar edges (px from the track's edges) while it shows a level between 0 and 100.
    const meterEdges = () => page.waitForFunction(() => {
      const track = document.getElementById('level').getBoundingClientRect(), bar = document.querySelector('#level .level-bar').getBoundingClientRect();
      return bar.width > 2 && bar.width < track.width - 2 && { left: Math.round(bar.left - track.left), right: Math.round(track.right - bar.right) };
    }, null, { timeout: 10000 }).then(handle => handle.jsonValue());
    const rtlMeter = await meterEdges();
    assert.ok(rtlMeter.right <= 1 && rtlMeter.left > 1, 'Arabic: the level meter grows from the right ' + JSON.stringify(rtlMeter));
    // A 0.8 PC shares the channel: the sliders fill from the right.
    await page.evaluate(() => { qa.pc = { v: 1, ack: 0, muted: false, gain: 1.5, bass: 0, treble: -3, reverb: 0.2, echo: 0.3 }; });
    await page.waitForFunction(() => document.getElementById('gain-value')?.textContent === '150%', null, { timeout: 5000 });
    const sliderView = () => page.evaluate(() => {
      const root = document.getElementById('gain'), track = root.querySelector('[data-slot=slider-track]').getBoundingClientRect();
      const range = root.querySelector('[data-slot=slider-range]').getBoundingClientRect(), thumb = root.querySelector('[role=slider]').getBoundingClientRect();
      const share = (value) => Math.round(value / track.width * 100) / 100;
      return { dir: root.getAttribute('dir'), left: share(range.left - track.left), right: share(track.right - range.right), thumb: share(thumb.left + thumb.width / 2 - track.left) };
    });
    const rtlSlider = await sliderView();
    assert.ok(rtlSlider.dir === 'rtl' && rtlSlider.right <= 0.01 && Math.abs(rtlSlider.left - 0.25) <= 0.03 && Math.abs(rtlSlider.thumb - 0.25) <= 0.08, 'Arabic: the 150% volume slider fills from the right ' + JSON.stringify(rtlSlider));
    await page.focus('#gain [role=slider]'); await page.keyboard.press('ArrowLeft');
    assert.equal(await text(page, '#gain-value'), '151%', 'Arabic: ArrowLeft raises the slider');
    await page.keyboard.press('ArrowRight');
    assert.equal(await text(page, '#gain-value'), '150%');
    await page.waitForFunction(() => qa.pc.gain === 1.5, null, { timeout: 3000 });
    // "-3 dB" reads left to right: the minus left of the 3, the unit after it.
    const treble = await page.evaluate(() => {
      const output = document.getElementById('treble-value'), node = output.firstChild;
      const left = (index) => { const range = document.createRange(); range.setStart(node, index); range.setEnd(node, index + 1); return range.getBoundingClientRect().left; };
      return { text: output.textContent, direction: getComputedStyle(output).direction, order: left(0) < left(1) && left(1) < left(3) };
    });
    assert.deepEqual(treble, { text: '-3 dB', direction: 'ltr', order: true }, 'Arabic: the dB value reads left to right');
    await page.click('#diagnostics-trigger');
    await page.waitForFunction(() => /\d ms/.test(document.getElementById('diagnostics-body')?.textContent || ''), null, { timeout: 10000 });
    assert.ok(await page.$$eval('#diagnostics-body > div', rows => rows.length > 2 && rows.every(row => {
      const label = row.querySelector('dt').getBoundingClientRect(), value = row.querySelector('dd > span[dir=ltr]');
      return value && getComputedStyle(value).unicodeBidi === 'isolate' && label.left > value.getBoundingClientRect().left;
    })), 'Arabic: diagnostics labels on the right, values left to right');
    assert.ok(await page.evaluate(fits), 'Arabic: live screen with the channel controls overflows');
    if (shots) await page.screenshot({ path: path.join(shots, 'web-mic-ar-channel.png'), fullPage: true });
    await page.click('#about-open');
    await page.waitForSelector('#about[data-state=open]');
    await page.waitForTimeout(550); // open animation
    const about = await page.evaluate(() => {
      const close = document.querySelector('#about [data-slot=sheet-close]').getBoundingClientRect(), sheet = document.getElementById('about').getBoundingClientRect();
      return { closeLeft: close.left + close.width / 2 < sheet.left + sheet.width / 2, version: getComputedStyle(document.getElementById('about-version')).direction, external: getComputedStyle(document.querySelector('#about li svg')).scale };
    });
    assert.deepEqual(about, { closeLeft: true, version: 'ltr', external: '-1 1' }, 'Arabic: About sheet mirrored');
    assert.ok(await page.evaluate(fits), 'Arabic: About sheet overflows');
    if (shots) await page.screenshot({ path: path.join(shots, 'web-mic-ar-about-rtl.png') });
    await page.keyboard.press('Escape');
    await page.waitForSelector('#about', { state: 'detached' });
    // English again: left to right, the meter and the slider from the left.
    await page.selectOption('#language', 'en');
    await page.waitForFunction(() => document.documentElement.dir === 'ltr' && document.documentElement.lang === 'en');
    const ltrMeter = await meterEdges();
    assert.ok(ltrMeter.left <= 1 && ltrMeter.right > 1, 'English: the level meter grows from the left ' + JSON.stringify(ltrMeter));
    const ltrSlider = await sliderView();
    assert.ok(ltrSlider.dir === 'ltr' && ltrSlider.left <= 0.01 && Math.abs(ltrSlider.right - 0.25) <= 0.03 && Math.abs(ltrSlider.thumb - 0.75) <= 0.08, 'English: the slider fills from the left ' + JSON.stringify(ltrSlider));
    await page.click('#stop');
    await page.waitForFunction(() => qa.tracks.every(track => track.readyState === 'ended'));
    assert.equal(await page.evaluate(() => qa.invalid), undefined);
    await noViolations(page); assert.deepEqual(errors, []);
    await page.close();
  }

  // Every language: no horizontal scroll on the main screen, in the name editor or in the sheets
  // (with a long 32-character name).
  await mic.click('#name-edit'); await mic.fill('#name-input', 'Ｗ'.repeat(32)); await mic.click('#name-save');
  const truncatedLabels = [];
  for (const language of LANGUAGES) {
    await mic.selectOption('#language', language);
    await mic.waitForFunction(language => document.documentElement.lang === language, language);
    await mic.evaluate(() => document.fonts.ready); // Sarabun (font-display: swap) settles before measuring
    assert.equal(await text(mic, '#start'), messages[language].start);
    assert.equal(await mic.evaluate(() => document.documentElement.dir), textDirection(language), language + ': page direction');
    assert.ok(await mic.evaluate(fits), language + ': main screen overflows');
    assert.ok(await mic.evaluate(() => [...document.querySelectorAll('[data-slot=badge], button')].every(node => node.scrollHeight <= node.clientHeight + 1 && node.scrollWidth <= node.clientWidth + 1)), language + ': clipped text');
    // Truncated (ellipsis) Start label, and Mute/Unmute/Stop in the half-width live buttons: they may wrap to two lines but never clip.
    const truncated = await mic.evaluate(labels => {
      const start = document.getElementById('start'), clipped = [];
      if (start.querySelector('span').scrollWidth > start.querySelector('span').clientWidth + 1) clipped.push(start.textContent);
      const half = (start.getBoundingClientRect().width - 12) / 2; // grid-cols-2 gap-3
      for (const label of labels) {
        const copy = start.cloneNode(true); copy.removeAttribute('id'); copy.style.width = half + 'px'; copy.querySelector('span').textContent = label;
        copy.querySelector('svg').classList.remove('size-5'); // live buttons use the default 16 px icon
        copy.className = copy.className.split(/\s+/).filter(c => !['px-6', 'has-[>svg]:px-5', 'text-base', 'whitespace-nowrap', 'h-14', 'w-full'].includes(c)).join(' ') + ' min-w-0 h-auto min-h-14 whitespace-normal py-2 px-3 text-sm has-[>svg]:px-3'; // like tailwind-merge in Button copy.querySelector('span').className = 'min-w-0 break-words text-center leading-tight'; // same classes as the live buttons in App.tsx
        start.parentNode.appendChild(copy);
        const span = copy.querySelector('span'), lines = Math.round(span.getBoundingClientRect().height / parseFloat(getComputedStyle(span).lineHeight));
        if (span.scrollWidth > span.clientWidth + 1 || lines > 2) clipped.push(label + ' (' + span.scrollWidth + '>' + span.clientWidth + ', ' + lines + ' lines)');
        copy.remove();
      }
      return clipped;
    }, [messages[language].mute, messages[language].unmute, messages[language].stop]);
    if (truncated.length) truncatedLabels.push(language + ': ' + truncated.join(', '));
    if (shots) await mic.screenshot({ path: path.join(shots, 'web-mic-' + language + '.png'), fullPage: true });
    assert.equal(await text(mic, '#name-row > span'), messages[language].nameLabel);
    await mic.click('#name-edit');
    await mic.waitForSelector('#name-input');
    assert.ok(await mic.evaluate(fits), language + ': name editor overflows');
    assert.ok(await mic.evaluate(() => [...document.querySelectorAll('button')].every(node => node.scrollWidth <= node.clientWidth + 1)), language + ': clipped name buttons');
    if (shots) await mic.screenshot({ path: path.join(shots, 'web-mic-' + language + '-name.png'), fullPage: true });
    await mic.keyboard.press('Escape');
    await mic.waitForSelector('#name-edit');
    for (const sheet of ['about', 'manual', 'changelog']) {
      await mic.click('#' + sheet + '-open');
      await mic.waitForSelector('#' + sheet + '[data-state=open]');
      if (sheet === 'changelog') {
        await mic.waitForSelector('#changelog-body .release');
        // Every release shows its time (the running version: the build's commit time from version.json) in the UI language.
        const [times, built] = await Promise.all([
          mic.$$eval('#changelog-body .release', sections => sections.map(section => [section.querySelector('time')?.getAttribute('datetime') || '', section.querySelector('time')?.textContent || ''])),
          mic.evaluate(() => fetch('version.json').then(response => response.json())),
        ]);
        assert.ok(times.length > 2 && times.every(([, shown]) => shown), language + ': release times ' + JSON.stringify(times.slice(0, 2)));
        const latest = messages[language].latest.replace('{version}', (/^\d/.test(built.version) ? 'v' : '') + built.version);
        if (built.time && await text(mic, '#changelog-body .release h3') === latest) assert.equal(times[0][0], built.time, language + ': latest entry shows the build time');
        assert.equal(times[1][1], await mic.evaluate(([value, locale]) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium' }).format(new Date(value)), [times[1][0], intlLocale(language)]), language + ': localized time');
        assert.ok(times.every(([, shown]) => /\d/.test(shown) && !/[٠-٩۰-۹]/.test(shown)), language + ': Western digits ' + times[1][1]);
      }
      if (sheet === 'about') assert.match(await text(mic, '#about-version'), /^(dev|v?[\w.+-]+)( \([0-9a-f]{7}\))?$/);
      if (sheet === 'about') {
        const support = await mic.$eval('#about-support', a => ({ href: a.getAttribute('href'), target: a.target, rel: a.rel, text: a.textContent, clipped: a.scrollWidth > a.clientWidth + 1 }));
        assert.deepEqual(support, { href: 'https://github.com/saycodedevelop/FREEMIC/blob/main/docs/SUPPORT.md', target: '_blank', rel: 'noopener noreferrer', text: messages[language].support, clipped: false }, language + ': support link');
        assert.equal(await text(mic, '#about-support-hint'), messages[language].supportHint);
        assert.ok((await text(mic, '#about')).includes(messages[language].developer), language + ': developer credit');
        for (const [id, page, key] of [['about-privacy', 'privacy', 'privacyPolicy'], ['about-terms', 'terms', 'termsOfUse']]) {
          const link = await mic.$eval('#' + id, a => ({ href: a.getAttribute('href'), target: a.target, rel: a.rel, text: a.textContent }));
          assert.deepEqual(link, { href: './' + page + '.html?lang=' + language, target: '_blank', rel: 'noopener', text: messages[language][key] }, language + ': ' + page + ' link');
        }
      }
      await mic.waitForTimeout(550); // open animation
      assert.ok(await mic.evaluate(fits), language + ': ' + sheet + ' overflows');
      assert.ok(await mic.$eval('#' + sheet, node => node.scrollWidth <= node.clientWidth), language + ': ' + sheet + ' scrolls sideways');
      if (shots && (sheet === 'manual' || language === 'th' || language === 'en')) await mic.screenshot({ path: path.join(shots, 'web-mic-' + language + '-' + sheet + '.png') });
      await mic.keyboard.press('Escape');
      await mic.waitForSelector('#' + sheet, { state: 'detached' });
    }
  }
  assert.deepEqual(truncatedLabels, [], 'truncated button labels');
  const manual = messages.th.manualRoles;
  await mic.selectOption('#language', 'th');
  await mic.click('#manual-open'); await mic.waitForSelector('#manual[data-state=open]');
  assert.ok((await text(mic, '#manual')).includes(manual), 'manual explains the main device');
  for (const key of ['manualName', 'manualMute', 'manualSound']) assert.ok((await text(mic, '#manual')).includes(messages.th[key]), 'manual: ' + key);
  await mic.keyboard.press('Escape'); await mic.waitForSelector('#manual', { state: 'detached' });
  assert.equal(relayState.posts.length, 0, 'a reachable LAN host never uses the relay');
  // Sarabun: self-hosted (font-src 'self'), Thai block only, first in the stack in every language.
  for (const language of ['en', 'th']) {
    await mic.selectOption('#language', language);
    await mic.waitForFunction(language => document.documentElement.lang === language, language);
    await mic.evaluate(() => document.fonts.ready);
    assert.match(await mic.evaluate(() => getComputedStyle(document.body).fontFamily), /^"?Sarabun"?,/, language + ': Sarabun first');
    assert.equal(await mic.evaluate(() => document.fonts.check('16px Sarabun', 'ก') && document.fonts.check('600 16px Sarabun', 'ไทย')), true, language + ': Sarabun loaded for Thai');
  }
  assert.deepEqual(await mic.evaluate(() => [...document.fonts].filter(face => face.family.replace(/"/g, '') === 'Sarabun').map(face => face.weight + ' ' + face.unicodeRange + ' ' + face.status).sort()),
    ['400 U+E00-E7F loaded', '500 U+E00-E7F loaded', '600 U+E00-E7F loaded']);
  assert.deepEqual(await mic.evaluate(() => [...new Set(performance.getEntriesByType('resource').map(entry => entry.name).filter(name => /\.(woff2?|ttf|otf)(\?|$)/.test(name))
    .map(name => (new URL(name).origin === location.origin ? '' : 'REMOTE ') + new URL(name).pathname.replace(/^.*\/assets\/(sarabun-thai-[a-z]+)-[\w-]+\.woff2$/, '$1')))].sort()),
    ['sarabun-thai-medium', 'sarabun-thai-regular', 'sarabun-thai-semibold'], 'Sarabun served from the page');

  // Privacy Policy and Terms of Use pages: one language shown (?lang=, else the browser's), the
  // switcher, Sarabun for Thai, Arabic right to left, no horizontal scroll, no CSP violations and
  // no request leaving the site (the CSP has no connect-src; links are only navigations).
  for (const [locale, page, query, expected] of [['en-US', 'privacy', '?lang=th', 'th'], ['en-US', 'terms', '?lang=en', 'en'], ['th-TH', 'privacy', '', 'th'], ['de-DE', 'terms', '', 'de'],
    ['sw-KE', 'privacy', '?lang=xx', 'en'], ['ar-SA', 'privacy', '', 'ar'], ['en-US', 'terms', '?lang=ar', 'ar']]) {
    const context = await browser.newContext({ viewport: VIEWPORT, locale });
    const legal = await context.newPage();
    const legalErrors = []; legal.on('pageerror', e => legalErrors.push(e.message));
    const requests = []; legal.on('request', request => requests.push(request.url()));
    await legal.addInitScript(watchCsp);
    await legal.goto(origin + '/FREEMIC/' + page + '.html' + query);
    await legal.waitForFunction(expected => document.documentElement.lang === expected, expected);
    const view = await legal.evaluate(() => ({
      shown: [...document.querySelectorAll('section[data-lang]')].filter(section => !section.hidden && section.offsetHeight > 0).map(section => section.dataset.lang),
      current: document.querySelector('nav a[aria-current]')?.dataset.lang, title: document.title, h1: document.querySelector('section:not([hidden]) h1')?.textContent,
      fits: document.documentElement.scrollWidth <= innerWidth, headings: document.querySelectorAll('section:not([hidden]) h2').length,
      background: getComputedStyle(document.body).backgroundColor, font: getComputedStyle(document.body).fontFamily,
      dir: document.documentElement.dir, direction: getComputedStyle(document.querySelector('section:not([hidden])')).direction,
      brandRight: document.querySelector('.brand').getBoundingClientRect().left > innerWidth / 2,
      listPadding: (({ paddingLeft, paddingRight }) => paddingLeft + ' ' + paddingRight)(getComputedStyle(document.querySelector('section:not([hidden]) ul'))),
      code: [...new Set([...document.querySelectorAll('section:not([hidden]) code')].map(node => getComputedStyle(node).direction))],
    }));
    assert.deepEqual(view.shown, [expected], page + ' ' + query + ' in ' + locale);
    assert.equal(view.current, expected); assert.equal(view.title, view.h1); assert.match(view.title, /KaraokeLink/);
    assert.equal(view.headings, 8); assert.ok(view.fits, page + ' ' + expected + ': scrolls sideways');
    assert.ok(await legal.evaluate(fits), page + ' ' + expected + ': content outside the screen');
    // Arabic right to left: the brand on the right, list bullets and their indent on the right; host names stay left to right.
    const rtl = textDirection(expected) === 'rtl';
    assert.deepEqual([view.dir, view.direction, view.brandRight, view.listPadding], rtl ? ['rtl', 'rtl', true, '0px 22px'] : ['ltr', 'ltr', false, '22px 0px'], page + ' ' + expected + ': direction');
    assert.ok(view.code.every(direction => direction === 'ltr'), page + ' ' + expected + ': code spans left to right');
    if (shots && rtl) await legal.screenshot({ path: path.join(shots, 'web-mic-' + page + '-ar.png'), fullPage: false });
    if (rtl && query) {
      // The switcher stays usable from the mirrored page: English (left to right), then Arabic again.
      await legal.click('nav a[data-lang=en]');
      await legal.waitForFunction(() => document.documentElement.lang === 'en' && document.documentElement.dir === 'ltr');
      await legal.click('nav a[data-lang=ar]');
      await legal.waitForFunction(() => document.documentElement.lang === 'ar' && document.documentElement.dir === 'rtl');
      assert.equal(new URL(legal.url()).search, '?lang=ar');
      assert.equal(await legal.evaluate(() => document.querySelector('nav a[aria-current]')?.dataset.lang), 'ar');
    }
    assert.equal(view.background, 'rgb(9, 9, 11)', 'dark page'); assert.match(view.font, /^"?Sarabun"?,/);
    if (expected === 'th') {
      await legal.evaluate(() => document.fonts.ready);
      assert.equal(await legal.evaluate(() => document.fonts.check('16px Sarabun', 'ก') && document.fonts.check('600 16px Sarabun', 'ไทย')), true, 'Sarabun for Thai on the ' + page + ' page');
    }
    if (shots && (expected === 'th' || expected === 'en')) await legal.screenshot({ path: path.join(shots, 'web-mic-' + page + '-' + expected + '.png'), fullPage: false });
    if (locale === 'en-US' && page === 'privacy') {
      // Switcher: in place, the address keeps the choice; then the link to the terms in that language.
      await legal.click('nav a[data-lang=en]');
      await legal.waitForFunction(() => document.documentElement.lang === 'en');
      assert.equal(new URL(legal.url()).search, '?lang=en');
      assert.equal(await legal.evaluate(() => document.title), 'KaraokeLink Privacy Policy');
      await legal.click('section[data-lang=en] a[href="terms.html?lang=en"]');
      await legal.waitForFunction(() => document.title === 'KaraokeLink Terms of Use');
    }
    await noViolations(legal);
    assert.deepEqual(legalErrors, []);
    assert.deepEqual(requests.filter(url => new URL(url).origin !== origin), [], page + ': requests leaving the site');
    await context.close();
  }

  // Direct LAN unreachable (as Safari's mixed-content block makes fetch throw TypeError):
  // pair through the encrypted relay with an in-browser stand-in for the PC host.
  const host = await browser.newPage();
  const hostErrors = []; host.on('pageerror', e => hostErrors.push(e.message));
  await host.goto(origin + '/relay-host');
  await host.waitForFunction(() => window.relayReady === true);
  assert.equal(await host.evaluate(() => KaraokeRelay.BASE), relayBase);
  await host.evaluate(async key => {
    const R = KaraokeRelay, keys = await R.derive(key);
    const qa = window.qa = { packets: 0, audible: 0, connects: 0, byes: 0, invalid: false, receiver: null };
    const source = new EventSource(R.BASE + '/' + keys.topic + '/sse?since=' + (Math.floor(Date.now() / 1000) - 30));
    source.onmessage = async event => {
      const envelope = JSON.parse(event.data); if (envelope.event !== 'message') return;
      let value; try { value = await R.decode(keys, keys.topic, envelope.message); } catch { qa.invalid = true; return; }
      if (value.v !== 1 || Math.abs(Date.now() - value.ts) > 30000) { qa.invalid = true; return; }
      if (value.type === 'bye') { qa.byes++; qa.receiver?.close(); return; }
      if (value.type !== 'connect' || !/^[0-9a-f]{64}$/.test(value.secret) || !value.offer.includes('m=application')) { qa.invalid = true; return; }
      qa.connects++;
      const receiver = qa.receiver = new RTCPeerConnection({ iceServers: [] });
      receiver.ondatachannel = ({ channel }) => {
        channel.binaryType = 'arraybuffer';
        channel.onopen = () => channel.send(JSON.stringify({ session: 7 }));
        channel.onmessage = message => {
          if (typeof message.data === 'string') return;
          const view = new DataView(message.data);
          if (view.byteLength !== 504 || view.getUint32(0) !== 0x4b4c4131 || view.getUint32(4) !== 7) { qa.invalid = true; return; }
          qa.packets++; let peak = 0; for (let i = 24; i < 504; i += 2) peak = Math.max(peak, Math.abs(view.getInt16(i)));
          if (peak) qa.audible++;
        };
      };
      await receiver.setRemoteDescription({ type: 'offer', sdp: value.offer });
      await receiver.setLocalDescription(await receiver.createAnswer());
      while (receiver.iceGatheringState !== 'complete') await new Promise(r => setTimeout(r, 20));
      const reply = await keys.replyTopic(value.id);
      await fetch(R.BASE + '/' + reply, { method: 'POST', body: await R.encode(keys, reply, { v: 1, type: 'answer', id: value.id, answer: receiver.localDescription.sdp }) });
    };
    await new Promise(resolve => source.addEventListener('open', resolve, { once: true }));
  }, KEY);
  const trackCount = await mic.evaluate(() => qa.tracks.length);
  await mic.selectOption('#language', 'en');
  await mic.evaluate(() => { qa.deny = true; }); await mic.click('#start');
  await mic.waitForFunction(live => document.getElementById('status').textContent === live, messages.en.live, { timeout: 30000 });
  await host.waitForFunction(() => qa.audible > 10, null, { timeout: 30000 });
  assert.equal(await mic.evaluate(() => qa.tracks.length), trackCount + 1, 'relay pairing captures once');
  await mic.click('#stop');
  await host.waitForFunction(() => qa.byes === 1, null, { timeout: 10000 });
  const relayed = await host.evaluate(() => ({ connects: qa.connects, invalid: qa.invalid }));
  assert.deepEqual(relayed, { connects: 1, invalid: false });
  assert.deepEqual(relayState.posts.map(post => post.topic === relayState.posts[0].topic), [true, false, true], 'connect, answer, bye');
  const sizes = relayState.posts.map(post => post.message.length);
  for (const post of relayState.posts) {
    assert.ok(post.message.length <= 4096 && /^[A-Za-z0-9_-]+$/.test(post.message), 'opaque base64url under the ntfy limit');
    assert.ok(!/m=application|candidate|bbbbbbbb|secret/.test(post.message), 'nothing readable reaches the relay');
  }

  // Relay unreachable too: show the relay error without ever starting capture.
  relayState.down = true;
  await mic.click('#start');
  await mic.waitForFunction(relay => document.getElementById('message').textContent === relay, messages.en.relay, { timeout: 15000 });
  assert.equal(await mic.evaluate(() => qa.tracks.length), trackCount + 1, 'no capture when neither LAN nor relay is reachable');
  assert.equal(await text(mic, '#status'), messages.en.offline);
  // The long offline status and error text wrap without clipping in every language.
  const unclipped = () => [...document.querySelectorAll('[data-slot=badge], #message, button')].every(node => node.scrollHeight <= node.clientHeight + 1 && node.scrollWidth <= node.clientWidth + 1);
  for (const language of LANGUAGES) {
    await mic.selectOption('#language', language);
    await mic.waitForFunction(language => document.documentElement.lang === language, language);
    assert.equal(await text(mic, '#message'), messages[language].relay);
    assert.ok(await mic.evaluate(() => document.documentElement.scrollWidth <= innerWidth), language + ': error screen overflows');
    assert.ok(await mic.evaluate(unclipped), language + ': clipped text on the error screen');
    if (shots) await mic.screenshot({ path: path.join(shots, 'web-mic-' + language + '-relay-error.png'), fullPage: true });
  }
  await mic.selectOption('#language', 'en');
  await noViolations(mic);
  assert.deepEqual(micErrors, []); assert.deepEqual(hostErrors, []);
  await mic.close(); await host.close();
  console.log('PASS: web microphone in ' + path.basename(executablePath) + ' at 360x740: QR fragment handling (/FREEMIC/ and /), direct capture + AudioWorklet fallback each delivering real PCM over WebRTC with level meter, gain, mute/unmute, stop and diagnostics path/RTT; name in hello, renamed live and kept after reload; kicked by the PC: countdown, automatic re-pairing with the same capture, 0 = at once, Stop while waiting; a dropped link (no pongs, PC unreachable): reconnecting with the same capture and mute, re-paired by itself, Stop while reconnecting; name editor, sheets (About with the support link) and no horizontal scroll in ' + LANGUAGES.length + ' languages; Arabic right to left (mirrored header and sheets, level meter and sliders from the right, numbers left to right, Arabic glyphs present);LAN-blocked pairing through the encrypted relay with real audio (relay bodies ' + sizes.join('/') + ' bytes); relay-down error without capture; privacy/terms pages (?lang=, browser language, switcher, Thai font, Arabic right to left, no requests leaving the site); no CSP violations' + (shots ? '; screenshots in ' + shots : ''));
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  for (const subscriber of relayState.subscribers) subscriber.res.destroy();
  await new Promise(resolve => relayServer.close(resolve));
}
