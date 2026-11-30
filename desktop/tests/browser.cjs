const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright-core');
(async () => {
  const root = path.resolve(__dirname, '../..');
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
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/relay-host') { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><title>host</title><script src="/mic/relay.js"></script>'); return; }
      const base = url.pathname.startsWith('/desktop/') ? 'desktop/ui' : 'web-mic/public';
      const name = url.pathname.replace(/^\/(desktop|mic)\//, '') || 'index.html';
      if (name.includes('..')) throw Error('path');
      const file = path.join(root, base, name);
      res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' })[path.extname(file)] || 'text/plain');
      let content = await fs.readFile(file);
      // Point the page's relay at the local mock (production code keeps a single constant).
      if (name === 'relay.js') content = content.toString('utf8').replace("const BASE = 'https://ntfy.sh';", 'const BASE = ' + JSON.stringify(relayBase) + ';');
      res.end(content);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const executablePath = process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
  let browser;
  try {
    browser = await chromium.launch({ executablePath, headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
    const page = await browser.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    const changelogText = await fs.readFile(path.join(root, 'CHANGELOG.md'), 'utf8');
    await page.addInitScript(changelogText => {
      window.openedLinks = []; window.hostCalls = []; window.muteCalls = []; window.hostRunning = true;
      window.__TAURI__ = { core: { invoke: async (command, args) => {
        if (command === 'desktop_info') return { version: '9.8.7', maxMicrophones: 8 };
        if (command === 'changelog') return changelogText;
        if (command === 'open_link') { window.openedLinks.push(args.key); return null; }
        if (command === 'list_outputs') return [{ id: 'usb', name: 'USB Audio Device with a long name', supported: true }];
        if (command === 'start_host' || command === 'stop_host') { window.hostCalls.push(command); window.hostRunning = command === 'start_host'; return null; }
        if (command === 'set_mic_muted') { window.muteCalls.push(args.muted); return null; }
        if (command === 'open_music') throw new Error('open_music was removed');
        if (command === 'set_low_latency') { window.lowLatencyCalls = [...(window.lowLatencyCalls || []), args.enabled]; return null; }
        if (command === 'host_status') return { running: window.hostRunning, outputBufferMs: 10, addresses: ['192.168.1.20', '10.0.0.4'], output: 'USB Audio Device', outputId: '', microphones: ['192.168.1.21', 'Browser', '192.168.1.23', '192.168.1.24', 'Browser', '192.168.1.26', '192.168.1.27'], peers: [{ slot: 1, kind: 'android', address: '192.168.1.21', level: 0.4, bufferMs: 15 }, { slot: 2, kind: 'browser', address: 'Web microphone', level: 0.7, bufferMs: 45 }, ...[3, 4, 6, 7].map(slot => ({ slot, kind: 'android', address: '192.168.1.2' + slot, level: 0.2, bufferMs: 60 })), { slot: 5, kind: 'browser', address: '', level: 0.5, bufferMs: 15 }], packets: 2400, dropped: 0, uptimeMs: 62000, webState: 'ready', webUrl: 'https://example.test/#room=1', webQrSvg: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="white"/></svg>' };
      } } };
    }, changelogText);
    for (const size of [{ width: 1100, height: 720 }, { width: 900, height: 600 }]) {
      await page.setViewportSize(size); await page.goto(origin + '/desktop/');
      await page.waitForFunction(() => document.querySelectorAll('.mic-card').length === 8);
      assert.equal(await page.textContent('#count'), '7 / 8');
      assert.equal(await page.textContent('.mic-card:nth-child(2) .mic-latency'), '≈45 ms');
      assert.deepEqual(await page.evaluate(() => window.lowLatencyCalls), [true]);
      // The in-app music window is gone: music plays from any app or browser on the PC.
      assert.ok(await page.evaluate(() => !document.querySelector('.music-panel, #music-url, #music-form')));
      await page.waitForFunction(() => document.getElementById('host-switch').getAttribute('aria-checked') === 'true' && !document.getElementById('host-switch').disabled);
      assert.equal(await page.getAttribute('#mic-sound', 'aria-checked'), 'true');
      assert.equal(await page.isHidden('#muted-badge'), true);
      for (const language of ['th', 'en', 'zh-CN', 'vi', 'id']) {
        await page.selectOption('#language', language);
        for (const muted of [false, true]) {
        if (muted) await page.click('#mic-sound');
        const overflow = await page.evaluate(() => {
          const failures = [];
          for (const element of document.querySelectorAll('.panel, .app-header, .mic-card, .section-heading, .switch, #muted-badge:not([hidden])')) {
            if (element.scrollHeight > element.clientHeight + 2 || element.scrollWidth > element.clientWidth + 2) failures.push(element.className + ':' + element.scrollWidth + '/' + element.clientWidth + ',' + element.scrollHeight + '/' + element.clientHeight);
          }
          for (const id of ['host-switch', 'mic-sound', 'output-device', 'refresh-outputs', 'gain', 'copy-web', 'web-qr', 'minimize-tray', 'low-latency', 'help-open']) {
            const r = document.getElementById(id).getBoundingClientRect();
            if (r.x < 0 || r.y < 0 || r.right > innerWidth || r.bottom > innerHeight || r.height < 1) failures.push(id + ':outside');
          }
          for (const element of document.querySelectorAll('.mic-meta')) { if (element.getBoundingClientRect().height < 10) failures.push('hidden microphone address'); }
          for (const element of document.querySelectorAll('.mic-latency, #output-buffer')) {
            const r = element.getBoundingClientRect(), card = element.closest('.mic-card, .app-footer').getBoundingClientRect();
            if (r.width < 10 || r.right > card.right + 1 || element.scrollWidth > element.clientWidth + 2) failures.push('hidden latency ' + element.textContent);
          }
          if (document.querySelectorAll('.mic-latency').length !== 7) failures.push('latency count');
          return failures;
        });
        if (overflow.length) await page.screenshot({ path: path.join(root, '.desktop-tools/fail.png') });
        assert.deepEqual(overflow, [], size.width + 'x' + size.height + '/' + language + (muted ? '/muted' : ''));
        if (muted) {
          assert.equal(await page.isVisible('#muted-badge'), true);
          assert.equal(await page.getAttribute('#mic-sound', 'aria-checked'), 'false');
          // Keyboard operable: Space on the focused switch turns microphone sound back on.
          await page.focus('#mic-sound'); await page.keyboard.press('Space');
          await page.waitForFunction(() => document.getElementById('mic-sound').getAttribute('aria-checked') === 'true');
          assert.equal(await page.isHidden('#muted-badge'), true);
        }
        }
        await page.click('#help-open');
        for (const tab of ['about', 'manual', 'changelog']) {
          await page.click('#tab-' + tab);
          if (tab === 'changelog') await page.waitForSelector('#changelog-list .release');
          const dialog = await page.evaluate(tab => {
            const failures = [];
            const box = document.querySelector('.dialog').getBoundingClientRect();
            if (box.x < 0 || box.y < 0 || box.right > innerWidth || box.bottom > innerHeight) failures.push('dialog outside');
            for (const element of document.querySelectorAll('.dialog-header, .tabs, #pane-' + tab + ' .links')) {
              if (element.scrollWidth > element.clientWidth + 2) failures.push(element.className + ' overflow');
            }
            for (const id of ['tab-about', 'tab-manual', 'tab-changelog', 'help-close']) {
              const r = document.getElementById(id).getBoundingClientRect();
              if (r.x < box.x || r.right > box.right + 1 || r.height < 1) failures.push(id + ':outside');
            }
            if (document.getElementById('pane-' + tab).hidden) failures.push(tab + ' hidden');
            return failures;
          }, tab);
          assert.deepEqual(dialog, [], size.width + 'x' + size.height + '/' + language + '/' + tab);
        }
        const latest = await page.textContent('#changelog-list .release.latest h3');
        assert.ok(latest.startsWith('v9.8.7'), latest);
        assert.ok(await page.evaluate(() => !document.querySelector('#changelog-list a, #changelog-list b, #changelog-list code')));
        await page.keyboard.press('Escape');
        assert.equal(await page.isHidden('#help'), true);
      }
      await page.waitForTimeout(300); // let switch transitions settle before the screenshot
      await page.screenshot({ path: path.join(root, '.desktop-tools/desktop-dashboard-' + size.width + '.png') });
    }
    assert.deepEqual(await page.evaluate(() => window.muteCalls), [true, false, true, false, true, false, true, false, true, false]);
    await page.screenshot({ path: path.join(root, '.desktop-tools/desktop-dashboard.png') });
    // Host switch: On -> Stop Host (stays stopped across polls), Off -> Start Host; mute is untouched.
    await page.click('#mic-sound'); await page.waitForSelector('#muted-badge:not([hidden])'); await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(root, '.desktop-tools/desktop-dashboard-muted.png') });
    await page.click('#host-switch');
    await page.waitForFunction(() => document.getElementById('host-switch').getAttribute('aria-checked') === 'false');
    await page.waitForTimeout(1600);
    assert.equal(await page.getAttribute('#host-switch', 'aria-checked'), 'false');
    await page.focus('#host-switch'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('host-switch').getAttribute('aria-checked') === 'true');
    assert.deepEqual(await page.evaluate(() => window.hostCalls), ['stop_host', 'start_host']);
    assert.equal(await page.getAttribute('#mic-sound', 'aria-checked'), 'false');
    await page.click('#mic-sound'); await page.waitForSelector('#muted-badge', { state: 'hidden' });
    await page.click('#help-open'); await page.click('#tab-about'); await page.click('#link-releases');
    assert.deepEqual(await page.evaluate(() => window.openedLinks), ['releases']);
    await page.screenshot({ path: path.join(root, '.desktop-tools/desktop-about.png') });
    await page.click('#tab-changelog'); await page.waitForSelector('#changelog-list .release');
    await page.screenshot({ path: path.join(root, '.desktop-tools/desktop-changelog.png') });
    await page.click('#help-close');
    assert.deepEqual(errors, []);
    await page.close();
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
        if (String(url).endsWith('/health')) return new Response(JSON.stringify({ ok: true, protocol: 'KaraokeLink/1' }));
        if (options.method === 'POST') {
          receiver = new RTCPeerConnection({ iceServers: [] });
          receiver.ondatachannel = event => {
            const channel = event.channel; channel.binaryType = 'arraybuffer';
            channel.onopen = () => channel.send(JSON.stringify({ session: 42 }));
            channel.onmessage = event => {
              if (typeof event.data === 'string') {
                // Like the PC host: echo the page's ping time so it can show the round trip.
                let value; try { value = JSON.parse(event.data); } catch { return; }
                if (value?.type === 'ping' && typeof value.t === 'number') { qa.pings = (qa.pings || 0) + 1; channel.send(JSON.stringify({ type: 'pong', t: value.t })); }
                return;
              }
              const view = new DataView(event.data);
              if (view.byteLength !== 504 || view.getUint32(0) !== 0x4b4c4131 || view.getUint32(4) !== 42 || view.getUint32(16) !== 48000 || view.getUint16(20) !== 240) { qa.invalid = true; return; }
              qa.packets++; let peak = 0; for (let i = 24; i < 504; i += 2) peak = Math.max(peak, Math.abs(view.getInt16(i)));
              if (peak) qa.audible++; else qa.silent++;
            };
          };
          await receiver.setRemoteDescription({ type: 'offer', sdp: JSON.parse(options.body).offer });
          await receiver.setLocalDescription(await receiver.createAnswer());
          while (receiver.iceGatheringState !== 'complete') await new Promise(r => setTimeout(r, 20));
          answer = receiver.localDescription.sdp;
        }
        if (options.method === 'DELETE') receiver?.close();
        return new Response(JSON.stringify({ answer }), { headers: { 'Content-Type': 'application/json' } });
      };
    };
    // Real capture, PCM, mute/unmute and stop over the LAN path; the diagnostics panel must
    // name the capture path in use and show the round trip measured with ping/pong.
    async function lanRun(page, pathLabel) {
      await page.goto(origin + '/mic/#hosts=127.0.0.1&port=40103&key=' + 'b'.repeat(64));
      assert.equal(await page.evaluate(() => qa.tracks.length), 0, 'no capture before Start');
      await page.click('#start');
      await page.waitForFunction(() => qa.audible > 10, null, { timeout: 30000 });
      assert.equal(await page.evaluate(() => qa.invalid), undefined);
      await page.click('#diagnostics summary');
      await page.waitForFunction(label => document.getElementById('diagnostics-body').textContent.includes(label), pathLabel, { timeout: 10000 });
      await page.waitForFunction(() => qa.pings > 0 && /\d ms \(min/.test(document.getElementById('diagnostics-body').textContent), null, { timeout: 10000 });
      await page.click('#mute'); const before = await page.evaluate(() => qa.silent);
      await page.waitForFunction(before => qa.silent > before + 10, before);
      await page.click('#mute'); const audible = await page.evaluate(() => qa.audible);
      await page.waitForFunction(before => qa.audible > before + 10, audible);
      await page.click('#stop');
      await page.waitForFunction(() => qa.tracks.every(track => track.readyState === 'ended'));
      return page.evaluate(() => document.getElementById('diagnostics-body').textContent);
    }
    const mic = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const mobileErrors = []; mic.on('pageerror', e => mobileErrors.push(e.message));
    await mic.addInitScript(lanHost);
    await lanRun(mic, 'direct (MediaStreamTrackProcessor)');
    // Fallback: without MediaStreamTrackProcessor the page captures through the AudioWorklet.
    const fallback = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const fallbackErrors = []; fallback.on('pageerror', e => fallbackErrors.push(e.message));
    await fallback.addInitScript(() => { delete window.MediaStreamTrackProcessor; });
    await fallback.addInitScript(lanHost);
    const fallbackDiag = await lanRun(fallback, 'AudioWorklet');
    assert.ok(!fallbackDiag.includes('direct'), fallbackDiag);
    assert.deepEqual(fallbackErrors, []);
    await fallback.close();
    for (const language of ['th', 'en', 'zh-CN', 'vi', 'id']) {
      await mic.selectOption('#language', language);
      assert.ok(await mic.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    assert.equal(relayState.posts.length, 0, 'a reachable LAN host never uses the relay');

    // Direct LAN unreachable (as Safari's mixed-content block makes fetch throw TypeError):
    // pair through the encrypted relay with an in-browser stand-in for the PC host.
    const host = await browser.newPage();
    const hostErrors = []; host.on('pageerror', e => hostErrors.push(e.message));
    await host.goto(origin + '/relay-host');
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
    }, 'b'.repeat(64));
    const trackCount = await mic.evaluate(() => qa.tracks.length);
    await mic.selectOption('#language', 'en');
    await mic.evaluate(() => { qa.deny = true; }); await mic.click('#start');
    await mic.waitForFunction(() => document.getElementById('status').textContent === WebMicMessages.en.live, null, { timeout: 30000 });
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
    await mic.waitForFunction(() => document.getElementById('message').textContent === WebMicMessages.en.relay, null, { timeout: 15000 });
    assert.equal(await mic.evaluate(() => qa.tracks.length), trackCount + 1, 'no capture when neither LAN nor relay is reachable');
    assert.deepEqual(mobileErrors, []); assert.deepEqual(hostErrors, []);
    console.log('PASS: 20 desktop language/layout cases (normal and muted) with 8 microphones, Host and microphone-sound switches and About/manual/changelog dialogs; real microphone capture (direct capture + AudioWorklet fallback, each with WebRTC PCM, mute/unmute, stop and diagnostics path/RTT); LAN-blocked pairing through the encrypted relay with real audio (relay bodies ' + sizes.join('/') + ' bytes) and no capture when the relay is down');
    await mic.close(); await host.close();
  } finally {
    await browser?.close(); await new Promise(resolve => server.close(resolve));
    for (const subscriber of relayState.subscribers) subscriber.res.destroy();
    await new Promise(resolve => relayServer.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
