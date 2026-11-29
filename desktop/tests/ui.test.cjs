const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const i18n = require('../ui/i18n.js');
const html = fs.readFileSync(path.join(__dirname, '../ui/index.html'), 'utf8');

test('all five locales cover rendered labels and preserve interpolation parameters', () => {
  const english = i18n.messages.en;
  const placeholders = (value) => [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
  for (const [language, values] of Object.entries(i18n.messages)) {
    assert.deepEqual(Object.keys(values).sort(), Object.keys(english).sort(), language);
    for (const [key, value] of Object.entries(values)) {
      assert.ok(value.length, `${language}/${key}`);
      assert.deepEqual(placeholders(value), placeholders(english[key]), `${language}/${key}`);
    }
    for (const [, key] of html.matchAll(/data-i18n="([^"]+)"/g)) assert.ok(values[key], `${language}/${key}`);
  }
  assert.equal(i18n.resolveLanguage('system', 'vi-VN'), 'vi');
  assert.equal(i18n.resolveLanguage('system', 'zh-TW'), 'zh-CN');
  assert.equal(i18n.resolveLanguage('system', 'fr-FR'), 'en');
});

function boot(savedLanguage = 'th', savedOutput = '', initialRunning = true, startError = null) {
  const elements = new Map();
  const calls = [];
  const timers = [];
  const copied = [];
  const events = {};
  const saved = new Map([['karaokelink.language', savedLanguage], ['karaokelink.output', savedOutput]]);
  const element = () => ({ textContent: '', disabled: false, value: '', children: [], events: {}, dataset: {},
    classList: { toggle() {}, add() {} }, replaceChildren() { this.children = []; }, append(value) { this.children.push(value); },
    addEventListener(event, callback) { this.events[event] = callback; } });
  const node = (id) => { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); };
  const headline = element(); headline.dataset.i18n = 'headline';
  const state = { running: initialRunning, outputId: '', output: 'Default Speaker', addresses: ['192.168.1.20'], microphones: initialRunning ? ['192.168.1.21', '192.168.1.22'] : [], packets: 100, dropped: 0 };
  let rejectRoute = false;
  const context = { Intl, navigator: { language: 'en-US', clipboard: { writeText: async (text) => { copied.push(text); } } },
    localStorage: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) },
    document: { getElementById: node, createElement: element, querySelectorAll: () => [headline], documentElement: {}, title: '' },
    window: { addEventListener: (name, handler) => { events[name] = handler; }, __TAURI__: { core: { invoke: async (command, args) => {
      calls.push({ command, args });
      if (command === 'host_status') return { ...state };
      if (command === 'list_outputs') return [{ id: '0:USB', name: 'USB', supported: true }, { id: '0:HDMI', name: 'HDMI', supported: false }];
      if (command === 'select_output') {
        if (rejectRoute) throw 'OUTPUT_MISSING|USB';
        state.outputId = args.outputId; state.output = 'USB';
      }
      if (command === 'start_host') {
        if (startError) throw startError;
        state.running = true;
        state.outputId = args.outputId;
      }
      if (command === 'stop_host') { state.running = false; state.microphones = []; }
    } } } }, setTimeout(callback) { timers.push(callback); } };
  vm.createContext(context);
  // Classic scripts share one global lexical environment in WebView2. Loading only app.js
  // with an imported i18n object misses duplicate declarations between actual scripts.
  for (const [, source] of html.matchAll(/<script src="([^"]+)" defer><\/script>/g)) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../ui', source), 'utf8'), context, { filename: source });
  }
  return { node, calls, saved, state, headline, context, events, timers, copied,
    failRoute() { rejectRoute = true; }, clearStartError() { startError = null; } };

}
const tick = () => new Promise(setImmediate);

test('changing language while two microphones are connected does not restart the host', async () => {
  const app = boot(); await tick();
  assert.equal(app.node('count').textContent, '2 / 2');
  const before = app.calls.length;
  app.node('language').events.change({ target: { value: 'en' } });
  assert.equal(app.headline.textContent, i18n.messages.en.headline);
  assert.equal(app.context.document.documentElement.lang, 'en');
  assert.equal(app.saved.get('karaokelink.language'), 'en');
  assert.ok(!app.calls.slice(before).some((call) => ['start_host', 'stop_host', 'select_output'].includes(call.command)));
  assert.equal(app.node('count').textContent, '2 / 2');
});

test('changing speaker calls the live route command and retains microphone connections', async () => {
  const app = boot(); await tick();
  await app.node('output-device').events.change({ target: { value: '0:USB' } });
  assert.equal(app.calls.find((call) => call.command === 'select_output').args.outputId, '0:USB');
  assert.equal(app.saved.get('karaokelink.output'), '0:USB');
  assert.equal(app.node('count').textContent, '2 / 2');
  assert.ok(!app.calls.some((call) => ['start_host', 'stop_host'].includes(call.command)));
  assert.equal(app.node('output-device').children.find((option) => option.value === '0:HDMI').disabled, true);
});

test('a failed speaker change restores selection and shows a translated device error', async () => {
  const app = boot('vi'); await tick(); app.failRoute();
  await app.node('output-device').events.change({ target: { value: '0:USB' } });
  assert.equal(app.node('output-device').value, '');
  assert.equal(app.node('message').textContent, i18n.translateError('vi', 'OUTPUT_MISSING|USB'));
  assert.equal(app.node('count').textContent, '2 / 2');
});

test('an unavailable saved speaker falls back visibly to the default output at launch', async () => {
  const app = boot('en', '0:Unplugged', false); await tick();
  assert.equal(app.node('output-device').value, '');
  assert.equal(app.saved.get('karaokelink.output'), '');
  assert.equal(app.calls.filter((call) => call.command === 'start_host').length, 1);
  assert.equal(app.calls.find((call) => call.command === 'start_host').args.outputId, '');
  assert.equal(app.node('message').textContent, i18n.messages.en.outputFallback);
});

test('all scripts load in HTML order in a shared browser global and bind the controls', async () => {
  const app = boot(); await tick();
  assert.ok(app.context.KaraokeI18n);
  assert.equal(app.node('status').textContent, i18n.messages.th.statusLive);
  assert.ok(app.node('output-device').children.length > 1);
  assert.equal(typeof app.node('start').events.click, 'function');
  assert.equal(typeof app.node('language').events.change, 'function');
  assert.ok(!app.calls.some((call) => call.command === 'start_host'));
});

test('a stopped host starts automatically once using its remembered supported speaker', async () => {
  const app = boot('th', '0:USB', false); await tick();
  const starts = app.calls.filter((call) => call.command === 'start_host');
  assert.equal(starts.length, 1);
  assert.equal(starts[0].args.outputId, '0:USB');
  assert.equal(app.node('status').textContent, i18n.messages.th.statusLive);
  await app.node('stop').events.click();
  await app.timers.shift()();
  assert.equal(app.calls.filter((call) => call.command === 'start_host').length, 1);
  assert.equal(app.node('status').textContent, i18n.messages.th.statusOff);
  assert.equal(app.node('start').disabled, false);
});

test('automatic startup errors stay visible without retry loops and manual Start can recover', async () => {
  const app = boot('th', '', false, 'AUDIO_ERROR|device busy'); await tick();
  assert.equal(app.node('message').textContent, i18n.translateError('th', 'AUDIO_ERROR|device busy'));
  assert.equal(app.node('start').disabled, false);
  await app.timers.shift()();
  assert.equal(app.calls.filter((call) => call.command === 'start_host').length, 1);
  app.clearStartError();
  await app.node('start').events.click();
  assert.equal(app.node('status').textContent, i18n.messages.th.statusLive);
  assert.equal(app.calls.filter((call) => call.command === 'start_host').length, 2);
});

test('unexpected script errors are displayed instead of leaving an empty dashboard', async () => {
  const app = boot('en'); await tick();
  app.events.error({ message: 'test script failed' });
  assert.equal(app.node('message').textContent, i18n.translate('en', 'errorStartup', { detail: 'test script failed' }));
  assert.equal(app.node('status').textContent, i18n.messages.en.statusError);
});

test('tray settings and minimize controls preserve the running host', async () => {
  const app = boot(); await tick();
  const before = app.calls.length;
  await app.node('minimize-tray').events.change({ target: { checked: true } });
  await app.node('tray-now').events.click();
  assert.equal(app.saved.get('karaokelink.tray'), '1');
  assert.ok(app.calls.slice(before).some((call) => call.command === 'configure_tray' && call.args.enabled));
  assert.ok(app.calls.slice(before).some((call) => call.command === 'minimize_to_tray'));
  assert.ok(!app.calls.slice(before).some((call) => call.command === 'stop_host'));
});

test('QR invite, web microphone type, meters and uptime render without hiding the Android mic', async () => {
  const app = boot();
  app.state.webState = 'ready'; app.state.webUrl = 'https://mic.test/#room=invite';
  app.state.webQrSvg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
  app.state.uptimeMs = 65000;
  app.state.peers = [{ slot: 1, kind: 'browser', address: '', level: 0.7 }, { slot: 2, kind: 'android', address: '192.168.1.22', level: 0.3 }];
  await tick();
  assert.equal(app.node('web-status').textContent, i18n.messages.th.webReady);
  assert.equal(app.node('web-qr').hidden, false);
  assert.ok(app.node('web-qr').src.startsWith('data:image/svg+xml'));
  assert.equal(app.node('uptime').textContent, '00:01:05');
  assert.equal(app.node('microphones').children.length, 2);
  assert.equal(app.node('microphones').children[0].children[2].value, 0.7);
  await app.node('copy-web').events.click();
  assert.deepEqual(app.copied, ['https://mic.test/#room=invite']);
});
