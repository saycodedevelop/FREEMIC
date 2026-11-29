const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright-core');
(async () => {
  const root = path.resolve(__dirname, '../..');
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const base = url.pathname.startsWith('/desktop/') ? 'desktop/ui' : 'web-mic/public';
      const name = url.pathname.replace(/^\/(desktop|mic)\//, '') || 'index.html';
      if (name.includes('..')) throw Error('path');
      const file = path.join(root, base, name);
      res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' })[path.extname(file)] || 'text/plain');
      res.end(await fs.readFile(file));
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
      window.openedLinks = [];
      window.__TAURI__ = { core: { invoke: async (command, args) => {
        if (command === 'desktop_info') return { version: '9.8.7', maxMicrophones: 8 };
        if (command === 'changelog') return changelogText;
        if (command === 'open_link') { window.openedLinks.push(args.key); return null; }
        if (command === 'list_outputs') return [{ id: 'usb', name: 'USB Audio Device with a long name', supported: true }];
        if (command === 'host_status') return { running: true, addresses: ['192.168.1.20', '10.0.0.4'], output: 'USB Audio Device', outputId: '', microphones: ['192.168.1.21', 'Browser', '192.168.1.23', '192.168.1.24', 'Browser', '192.168.1.26', '192.168.1.27'], peers: [{ slot: 1, kind: 'android', address: '192.168.1.21', level: 0.4 }, { slot: 2, kind: 'browser', address: 'Web microphone', level: 0.7 }, ...[3, 4, 6, 7].map(slot => ({ slot, kind: 'android', address: '192.168.1.2' + slot, level: 0.2 })), { slot: 5, kind: 'browser', address: '', level: 0.5 }], packets: 2400, dropped: 0, uptimeMs: 62000, webState: 'ready', webUrl: 'https://example.test/#room=1', webQrSvg: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="white"/></svg>' };
      } } };
    }, changelogText);
    for (const size of [{ width: 1100, height: 720 }, { width: 900, height: 600 }]) {
      await page.setViewportSize(size); await page.goto(origin + '/desktop/');
      await page.waitForFunction(() => document.querySelectorAll('.mic-card').length === 8);
      assert.equal(await page.textContent('#count'), '7 / 8');
      for (const language of ['th', 'en', 'zh-CN', 'vi', 'id']) {
        await page.selectOption('#language', language);
        const overflow = await page.evaluate(() => {
          const failures = [];
          for (const element of document.querySelectorAll('.panel, .app-header, .mic-card')) {
            if (element.scrollHeight > element.clientHeight + 2 || element.scrollWidth > element.clientWidth + 2) failures.push(element.className + ':' + element.scrollWidth + '/' + element.clientWidth + ',' + element.scrollHeight + '/' + element.clientHeight);
          }
          for (const id of ['start', 'stop', 'output-device', 'refresh-outputs', 'gain', 'music-url', 'copy-web', 'web-qr', 'minimize-tray', 'help-open']) {
            const r = document.getElementById(id).getBoundingClientRect();
            if (r.x < 0 || r.y < 0 || r.right > innerWidth || r.bottom > innerHeight || r.height < 1) failures.push(id + ':outside');
          }
          for (const element of document.querySelectorAll('.mic-meta')) { if (element.getBoundingClientRect().height < 10) failures.push('hidden microphone address'); } return failures;
        });
        if (overflow.length) await page.screenshot({ path: path.join(root, '.desktop-tools/fail.png') });
        assert.deepEqual(overflow, [], size.width + 'x' + size.height + '/' + language);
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
    }
    await page.screenshot({ path: path.join(root, '.desktop-tools/desktop-dashboard.png') });
    await page.click('#help-open'); await page.click('#tab-about'); await page.click('#link-releases');
    assert.deepEqual(await page.evaluate(() => window.openedLinks), ['releases']);
    await page.screenshot({ path: path.join(root, '.desktop-tools/desktop-about.png') });
    await page.click('#tab-changelog'); await page.waitForSelector('#changelog-list .release');
    await page.screenshot({ path: path.join(root, '.desktop-tools/desktop-changelog.png') });
    await page.click('#help-close');
    assert.deepEqual(errors, []);
    await page.close();
    const mic = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const mobileErrors = []; mic.on('pageerror', e => mobileErrors.push(e.message));
    await mic.addInitScript(() => {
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
              if (typeof event.data === 'string') return;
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
    });
    await mic.goto(origin + '/mic/#hosts=127.0.0.1&port=40103&key=' + 'b'.repeat(64));
    assert.equal(await mic.evaluate(() => qa.tracks.length), 0, 'no capture before Start');
    await mic.click('#start');
    await mic.waitForFunction(() => qa.audible > 10, null, { timeout: 30000 });
    assert.equal(await mic.evaluate(() => qa.invalid), undefined);
    await mic.click('#mute'); const before = await mic.evaluate(() => qa.silent);
    await mic.waitForFunction(before => qa.silent > before + 10, before);
    await mic.click('#mute'); const audible = await mic.evaluate(() => qa.audible);
    await mic.waitForFunction(before => qa.audible > before + 10, audible);
    await mic.click('#stop');
    await mic.waitForFunction(() => qa.tracks.every(track => track.readyState === 'ended'));
    for (const language of ['th', 'en', 'zh-CN', 'vi', 'id']) {
      await mic.selectOption('#language', language);
      assert.ok(await mic.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    const trackCount = await mic.evaluate(() => qa.tracks.length);
    await mic.evaluate(() => { qa.deny = true; }); await mic.click('#start');
    await mic.waitForFunction(() => document.getElementById('message').textContent === WebMicMessages[document.documentElement.lang].localNetwork);
    assert.equal(await mic.evaluate(() => qa.tracks.length), trackCount, 'denied LAN must not start capture');
    assert.deepEqual(mobileErrors, []);
    console.log('PASS: 10 desktop language/layout cases with 8 microphones and About/manual/changelog dialogs; real microphone capture, AudioWorklet, WebRTC PCM, mute/unmute and stop');
    await mic.close();
  } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
