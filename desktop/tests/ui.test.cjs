const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const i18n = require('../ui/i18n.js');
const changelog = require('../ui/changelog.js');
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

function boot(savedLanguage = 'th', savedOutput = '', initialRunning = true, startError = null, extraSaved = {}) {
  const elements = new Map();
  const calls = [];
  const timers = [];
  const copied = [];
  const events = {};
  const saved = new Map([['karaokelink.language', savedLanguage], ['karaokelink.output', savedOutput], ...Object.entries(extraSaved)]);
  const element = () => ({ textContent: '', disabled: false, value: '', children: [], events: {}, dataset: {}, attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; }, classList: { toggle() {}, add() {} }, replaceChildren() { this.children = []; }, append(value) { this.children.push(value); },
    addEventListener(event, callback) { this.events[event] = callback; } });
  const node = (id) => { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); };
  const headline = element(); headline.dataset.i18n = 'headline';
  const state = { running: initialRunning, outputId: '', output: 'Default Speaker', addresses: ['192.168.1.20'], microphones: initialRunning ? ['192.168.1.21', '192.168.1.22'] : [], packets: 100, dropped: 0 };
  let rejectRoute = false;
  let rejectMute = false;
  const changelogSource = ['# Changelog', '', '## [Unreleased]', '', '### [en] English', '', '- New <b>thing</b> [docs](https://x.test) `code`', '',
    '### [th] ไทย', '', '- ของใหม่', '', '## [0.3.1]', '', '### หัวข้อ', '', '- เก่า', ''].join('\n');
  const context = { Intl, navigator: { language: 'en-US', clipboard: { writeText: async (text) => { copied.push(text); } } },
    localStorage: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) },
    document: { getElementById: node, createElement: element, querySelectorAll: () => [headline], documentElement: {}, title: '' },
    window: { addEventListener: (name, handler) => { events[name] = handler; }, __TAURI__: { core: { invoke: async (command, args) => {
      calls.push({ command, args });
      if (command === 'host_status') return { ...state };
      if (command === 'desktop_info') return { version: '1.2.3', maxMicrophones: 8, micMuted: extraSaved.micMutedOnPc === true };
      if (command === 'set_mic_muted' && rejectMute) throw 'mixer unavailable';
      if (command === 'changelog') return changelogSource;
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
    failRoute() { rejectRoute = true; }, failMute() { rejectMute = true; }, clearStartError() { startError = null; } };

}
const tick = () => new Promise(setImmediate);

test('changing language while two microphones are connected does not restart the host', async () => {
  const app = boot(); await tick();
  assert.equal(app.node('count').textContent, '2 / 8');
  const before = app.calls.length;
  app.node('language').events.change({ target: { value: 'en' } });
  assert.equal(app.headline.textContent, i18n.messages.en.headline);
  assert.equal(app.context.document.documentElement.lang, 'en');
  assert.equal(app.saved.get('karaokelink.language'), 'en');
  assert.ok(!app.calls.slice(before).some((call) => ['start_host', 'stop_host', 'select_output'].includes(call.command)));
  assert.equal(app.node('count').textContent, '2 / 8');
});

test('changing speaker calls the live route command and retains microphone connections', async () => {
  const app = boot(); await tick();
  await app.node('output-device').events.change({ target: { value: '0:USB' } });
  assert.equal(app.calls.find((call) => call.command === 'select_output').args.outputId, '0:USB');
  assert.equal(app.saved.get('karaokelink.output'), '0:USB');
  assert.equal(app.node('count').textContent, '2 / 8');
  assert.ok(!app.calls.some((call) => ['start_host', 'stop_host'].includes(call.command)));
  assert.equal(app.node('output-device').children.find((option) => option.value === '0:HDMI').disabled, true);
});

test('a failed speaker change restores selection and shows a translated device error', async () => {
  const app = boot('vi'); await tick(); app.failRoute();
  await app.node('output-device').events.change({ target: { value: '0:USB' } });
  assert.equal(app.node('output-device').value, '');
  assert.equal(app.node('message').textContent, i18n.translateError('vi', 'OUTPUT_MISSING|USB'));
  assert.equal(app.node('count').textContent, '2 / 8');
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
  assert.equal(typeof app.node('host-switch').events.click, 'function');
  assert.equal(typeof app.node('mic-sound').events.click, 'function');
  assert.equal(typeof app.node('language').events.change, 'function');
  assert.ok(!app.calls.some((call) => call.command === 'start_host'));
});

test('a stopped host starts automatically once using its remembered supported speaker', async () => {
  const app = boot('th', '0:USB', false); await tick();
  const starts = app.calls.filter((call) => call.command === 'start_host');
  assert.equal(starts.length, 1);
  assert.equal(starts[0].args.outputId, '0:USB');
  assert.equal(app.node('status').textContent, i18n.messages.th.statusLive);
  assert.equal(app.node('host-switch').attributes['aria-checked'], 'true');
  assert.equal(app.node('host-switch-state').textContent, i18n.messages.th.switchOn);
  await app.node('host-switch').events.click();
  assert.equal(app.calls.at(-2).command, 'stop_host');
  await app.timers.shift()();
  assert.equal(app.calls.filter((call) => call.command === 'start_host').length, 1);
  assert.equal(app.node('status').textContent, i18n.messages.th.statusOff);
  assert.equal(app.node('host-switch').attributes['aria-checked'], 'false');
  assert.equal(app.node('host-switch-state').textContent, i18n.messages.th.switchOff);
  assert.equal(app.node('host-switch').disabled, false);
});

test('automatic startup errors stay visible without retry loops and manual Start can recover', async () => {
  const app = boot('th', '', false, 'AUDIO_ERROR|device busy'); await tick();
  assert.equal(app.node('message').textContent, i18n.translateError('th', 'AUDIO_ERROR|device busy'));
  assert.equal(app.node('host-switch').disabled, false);
  assert.equal(app.node('host-switch').attributes['aria-checked'], 'false');
  await app.timers.shift()();
  assert.equal(app.calls.filter((call) => call.command === 'start_host').length, 1);
  app.clearStartError();
  await app.node('host-switch').events.click();
  assert.equal(app.node('status').textContent, i18n.messages.th.statusLive);
  assert.equal(app.calls.filter((call) => call.command === 'start_host').length, 2);
});

test('unexpected script errors are displayed instead of leaving an empty dashboard', async () => {
  const app = boot('en'); await tick();
  app.events.error({ message: 'test script failed' });
  assert.equal(app.node('message').textContent, i18n.translate('en', 'errorStartup', { detail: 'test script failed' }));
  assert.equal(app.node('status').textContent, i18n.messages.en.statusError);
});

test('tray setting preserves the running host and there is no separate minimize button', async () => {
  const app = boot(); await tick();
  const before = app.calls.length;
  await app.node('minimize-tray').events.change({ target: { checked: true } });
  assert.equal(app.saved.get('karaokelink.tray'), '1');
  assert.ok(app.calls.slice(before).some((call) => call.command === 'configure_tray' && call.args.enabled));
  assert.ok(!html.includes('tray-now'));
  assert.ok(Object.values(i18n.messages).every((values) => !('minimizeNow' in values)));
  assert.ok(!app.calls.slice(before).some((call) => call.command === 'stop_host'));
});

test('low-latency setting defaults on, applies live without restarting Host and is remembered', async () => {
  const app = boot(); await tick();
  assert.deepEqual(app.calls.filter((call) => call.command === 'set_low_latency').map((call) => call.args.enabled), [true]);
  assert.equal(app.node('low-latency').checked, true);
  const before = app.calls.length;
  await app.node('low-latency').events.change({ target: { checked: false } });
  assert.equal(app.saved.get('karaokelink.lowLatency'), '0');
  assert.deepEqual(app.calls.slice(before).map((call) => call.command), ['set_low_latency']);
  assert.equal(app.calls.at(-1).args.enabled, false);
  const again = boot('th', '', false, null, { 'karaokelink.lowLatency': '0' }); await tick();
  const order = again.calls.map((call) => call.command);
  assert.ok(order.indexOf('set_low_latency') < order.indexOf('start_host'));
  assert.equal(again.calls.find((call) => call.command === 'set_low_latency').args.enabled, false);
  assert.equal(again.node('low-latency').checked, false);
});

test('each microphone shows its PC buffer and the footer shows the speaker buffer', async () => {
  const app = boot('en');
  app.state.outputBufferMs = 10;
  app.state.peers = [{ slot: 1, kind: 'browser', address: '', level: 0.2, bufferMs: 45 }, { slot: 2, kind: 'android', address: '192.168.1.22', level: 0.3, bufferMs: 0 }];
  await tick();
  const [first, second] = app.node('microphones').children;
  assert.equal(first.children[1].children[1].textContent, '≈45 ms');
  assert.equal(first.children[1].title, `${i18n.messages.en.connected} · PC buffer ≈45 ms`);
  assert.equal(second.children[1].children.length, 1);
  assert.equal(app.node('output-buffer').textContent, 'Speaker buffer ≈10 ms');
  for (const values of Object.values(i18n.messages)) assert.ok(values.lowLatency && values.lowLatencyHelp && values.micBuffer.includes('{ms}'));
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
  assert.equal(app.node('microphones').children.length, 8);
  assert.equal(app.node('microphones').children[0].children[2].value, 0.7);
  await app.node('copy-web').events.click();
  assert.deepEqual(app.copied, ['https://mic.test/#room=invite']);
});

test('an unreachable iPhone relay is only a soft note and never hides the ready QR', async () => {
  const app = boot();
  app.state.webState = 'ready'; app.state.webUrl = 'https://mic.test/#room=invite';
  app.state.webQrSvg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>'; app.state.webRelay = 'offline';
  await tick();
  assert.equal(app.node('web-status').textContent, i18n.messages.th.webReady);
  assert.equal(app.node('web-qr').hidden, false);
  assert.equal(app.node('web-error').textContent, i18n.messages.th.webRelayOffline);
  app.state.webRelay = 'ready'; await app.timers.shift()(); await tick();
  assert.equal(app.node('web-error').textContent, '');
  for (const values of Object.values(i18n.messages)) assert.ok(values.webRelayOffline?.trim() && !/iPhone.*(not supported|ไม่รองรับ)/.test(values.manualStep4));
});

test('about, manual and changelog keys exist in every language', () => {
  const keys = ['helpButton', 'tabAbout', 'tabManual', 'tabChangelog', 'close', 'aboutVersion', 'aboutDescription', 'aboutPrivacy',
    'linkProject', 'linkReleases', 'linkWebMic', 'manualStep1', 'manualStep2', 'manualStep3', 'manualStep4', 'manualStep5',
    'manualStep6', 'manualTip', 'changelogLatest', 'changelogEmpty', 'errorLink'];
  for (const [language, values] of Object.entries(i18n.messages)) {
    for (const key of keys) assert.ok(values[key]?.trim(), `${language}/${key}`);
    assert.match(values.manualStep6, /8/, language);
    assert.match(values.manualStep5, /40100/, language);
    assert.match(values.manualStep5, /40103/, language);
    assert.equal(i18n.translate(language, 'changelogLatest', { version: '9.9.9' }).includes('v9.9.9'), true, language);
  }
  assert.equal(i18n.translateError('en', 'LINK_FAILED|denied'), i18n.translate('en', 'errorLink', { detail: 'denied' }));
});

test('changelog parser picks the UI language for unreleased notes and keeps older sections', () => {
  const source = fs.readFileSync(path.join(__dirname, '../../CHANGELOG.md'), 'utf8').replace(/\r?\n/g, '\r\n');
  for (const language of ['th', 'en', 'zh-CN', 'vi', 'id']) {
    const entries = changelog.entries(source, language);
    assert.equal(entries[0].latest, true, language);
    const localized = changelog.parse(source)[0].groups.find((group) => group.language === language);
    assert.deepEqual(entries[0].groups[0].items, localized.items, language);
    assert.ok(entries[0].groups[0].items.length > 0, language);
    const older = entries.find((entry) => entry.version === '0.3.1');
    assert.ok(older && older.groups[0].heading && older.groups[0].items.length, language);
    assert.ok(entries.every((entry) => entry.groups.every((group) => group.items.every((item) => !/[`\r]|\]\(/.test(item)))), language);
  }
  const sample = ['## [Unreleased]', '### [en] English', '- See [the docs](https://example.test) and `npm test`', '  continued line',
    '### [th] ไทย', '- ไทย', '', '## [0.1.0] — Preview', '- First', ''].join('\n');
  assert.deepEqual(changelog.entries(sample, 'fr'), [
    { latest: true, version: '', suffix: '', groups: [{ heading: '', items: ['See the docs and npm test continued line'] }] },
    { latest: false, version: '0.1.0', suffix: '— Preview', groups: [{ heading: '', items: ['First'] }] },
  ]);
  assert.equal(changelog.entries(sample, 'th')[0].groups[0].items[0], 'ไทย');
  assert.deepEqual(changelog.entries('', 'en'), []);
});

test('help dialog renders version, opens allowlisted links by key and shows changelog as text', async () => {
  const app = boot('en'); await tick();
  assert.equal(app.node('help').hidden, undefined);
  await app.node('help-open').events.click(); await tick();
  assert.equal(app.node('help').hidden, false);
  assert.equal(app.node('about-version').textContent, i18n.translate('en', 'aboutVersion', { version: '1.2.3' }));
  assert.equal(app.node('pane-about').hidden, false);
  await app.node('link-releases').events.click();
  assert.deepEqual(app.calls.filter((call) => call.command === 'open_link').map((call) => call.args.key), ['releases']);
  await app.node('tab-changelog').events.click(); await tick();
  assert.equal(app.node('pane-changelog').hidden, false);
  assert.equal(app.node('pane-about').hidden, true);
  const [latest, older] = app.node('changelog-list').children;
  assert.equal(latest.children[0].textContent, 'v1.2.3 (latest)');
  assert.equal(latest.children[1].children[0].textContent, 'New <b>thing</b> docs code');
  assert.equal(older.children[0].textContent, 'v0.3.1');
  assert.equal(older.children[1].textContent, 'หัวข้อ');
  app.node('language').events.change({ target: { value: 'th' } });
  assert.equal(app.node('changelog-list').children[0].children[0].textContent, 'v1.2.3 (ล่าสุด)');
  assert.equal(app.node('changelog-list').children[0].children[1].children[0].textContent, 'ของใหม่');
  assert.equal(app.calls.filter((call) => call.command === 'changelog').length, 1);
  app.events.keydown({ key: 'Escape' });
  assert.equal(app.node('help').hidden, true);
  assert.equal(app.node('microphones').children.length, 8);
});

test('microphone sound switch mutes every mic on the PC without disconnecting, is not saved and survives Host restarts', async () => {
  const app = boot('en'); await tick();
  assert.equal(app.node('mic-sound').attributes['aria-checked'], 'true');
  assert.equal(app.node('muted-badge').hidden, true);
  assert.ok(!app.calls.some((call) => call.command === 'set_mic_muted'));
  const before = app.calls.length;
  await app.node('mic-sound').events.click();
  assert.equal(JSON.stringify(app.calls.slice(before).map((call) => [call.command, call.args])), JSON.stringify([['set_mic_muted', { muted: true }]]));
  assert.equal(app.node('mic-sound').attributes['aria-checked'], 'false');
  assert.equal(app.node('mic-sound-state').textContent, i18n.messages.en.switchOff);
  assert.equal(app.node('muted-badge').hidden, false);
  assert.equal(app.node('message').textContent, i18n.messages.en.micMutedMessage);
  assert.equal(app.node('count').textContent, '2 / 8');
  assert.ok(![...app.saved.keys()].some((key) => /mute/i.test(key)));
  // Host off and on again: the PC keeps the mute, so the dashboard does not resend or reset it.
  await app.node('host-switch').events.click(); await app.node('host-switch').events.click();
  assert.deepEqual(app.calls.filter((call) => ['stop_host', 'start_host'].includes(call.command)).map((call) => call.command), ['stop_host', 'start_host']);
  assert.equal(app.node('mic-sound').attributes['aria-checked'], 'false');
  assert.equal(app.calls.filter((call) => call.command === 'set_mic_muted').length, 1);
  await app.node('mic-sound').events.click();
  assert.equal(app.calls.at(-1).args.muted, false);
  assert.equal(app.node('muted-badge').hidden, true);
  app.failMute();
  await app.node('mic-sound').events.click();
  assert.equal(app.node('mic-sound').attributes['aria-checked'], 'true');
  assert.equal(app.node('muted-badge').hidden, true);
  // A reloaded dashboard shows a mute still applied in this app session.
  const reloaded = boot('th', '', true, null, { micMutedOnPc: true }); await tick();
  assert.equal(reloaded.node('mic-sound').attributes['aria-checked'], 'false');
  assert.equal(reloaded.node('muted-badge').hidden, false);
});

test('the in-app music window is gone and every language says music plays from any app', () => {
  assert.ok(!/music-(panel|url|form)|openMusic|musicTitle/.test(html));
  const app = fs.readFileSync(path.join(__dirname, '../ui/app.js'), 'utf8');
  assert.ok(!app.includes('open_music'));
  for (const [language, values] of Object.entries(i18n.messages)) {
    for (const key of ['musicTitle', 'musicHint', 'musicUrl', 'openMusic', 'musicPolicy', 'musicWindow', 'start', 'stop']) assert.ok(!(key in values), `${language}/${key}`);
    for (const key of ['hostSwitch', 'micSound', 'switchOn', 'switchOff', 'mutedBadge', 'micMutedMessage', 'micUnmutedMessage', 'outputHint']) assert.ok(values[key]?.trim(), `${language}/${key}`);
    assert.match(values.outputHint, /YouTube|app|แอป|应用|ứng dụng|aplikasi/i, language);
  }
  const main = fs.readFileSync(path.join(__dirname, '../src-tauri/src/main.rs'), 'utf8');
  assert.ok(!/open_music|"music"|on_navigation/.test(main));
  assert.ok(main.includes('set_mic_muted'));
});
