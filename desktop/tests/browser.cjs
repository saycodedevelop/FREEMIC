// Renders the built dashboard (dist/) in installed Edge with a mocked Tauri bridge, under the
// same CSP Tauri applies, and checks layout in every language at both window sizes.
// The web microphone has its own browser test in web-mic/tests.
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '../..');
const dist = path.resolve(__dirname, '../dist');
const shots = path.join(root, '.desktop-tools');
const NONCE = 'browser-test-nonce';
const conf = require('../src-tauri/tauri.conf.json');
// Tauri stamps a nonce on <style> elements and adds it to style-src; emulate exactly that.
const csp = conf.app.security.csp.replace("style-src 'self'", `style-src 'self' 'nonce-${NONCE}'`);
const languages = ['th', 'en', 'zh-CN', 'vi', 'id'];

function mockTauri(changelogText) {
  const peers = [
    { slot: 1, kind: 'mic', transport: 'android', address: '192.168.1.21', level: 0.4, bufferMs: 15, gain: 1, muted: false },
    { slot: 2, kind: 'mic', transport: 'browser', address: '', level: 0.7, bufferMs: 45, gain: 1, muted: false },
    { slot: 3, kind: 'music', transport: 'android', address: '192.168.1.23', level: 0.6, bufferMs: 20, gain: 0.8, muted: false },
    { slot: 4, kind: 'mic', transport: 'android', address: '192.168.1.24', level: 0.2, bufferMs: 60, gain: 1.5, muted: true },
    { slot: 5, kind: 'mic', transport: 'browser', address: '', level: 0.5, bufferMs: 15, gain: 1, muted: false },
    { slot: 6, kind: 'music', transport: 'android', address: '192.168.100.226', level: 0.9, bufferMs: 125, gain: 2, muted: false },
    { slot: 7, kind: 'mic', transport: 'android', address: '192.168.1.27', level: 0.1, bufferMs: 30, gain: 0, muted: false },
    { slot: 8, kind: 'music', transport: 'android', address: '10.0.0.8', level: 0.3, bufferMs: 30, gain: 1, muted: false },
  ];
  window.qa = { links: [], host: [], mute: [], gain: [], channelGain: [], channelMuted: [], lowLatency: [], running: true, violations: [], updateChecks: 0, installs: 0 };
  const MB = 1048576;
  // Every case runs with a newer release announced, so layouts are checked with the update banner.
  const update = {
    available: true, currentVersion: '9.8.7', version: '9.9.0', date: '2026-12-01', portable: false,
    notes: Array.from({ length: 12 }, (_, index) => `- Release note line ${index + 1} with enough words to wrap inside the dialog`).join('\n'),
  };
  document.addEventListener('securitypolicyviolation', (event) => window.qa.violations.push(event.violatedDirective + ' ' + event.blockedURI));
  class Channel { constructor() { this.onmessage = () => {}; } }
  window.__TAURI__ = { core: { Channel, invoke: async (command, args) => {
    const qa = window.qa;
    switch (command) {
      case 'desktop_info': return { version: '9.8.7', maxMicrophones: 8, micMuted: false };
      case 'changelog': return changelogText;
      case 'open_link': qa.links.push(args.key); return null;
      case 'list_outputs': return [{ id: 'usb', name: 'USB Audio Device with a long name', supported: true }, { id: 'hdmi', name: 'HDMI', supported: false }];
      case 'start_host': case 'stop_host': qa.host.push(command); qa.running = command === 'start_host'; return null;
      case 'set_mic_muted': qa.mute.push(args.muted); return null;
      case 'set_gain': qa.gain.push(args.gain); return null;
      case 'set_low_latency': qa.lowLatency.push(args.enabled); return null;
      case 'set_channel_gain': qa.channelGain.push([args.slot, args.gain]); peers.find((p) => p.slot === args.slot).gain = args.gain; return null;
      case 'set_channel_muted': qa.channelMuted.push([args.slot, args.muted]); peers.find((p) => p.slot === args.slot).muted = args.muted; return null;
      case 'open_music': throw new Error('open_music was removed');
      case 'check_update': qa.updateChecks++; return update;
      case 'install_update':
        qa.installs++;
        args.onEvent.onmessage({ event: 'progress', downloaded: 4.5 * MB, total: 12 * MB });
        return new Promise(() => {});
      case 'host_status': return {
        running: qa.running, outputBufferMs: 10, addresses: ['192.168.1.20', '10.0.0.4'], output: 'USB Audio Device with a long name', outputId: '',
        peers: qa.running ? JSON.parse(JSON.stringify(peers)) : [], packets: 2400, dropped: 3, uptimeMs: 62000,
        webState: 'ready', webRelay: 'offline', webUrl: 'https://example.test/#room=1',
        webQrSvg: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="white"/><rect x="20" y="20" width="60" height="60"/><rect x="120" y="20" width="60" height="60"/><rect x="20" y="120" width="60" height="60"/></svg>',
      };
      default: return null;
    }
  } } };
}

// Elements that must not overflow (clip) and texts that must be shown in full.
function layoutFailures() {
  const failures = [];
  const label = (el) => (el.id || el.dataset.slot || el.className.toString().slice(0, 40)) + ':' + el.textContent.slice(0, 30);
  if (document.documentElement.scrollHeight > innerHeight || document.documentElement.scrollWidth > innerWidth) failures.push('page scroll');
  for (const el of document.querySelectorAll('[data-slot=card], [data-slot=app-header], [data-slot=app-footer], [data-slot=channel], [data-slot=section-heading], [data-slot=labeled-switch], [data-slot=master], [data-slot=badge], [data-slot=update-banner]')) {
    if (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2) failures.push('overflow ' + label(el) + ' ' + el.scrollWidth + '/' + el.clientWidth + ',' + el.scrollHeight + '/' + el.clientHeight);
    const r = el.getBoundingClientRect();
    if (r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) failures.push('outside ' + label(el));
  }
  // Texts that must never be cut off in any language.
  const full = [...document.querySelectorAll('h1, h2, [data-slot=labeled-switch] label, [data-slot=channel-kind], [data-slot=channel-transport] span, [data-slot=channel-buffer], [data-slot=channel-gain-value], #master-gain-label, [data-state=connected] [data-slot=channel-address], #count, #muted-badge, #status, #web-status, #help-open, #refresh-outputs, #copy-web, #update-now, #update-later, #update-details, label[for=minimize-tray], label[for=low-latency], label[for=output-device], #uptime')];
  for (const channel of document.querySelectorAll('[data-slot=channel]')) full.push(channel.querySelector('span.truncate'));
  for (const el of full) {
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 8) failures.push('hidden ' + label(el));
    else if (el.scrollWidth > el.clientWidth) failures.push('cut ' + label(el) + ' ' + el.scrollWidth + '/' + el.clientWidth);
  }
  for (const el of document.querySelectorAll('[data-slot=channel-address]')) if (el.getBoundingClientRect().height < 10) failures.push('hidden address');
  for (const id of ['host-switch', 'master-sound', 'output-device', 'refresh-outputs', 'master-gain', 'copy-web', 'web-qr', 'minimize-tray', 'low-latency', 'help-open', 'language']) {
    const el = document.getElementById(id);
    const r = el ? el.getBoundingClientRect() : null;
    if (!r || r.x < 0 || r.y < 0 || r.right > innerWidth || r.bottom > innerHeight || r.height < 1) failures.push(id + ':outside');
  }
  const qr = document.getElementById('web-qr').getBoundingClientRect();
  if (qr.width < 96 || Math.abs(qr.width - qr.height) > 1) failures.push('qr ' + qr.width + 'x' + qr.height);
  for (const el of document.querySelectorAll('[data-slot=channel][data-state=connected]')) {
    const slider = el.querySelector('[data-slot=channel-gain]').getBoundingClientRect();
    const mute = el.querySelector('[data-slot=channel-mute]').getBoundingClientRect();
    const card = el.getBoundingClientRect();
    if (slider.width < 30 || slider.bottom > card.bottom || mute.bottom > card.bottom || mute.right > card.right) failures.push('channel controls ' + el.id + ' ' + [slider.width, slider.bottom, mute.bottom, mute.right, card.bottom, card.right].map(Math.round).join(','));
  }
  if (document.querySelectorAll('[data-slot=channel-buffer]').length !== 8) failures.push('buffer count');
  const banner = document.getElementById('update-banner');
  if (!banner) failures.push('no update banner');
  else {
    const r = banner.getBoundingClientRect();
    const footer = document.querySelector('[data-slot=app-footer]').getBoundingClientRect();
    if (r.top < footer.top - 0.5 || r.bottom > footer.bottom + 0.5 || r.width < 200) failures.push('update banner ' + [r.top, r.bottom, r.width].map(Math.round).join(','));
    for (const button of banner.querySelectorAll('button')) {
      const b = button.getBoundingClientRect();
      if (b.right > r.right + 0.5 || b.width < 8) failures.push('update banner button ' + button.id);
    }
  }
  return failures;
}

(async () => {
  const changelogText = await fs.readFile(path.join(root, 'CHANGELOG.md'), 'utf8');
  const server = http.createServer(async (req, res) => {
    try {
      const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\/+/, '') || 'index.html';
      const file = path.resolve(dist, name);
      if (!file.startsWith(dist)) throw Error('path');
      let content = await fs.readFile(file);
      if (name === 'index.html') content = content.toString('utf8').replace(/<style>/g, `<style nonce="${NONCE}">`);
      res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' })[path.extname(file)] || 'application/octet-stream');
      res.setHeader('Content-Security-Policy', csp);
      res.end(content);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port + '/';
  const executablePath = process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
  await fs.mkdir(shots, { recursive: true });
  let browser;
  let cases = 0;
  try {
    browser = await chromium.launch({ executablePath, headless: true });
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.addInitScript(mockTauri, changelogText);
    for (const size of [{ width: 1100, height: 720 }, { width: 900, height: 600 }]) {
      await page.setViewportSize(size);
      await page.goto(origin);
      await page.waitForFunction(() => document.querySelectorAll('[data-slot=channel][data-state=connected]').length === 8);
      await page.waitForFunction(() => document.getElementById('host-switch').getAttribute('aria-checked') === 'true' && !document.getElementById('host-switch').disabled);
      // The first automatic update check runs a few seconds after launch.
      await page.waitForSelector('#update-banner', { timeout: 15000 });
      assert.equal(await page.textContent('#count'), '8 / 8');
      assert.deepEqual(await page.evaluate(() => window.qa.lowLatency), [true]);
      assert.equal(await page.getAttribute('#master-sound', 'aria-checked'), 'true');
      assert.equal(await page.$('#muted-badge'), null);
      for (const language of languages) {
        await page.selectOption('#language', language);
        await page.waitForFunction((language) => document.documentElement.lang === language, language);
        for (const muted of [false, true]) {
          if (muted) {
            await page.click('#master-sound');
            await page.waitForSelector('#muted-badge');
          }
          const failures = await page.evaluate(layoutFailures);
          const name = `${size.width}x${size.height}/${language}${muted ? '/muted' : ''}`;
          if (failures.length) await page.screenshot({ path: path.join(shots, 'desktop-fail.png') });
          assert.deepEqual(failures, [], name);
          cases++;
          if (muted) {
            assert.equal(await page.getAttribute('#master-sound', 'aria-checked'), 'false');
            // Keyboard operable: Space on the focused switch turns the sound back on.
            await page.focus('#master-sound'); await page.keyboard.press('Space');
            await page.waitForFunction(() => document.getElementById('master-sound').getAttribute('aria-checked') === 'true');
            assert.equal(await page.$('#muted-badge'), null);
          }
        }
        await page.click('#help-open');
        await page.waitForSelector('[role=dialog]');
        for (const tab of ['about', 'manual', 'changelog']) {
          await page.click(`[data-tab=${tab}]`);
          if (tab === 'changelog') await page.waitForSelector('#changelog-list section');
          const failures = await page.evaluate((tab) => {
            const result = [];
            const box = document.querySelector('[role=dialog]').getBoundingClientRect();
            if (box.x < 0 || box.y < 0 || box.right > innerWidth || box.bottom > innerHeight) result.push('dialog outside');
            for (const el of document.querySelectorAll('[role=dialog] [data-slot=dialog-header], [role=tablist], [role=tab], [data-pane=about] [data-slot=links] button')) {
              if (el.scrollWidth > el.clientWidth + 2) result.push('overflow ' + el.textContent.slice(0, 30));
            }
            for (const el of [...document.querySelectorAll('[role=tab]'), document.getElementById('help-close')]) {
              const r = el.getBoundingClientRect();
              if (r.x < box.x || r.right > box.right + 1 || r.height < 1) result.push('outside ' + el.textContent);
            }
            if (document.querySelector(`[data-pane=${tab}]`).hidden) result.push(tab + ' hidden');
            return result;
          }, tab);
          assert.deepEqual(failures, [], `${size.width}x${size.height}/${language}/${tab}`);
        }
        const latest = await page.textContent('#changelog-list section h3');
        assert.ok(latest.startsWith('v9.8.7'), latest);
        assert.ok(await page.evaluate(() => !document.querySelector('#changelog-list a, #changelog-list b, #changelog-list code')));
        if (language === 'th' && size.width === 1100) {
          await page.click('[data-tab=manual]'); await page.waitForTimeout(200);
          await page.screenshot({ path: path.join(shots, 'desktop-manual.png') });
        }
        await page.keyboard.press('Escape');
        await page.waitForSelector('[role=dialog]', { state: 'detached' });
        // Update dialog: notes scroll inside it, the warning and both buttons stay in the window.
        await page.click('#update-now');
        await page.waitForSelector('#update-warning');
        const updateFailures = await page.evaluate(() => {
          const result = [];
          const box = document.querySelector('[role=dialog]').getBoundingClientRect();
          if (box.x < 0 || box.y < 0 || box.right > innerWidth || box.bottom > innerHeight) result.push('dialog outside');
          for (const id of ['update-versions', 'update-notes', 'update-warning', 'update-close', 'update-install']) {
            const r = document.getElementById(id).getBoundingClientRect();
            if (r.x < box.x || r.right > box.right + 1 || r.bottom > box.bottom + 1 || r.height < 8) result.push('outside ' + id);
          }
          for (const id of ['update-close', 'update-install']) {
            const el = document.getElementById(id);
            if (el.scrollWidth > el.clientWidth + 1) result.push('cut ' + id);
          }
          return result;
        });
        assert.deepEqual(updateFailures, [], `${size.width}x${size.height}/${language}/update`);
        await page.keyboard.press('Escape');
        await page.waitForSelector('[role=dialog]', { state: 'detached' });
      }
      await page.selectOption('#language', 'th');
      await page.mouse.move(0, 0); await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(shots, `desktop-dashboard-${size.width}.png`) });
      await page.selectOption('#language', 'en');
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(shots, `desktop-dashboard-${size.width}-en.png`) });
    }
    assert.deepEqual(await page.evaluate(() => window.qa.mute), Array.from({ length: 10 }, (_, index) => index % 2 === 0));
    // Channel strip controls: mute button and keyboard on the gain slider.
    await page.click('#channel-1 [data-slot=channel-mute]');
    await page.waitForSelector('#channel-1[data-muted=true]');
    await page.focus('#channel-3 [role=slider]'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.querySelector('#channel-3 [data-slot=channel-gain-value]').textContent === '82%');
    await page.focus('#master-gain'); await page.keyboard.press('ArrowLeft');
    assert.deepEqual(await page.evaluate(() => window.qa.channelMuted), [[1, true]]);
    assert.deepEqual(await page.evaluate(() => window.qa.channelGain), [[3, 0.81], [3, 0.82]]);
    await page.waitForFunction(() => window.qa.gain.length === 1);
    assert.deepEqual(await page.evaluate(() => window.qa.gain), [0.99]);
    await page.mouse.move(0, 0); await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shots, 'desktop-dashboard.png') });
    await page.click('#master-sound'); await page.waitForSelector('#muted-badge'); await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shots, 'desktop-dashboard-muted.png') });
    // Host switch: On -> stop (stays stopped across polls), Enter -> start; mute is untouched.
    await page.click('#host-switch');
    await page.waitForFunction(() => document.getElementById('host-switch').getAttribute('aria-checked') === 'false');
    await page.waitForTimeout(1600);
    assert.equal(await page.getAttribute('#host-switch', 'aria-checked'), 'false');
    assert.equal(await page.$$eval('[data-slot=channel][data-state=empty]', (list) => list.length), 8);
    await page.screenshot({ path: path.join(shots, 'desktop-dashboard-stopped.png') });
    await page.focus('#host-switch'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('host-switch').getAttribute('aria-checked') === 'true');
    assert.deepEqual(await page.evaluate(() => window.qa.host), ['stop_host', 'start_host']);
    assert.equal(await page.getAttribute('#master-sound', 'aria-checked'), 'false');
    await page.click('#master-sound'); await page.waitForSelector('#muted-badge', { state: 'detached' });
    await page.click('#help-open'); await page.click('[data-tab=about]'); await page.click('#link-releases');
    assert.deepEqual(await page.evaluate(() => window.qa.links), ['releases']);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shots, 'desktop-about.png') });
    await page.click('[data-tab=changelog]'); await page.waitForSelector('#changelog-list section');
    await page.screenshot({ path: path.join(shots, 'desktop-changelog.png') });
    await page.click('#help-close');
    // Update: warning dialog, then download progress in the dialog and the banner.
    await page.click('#update-now');
    await page.waitForSelector('#update-warning');
    assert.equal(await page.evaluate(() => window.qa.installs), 0);
    await page.click('#update-install');
    await page.waitForSelector('#update-progress-text');
    assert.match(await page.textContent('#update-progress-text'), /37%/);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shots, 'desktop-update.png') });
    await page.keyboard.press('Escape');
    await page.waitForSelector('[role=dialog]', { state: 'detached' });
    assert.match(await page.textContent('#update-banner-progress'), /37%/);
    assert.deepEqual(await page.evaluate(layoutFailures), [], 'layout while downloading an update');
    assert.equal(await page.evaluate(() => window.qa.installs), 1);
    assert.equal(await page.evaluate(() => window.qa.updateChecks), 1, "one automatic check per launch");
    assert.deepEqual(await page.evaluate(() => window.qa.violations), [], 'no CSP violations');
    assert.deepEqual(errors, []);
    await page.close();

    // Startup failure before the app mounts: the static fallback must appear (no blank window).
    const broken = await browser.newPage();
    await broken.route('**/assets/*.js', (route) => route.fulfill({ status: 404, body: '' }));
    await broken.goto(origin);
    await broken.waitForSelector('#boot-error:not([hidden])');
    assert.match(await broken.textContent('#boot-error'), /Startup error/);
    await broken.close();
    console.log(`PASS: ${cases} desktop language/layout cases (5 languages x 1100x720 and 900x600, normal and muted) with 8 mixer channels and the update banner under the Tauri CSP, About/manual/history and update dialogs, update download progress, Host/master/channel controls (mouse and keyboard) and the startup-error fallback`);
  } finally {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
