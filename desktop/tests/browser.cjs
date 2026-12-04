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
const languages = ['en', 'th', 'zh-CN', 'vi', 'id', 'ru', 'ja', 'ko', 'es', 'pt-BR', 'fr', 'de', 'hi', 'ar'];
// Arabic (0.9) is right to left; its dates and numbers use Western digits (src/i18n.ts intlLocale).
const intlLocale = (language) => (language === 'ar' ? 'ar-u-nu-latn' : language);
// Bidi isolates (LRI, RLI, FSI, PDI) that Arabic messages put around numbers and names.
const BIDI_ISOLATES = new RegExp(`[${String.fromCodePoint(0x2066)}-${String.fromCodePoint(0x2069)}]`, 'g');

function mockTauri(changelogText) {
  const peers = [
    // 0.6 fields: named and unnamed (0.5 senders send no HELLO), custom names, stereo and mono, DSP values.
    { slot: 1, kind: 'mic', transport: 'android', address: '192.168.1.21', level: 0.4, bufferMs: 15, gain: 1, muted: false, synced: true, name: 'Galaxy A54', customName: false, deviceId: 'a1b2c3d4e5f6', bass: 0, treble: 0, reverb: 0, vocalRemoval: false, popFilter: true, feedback: true, feedbackActive: 2, autoLevel: 'light' },
    { slot: 2, kind: 'mic', transport: 'browser', address: '', level: 0.7, bufferMs: 45, gain: 1, muted: false, name: 'Web mic 7F3A', customName: false, deviceId: 'b2c3d4e5f6a1', bass: 2, treble: 3, reverb: 0.3, vocalRemoval: false, feedback: false, autoLevel: 'medium' },
    { slot: 3, kind: 'music', transport: 'android', address: '192.168.1.23', level: 0.6, bufferMs: 80, gain: 0.8, muted: false, stereo: true, name: 'Karaoke tablet in the living rm', customName: true, deviceId: 'c3d4e5f6a1b2', bass: 4, treble: -2, reverb: 0.25, vocalRemoval: true, pitch: 2, bufferMode: 'auto' },
    { slot: 4, kind: 'mic', transport: 'android', address: '192.168.1.24', level: 0.2, bufferMs: 60, gain: 1.5, muted: true, name: '', customName: false, deviceId: '', codec: 'pcm', encrypted: false },
    { slot: 5, kind: 'mic', transport: 'browser', address: '', level: 0.5, bufferMs: 15, gain: 1, muted: false, name: 'นักร้องนำ', customName: true, deviceId: 'd4e5f6a1b2c3', bass: -12, treble: 12, reverb: 1, feedbackActive: 1 },
    // Slot 6: a banned device (connected, never played: "Banned" on the card).
    { slot: 6, kind: 'music', transport: 'android', address: '192.168.100.226', level: 0, bufferMs: 125, gain: 2, muted: false, name: 'Pixel 8 Pro', deviceId: 'e5f6a1b2c3d4', pitch: -6, bufferMode: 'stable', banned: true },
    // Feedback: slots 1 and 5 have notches in use (the card shows "Stopping feedback"); slot 2 has it off.
    // Shared mute: slot 7 muted itself on the phone ("Mic off"); slot 4 is an older phone muted on this PC only.
    { slot: 7, kind: 'mic', transport: 'android', address: '192.168.1.27', level: 0.1, bufferMs: 15, gain: 0, muted: true, mutedBySender: true, synced: true, bufferMode: 'low' },
    // 0.9.1: slots 4 and 8 are older apps whose audio arrives unencrypted ("Not encrypted" on the card).
    { slot: 8, kind: 'music', transport: 'android', address: '10.0.0.8', level: 0.3, bufferMs: 30, gain: 1, muted: false, stereo: true, codec: 'opus', encrypted: false },
  ];
  const remembered = [
    { deviceId: 'c3d4e5f6a1b2', name: 'Karaoke tablet in the living rm', gain: 0.8, bass: 4, treble: -2, reverb: 0.25, vocalRemoval: true, pitch: 2, bufferModeMusic: 'low' },
    { deviceId: 'a1b2c3d4e5f6', name: 'Galaxy A54', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false, popFilter: false, feedback: false, autoLevel: 'medium' },
    { deviceId: 'f6a1b2c3d4e5', name: null, gain: 1.5, bass: -3, treble: 6, reverb: 0.6, vocalRemoval: false, bufferModeMic: 'stable', bufferModeMusic: 'low' },
    { deviceId: 'e5f6a1b2c3d4', name: 'Pixel 8 Pro', gain: 2, bass: 0, treble: 0, reverb: 0, vocalRemoval: false, bufferModeMusic: 'stable', banned: true },
  ];
  window.qa = { links: [], host: [], mute: [], gain: [], channelGain: [], channelMuted: [], lowLatency: [], running: true, violations: [], updateChecks: 0, installs: 0,
    eq: [], reverb: [], vocal: [], names: [], resets: [], forgotten: [], measures: [], latency: null, latencyMs: 4000,
    pitch: [], buffer: [], feedback: [], autoLevel: [], recordStarts: 0, recordStops: 0, openFolder: 0, recording: { state: 'idle', file: null, seconds: 0, error: null },
    // Built-in Wi-Fi: the PC's status, starts/stops and the next start's error. The PC's own internet comes over Wi-Fi,
    // so the Mobile hotspot is used, and 5 GHz is not available (the longest layout: band note, Wi-Fi tip, firewall note).
    hotspot: { state: 'off', mode: null, autoMode: 'internet', ssid: 'KaraokeLink-7F3A', password: 'mt7k2xqp9d', band: '5ghz', activeBand: null, clients: null, maxClients: null, address: null, internet: 'wifi', publicNetwork: null, error: null, wifiQr: '', wifiQrSvg: '' },
    hotspotStarts: [], hotspotStops: 0, hotspotError: null, firewall: 0, windowCalls: [], maximized: false,
    // Disconnect / ban (docs/MIXER.md "Disconnect and ban"). One device is blocked while its old slot 2 is taken
    // again, so the "Blocked for now" row under the mixer is part of every layout case.
    disconnects: [], allowed: [], bans: [], removed: [], nextCooldown: 9,
    cooldowns: [{ id: 9, name: 'Somchai old phone with a long name', deviceId: 'abcabcabcabc', address: '192.168.1.40', kind: 'mic', transport: 'android', slot: 2, seconds: 23 }],
    restore: () => { for (const p of window.qa.removed.splice(0)) peers.push(p); peers.sort((a, b) => a.slot - b.slot); } };
  const peer = (slot) => peers.find((p) => p.slot === slot);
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
      case 'start_host': case 'stop_host':
        qa.host.push(command); qa.running = command === 'start_host';
        if (!qa.running && qa.recording.state === 'recording') qa.recording = { ...qa.recording, state: 'idle' };
        return null;
      case 'set_channel_pitch': {
        const p = peer(args.slot);
        if (args.semitones !== 0 && (!p || p.kind !== 'music' || p.transport === 'browser')) throw 'NOT_MUSIC|';
        qa.pitch.push([args.slot, args.semitones]); p.pitch = args.semitones; return null;
      }
      case 'set_channel_buffer': {
        const p = peer(args.slot);
        if (!p || !['auto', 'low', 'stable'].includes(args.mode)) throw 'Buffer mode must be auto, low or stable';
        qa.buffer.push([args.slot, args.mode]);
        Object.assign(p, { bufferMode: args.mode, bufferMs: args.mode === 'stable' || (args.mode === 'auto' && p.kind === 'music') ? 80 : 15 });
        return null;
      }
      case 'set_channel_feedback': {
        const p = peer(args.slot);
        if (!p || p.kind !== 'mic') throw 'NOT_MIC|';
        qa.feedback.push([args.slot, args.enabled]);
        Object.assign(p, { feedback: args.enabled }, args.enabled ? {} : { feedbackActive: 0 });
        return null;
      }
      case 'set_channel_autolevel': {
        if (!['off', 'light', 'medium'].includes(args.mode)) throw 'Auto level must be off, light or medium';
        const p = peer(args.slot);
        if (!p || p.kind !== 'mic') throw 'NOT_MIC|';
        qa.autoLevel.push([args.slot, args.mode]); p.autoLevel = args.mode;
        return null;
      }
      case 'start_recording':
        if (!qa.running) throw 'HOST_STOPPED|';
        qa.recordStarts++;
        qa.recording = { state: 'recording', file: 'KaraokeLink-20261201-210507.m4a', seconds: 0, error: null };
        return qa.recording.file;
      case 'stop_recording': qa.recordStops++; if (qa.recording.state === 'recording') qa.recording = { ...qa.recording, state: 'idle' }; return null;
      case 'open_recordings_folder': qa.openFolder++; return null;
      case 'set_mic_muted': qa.mute.push(args.muted); return null;
      case 'set_gain': qa.gain.push(args.gain); return null;
      case 'set_low_latency': qa.lowLatency.push(args.enabled); return null;
      case 'set_channel_gain': qa.channelGain.push([args.slot, args.gain]); peers.find((p) => p.slot === args.slot).gain = args.gain; return null;
      case 'set_channel_muted': qa.channelMuted.push([args.slot, args.muted]); Object.assign(peers.find((p) => p.slot === args.slot), { muted: args.muted, mutedBySender: false }); return null;
      case 'set_channel_eq': qa.eq.push([args.slot, args.bass, args.treble]); Object.assign(peer(args.slot), { bass: args.bass, treble: args.treble }); return null;
      case 'set_channel_reverb': qa.reverb.push([args.slot, args.send]); peer(args.slot).reverb = args.send; return null;
      case 'set_channel_vocal_removal':
        if (!peer(args.slot) || !peer(args.slot).stereo) throw 'NOT_STEREO|';
        qa.vocal.push([args.slot, args.enabled]); peer(args.slot).vocalRemoval = args.enabled; return null;
      case 'set_channel_name': qa.names.push([args.slot, args.name]); Object.assign(peer(args.slot), { name: args.name || 'Phone', customName: Boolean(args.name) }); return null;
      case 'reset_channel': qa.resets.push(args.slot); Object.assign(peer(args.slot), { gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false, pitch: 0, bufferMode: 'auto', customName: false },
        peer(args.slot).kind === 'mic' ? { popFilter: true, feedback: true, autoLevel: 'light' } : {}); return null;
      case 'forget_device': qa.forgotten.push(args.deviceId); remembered.splice(remembered.findIndex((d) => d.deviceId === args.deviceId) >>> 0, 1); return true;
      case 'remembered_devices': return JSON.parse(JSON.stringify(remembered));
      case 'disconnect_channel': {
        const p = peer(args.slot);
        if (!p) throw 'CHANNEL_EMPTY|';
        qa.disconnects.push([args.slot, args.seconds]);
        qa.removed.push(p); peers.splice(peers.indexOf(p), 1);
        if (args.seconds > 0) qa.cooldowns.push({ id: ++qa.nextCooldown, name: p.name || '', deviceId: p.deviceId || '', address: p.address, kind: p.kind, transport: p.transport, slot: p.slot, seconds: args.seconds });
        return null;
      }
      case 'allow_back': qa.allowed.push(args.id); qa.cooldowns = qa.cooldowns.filter((c) => c.id !== args.id); return true;
      case 'set_device_banned': {
        qa.bans.push([args.deviceId, args.banned]);
        for (const p of peers) if (p.deviceId === args.deviceId) p.banned = args.banned;
        const known = remembered.find((d) => d.deviceId === args.deviceId);
        if (known) known.banned = args.banned;
        return null;
      }
      case 'measure_latency':
        if (qa.latency && (qa.latency.state === 'preparing' || qa.latency.state === 'measuring')) throw 'LATENCY_BUSY|';
        qa.measures.push(args.slot);
        qa.latency = { slot: args.slot, state: 'preparing', ms: null, confidence: 0, reason: null, countdown: 5, progress: 0 };
        setTimeout(() => { qa.latency = { slot: args.slot, state: 'measuring', ms: null, confidence: 0, reason: null, countdown: 0, progress: 0.4 }; }, 1500);
        setTimeout(() => { qa.latency = { slot: args.slot, state: 'done', ms: 84.2, confidence: 0.93, reason: null, countdown: 0, progress: 1 }; }, qa.latencyMs);
        return null;
      case 'cancel_latency':
        if (qa.latency && (qa.latency.state === 'preparing' || qa.latency.state === 'measuring')) qa.latency = null;
        return null;
      case 'hotspot_status': return JSON.parse(JSON.stringify(qa.hotspot));
      case 'hotspot_start':
      {
        qa.hotspotStarts.push([args.mode ?? null, args.ssid, args.password, args.band]);
        const mode = args.mode ?? qa.hotspot.autoMode;
        const internet = mode === 'internet';
        Object.assign(qa.hotspot, { ssid: args.ssid, password: args.password, band: args.band, mode });
        if (qa.hotspotError) { Object.assign(qa.hotspot, { state: 'error', error: qa.hotspotError }); throw qa.hotspotError; }
        Object.assign(qa.hotspot, {
          state: 'on', error: null, address: '192.168.137.1', publicNetwork: true, activeBand: internet ? '2.4ghz' : 'auto',
          clients: internet ? 8 : null, maxClients: internet ? 8 : null,
          wifiQr: 'WIFI:T:WPA;S:' + args.ssid + ';P:' + args.password + ';;',
          wifiQrSvg: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="white"/><rect x="20" y="20" width="60" height="60"/><rect x="120" y="120" width="60" height="60"/></svg>',
        });
        return null;
      }
      case 'hotspot_stop': qa.hotspotStops++; Object.assign(qa.hotspot, { state: 'off', mode: null, activeBand: null, error: null, clients: null, maxClients: null, address: null, publicNetwork: null, wifiQr: '', wifiQrSvg: '' }); return null;
      case 'hotspot_open_firewall': qa.firewall++; return null;
      case 'open_music': throw new Error('open_music was removed');
      // Window title bar (the app draws its own; src-tauri/src/main.rs).
      case 'minimize_window': case 'hide_to_tray': case 'quit_app': qa.windowCalls.push(command); return null;
      case 'toggle_maximize': qa.windowCalls.push(command); qa.maximized = !qa.maximized; return qa.maximized;
      case 'window_maximized': return qa.maximized;
      case 'check_update': qa.updateChecks++; return update;
      case 'install_update':
        qa.installs++;
        args.onEvent.onmessage({ event: 'progress', downloaded: 4.5 * MB, total: 12 * MB });
        return new Promise(() => {});
      case 'host_status': return {
        running: qa.running, outputBufferMs: 10, addresses: ['192.168.1.20', '10.0.0.4'], output: 'USB Audio Device with a long name', outputId: '',
        peers: qa.running ? JSON.parse(JSON.stringify(peers)) : [], packets: 2400, dropped: 3, uptimeMs: 62000,
        webState: 'ready', webRelay: 'offline', webUrl: 'https://example.test/#room=1', latency: qa.latency, recording: qa.recording, cooldowns: JSON.parse(JSON.stringify(qa.cooldowns)),
        webQrSvg: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="white"/><rect x="20" y="20" width="60" height="60"/><rect x="120" y="20" width="60" height="60"/><rect x="20" y="120" width="60" height="60"/></svg>',
      };
      default: return null;
    }
  } } };
}

// Elements that must not overflow (clip) and texts that must be shown in full.
function layoutFailures() {
  const failures = [];
  // Arabic lays the window out right to left: the same rules, mirrored.
  const rtl = document.documentElement.dir === 'rtl';
  const label = (el) => (el.id || el.dataset.slot || el.className.toString().slice(0, 40)) + ':' + el.textContent.slice(0, 30);
  if (document.documentElement.scrollHeight > innerHeight || document.documentElement.scrollWidth > innerWidth) failures.push('page scroll');
  // Right to left, overflow would go out on the left: scrollWidth also counts it, scrollLeft moves.
  if (document.scrollingElement.scrollLeft !== 0 || document.body.scrollLeft !== 0) failures.push('page scrolled sideways');
  for (const el of document.querySelectorAll('[data-slot=card], [data-slot=app-header], [data-slot=app-footer], [data-slot=channel], [data-slot=section-heading], [data-slot=labeled-switch], [data-slot=master], [data-slot=badge], [data-slot=update-banner]')) {
    if (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2) failures.push('overflow ' + label(el) + ' ' + el.scrollWidth + '/' + el.clientWidth + ',' + el.scrollHeight + '/' + el.clientHeight);
    const r = el.getBoundingClientRect();
    if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) failures.push('outside ' + label(el));
  }
  // Texts that must never be cut off in any language.
  const full = [...document.querySelectorAll('h1, h2, [data-slot=labeled-switch] label, [data-slot=channel-kind], [data-slot=channel-transport], [data-slot=channel-buffer], [data-slot=channel-gain-value], [data-slot=channel-muted], #web-hint, #master-gain-label, [data-state=connected] [data-slot=channel-address], #count, #muted-badge, #status, #web-status, #help-open, #refresh-outputs, #copy-web, #update-now, #update-later, #update-details, #window-title, label[for=output-device], #uptime')];
  for (const channel of document.querySelectorAll('[data-slot=channel][data-state=empty]')) full.push(channel.querySelector('span.truncate'));
  full.push(...document.querySelectorAll('[data-slot=channel-latency], #hotspot-row-state > span:first-child, [data-slot=channel-key], [data-slot=channel-feedback], #record, #record-stop, #record-elapsed, #hotspot-open'));
  // Disconnect and ban: the "Banned" badge, and the blocked device's countdown and Allow back now under the mixer.
  full.push(...document.querySelectorAll('[data-slot=channel-banned], #cooldowns [role=timer], [data-state=blocked] [role=timer]'));
  full.push(...document.querySelectorAll('[data-slot=channel-plain]'));
  if (!document.querySelector('#channel-8 [data-slot=channel-plain]')) failures.push('no not-encrypted badge');
  if (!document.querySelector('#channel-6 [data-slot=channel-banned]')) failures.push('no banned badge');
  const cooldowns = document.getElementById('cooldowns');
  if (!cooldowns) failures.push('no cooldown row');
  else {
    // In the mixer heading, before the "All sound" switch (left of it, right of it in Arabic): the
    // countdown, a readable name and Allow back now.
    const row = cooldowns.getBoundingClientRect();
    const heading = document.querySelector('[data-section=mixer] [data-slot=section-heading]').getBoundingClientRect();
    const sound = document.getElementById('master-sound').getBoundingClientRect();
    if (row.top < heading.top - 0.5 || row.bottom > heading.bottom + 0.5 || (rtl ? row.left < sound.right : row.right > sound.left)) failures.push('cooldown row ' + [row.top, row.bottom, row.left, row.right, sound.left, sound.right].map(Math.round).join(','));
    const button = cooldowns.querySelector('[data-action=allow-back]').getBoundingClientRect();
    if (button.width < 16 || button.right > row.right + 0.5 || button.left < row.left - 0.5) failures.push('allow back button');
    // The name may shrink (it is in the chip's tooltip); the countdown and the button never do.
    if (!cooldowns.querySelector('[role=timer]').getAttribute('aria-label')) failures.push('cooldown timer label');
  }
  // Record controls stay inside the master row; the master slider keeps a usable width.
  const master = document.querySelector('[data-slot=master]').getBoundingClientRect();
  const rec = document.querySelector('[data-slot=recording]');
  if (!rec) failures.push('no record controls');
  else {
    const r = rec.getBoundingClientRect();
    if (r.right > master.right + 0.5 || r.left < master.left || r.width < 40) failures.push('record controls ' + [r.left, r.right, master.right].map(Math.round).join(','));
  }
  const masterSlider = document.querySelector('[data-slot=master] [data-slot=slider]');
  if (!masterSlider || masterSlider.getBoundingClientRect().width < 80) failures.push('master slider too narrow');
  if (!document.querySelector('[data-slot=channel-key]')) failures.push('no key badge');
  // "Stopping feedback": on unmuted microphones with notches in use, inside the card's kind row.
  const howling = [...document.querySelectorAll('[data-slot=channel][data-feedback]')];
  if (!howling.length) failures.push('no feedback badge');
  for (const el of howling) {
    const badge = el.querySelector('[data-slot=channel-feedback]');
    const card = el.getBoundingClientRect();
    const r = badge ? badge.getBoundingClientRect() : null;
    if (!r || r.width < 12 || r.right > card.right - 1 || r.left < card.left) failures.push('feedback badge ' + el.id);
  }
  // Channel names (up to 32 characters) may be shortened with an ellipsis, but stay readable and keep a tooltip.
  for (const el of document.querySelectorAll('[data-slot=channel-name]')) {
    if (el.getBoundingClientRect().width < 30) failures.push('name too narrow ' + label(el));
    if (el.scrollWidth > el.clientWidth && !el.title) failures.push('name cut without title ' + label(el));
  }
  for (const el of full) {
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 8) failures.push('hidden ' + label(el));
    else if (el.scrollWidth > el.clientWidth) failures.push('cut ' + label(el) + ' ' + el.scrollWidth + '/' + el.clientWidth);
  }
  for (const el of document.querySelectorAll('[data-slot=channel-address]')) if (el.getBoundingClientRect().height < 10) failures.push('hidden address');
  // The title bar: on top, full width, 32 px; four caption buttons in a row at the right edge,
  // inside the bar, not overlapping each other or the title. Right to left (Arabic) it mirrors like
  // a right-to-left Windows title bar: the buttons at the left edge with × at the far left.
  const bar = document.querySelector('[data-slot=title-bar]');
  const b = bar ? bar.getBoundingClientRect() : null;
  if (!b || b.top !== 0 || b.left !== 0 || Math.abs(b.width - innerWidth) > 0.5 || Math.abs(b.height - 32) > 0.5) failures.push('title bar ' + (b && [b.left, b.top, b.width, b.height].join(',')));
  else {
    const title = document.getElementById('window-title').getBoundingClientRect();
    const buttons = ['window-minimize', 'window-tray', 'window-maximize', 'window-close'];
    // From left to right: the title, then minimize … close; mirrored: close … minimize, then the title.
    let left = rtl ? 0 : title.right;
    for (const id of rtl ? [...buttons].reverse() : buttons) {
      const r = document.getElementById(id).getBoundingClientRect();
      if (r.width < 40 || r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5 || r.left < left - 0.5 || (rtl && id === 'window-close' && Math.abs(r.left) > 0.5)) failures.push('caption button ' + id + ' ' + [r.left, r.width, left].map(Math.round).join(','));
      left = r.right;
    }
    if (rtl ? left > title.left + 0.5 : Math.abs(left - innerWidth) > 0.5) failures.push(`caption buttons not at the ${rtl ? 'left' : 'right'} edge`);
    const shell = document.querySelector('[data-slot=app-shell]').getBoundingClientRect();
    if (shell.top < b.bottom - 0.5) failures.push('dashboard under the title bar');
  }
  for (const id of ['host-switch', 'master-sound', 'output-device', 'refresh-outputs', 'master-gain', 'copy-web', 'web-qr', 'addresses', 'settings-open', 'mute-mics', 'help-open', 'language', 'hotspot-open', 'window-minimize', 'window-tray', 'window-maximize', 'window-close']) {
    const el = document.getElementById(id);
    const r = el ? el.getBoundingClientRect() : null;
    if (!r || r.x < 0 || r.y < 0 || r.right > innerWidth || r.bottom > innerHeight || r.height < 1) failures.push(id + ':outside');
  }
  const qr = document.getElementById('web-qr').getBoundingClientRect();
  if (qr.width < 96 || Math.abs(qr.width - qr.height) > 1) failures.push('qr ' + qr.width + 'x' + qr.height);
  for (const el of document.querySelectorAll('[data-slot=channel][data-state=connected]')) {
    const slider = el.querySelector('[data-slot=channel-gain]').getBoundingClientRect();
    const mute = el.querySelector('[data-slot=channel-mute]').getBoundingClientRect();
    const settings = el.querySelector('[data-slot=channel-settings]').getBoundingClientRect();
    const card = el.getBoundingClientRect();
    if (slider.width < 30 || slider.bottom > card.bottom || mute.bottom > card.bottom || mute.right > card.right || settings.right > card.right - 1 || settings.bottom > card.bottom || settings.width < 18) failures.push('channel controls ' + el.id + ' ' + [slider.width, slider.bottom, mute.bottom, mute.right, settings.right, card.bottom, card.right].map(Math.round).join(','));
    // Inside on the left too (where the settings button is in Arabic), in reading order: mute, slider, settings.
    if (Math.min(slider.left, mute.left, settings.left) < card.left + 1) failures.push('channel controls left ' + el.id);
    if (rtl ? !(mute.left > slider.right - 1 && slider.left > settings.right - 1) : !(mute.right < slider.left + 1 && slider.right < settings.left + 1)) failures.push('channel control order ' + el.id);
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

// The channel settings dialog: inside the window, nothing clipped, no scrolling needed.
function channelSettingsFailures() {
  const failures = [];
  const dialog = document.getElementById('channel-settings');
  if (!dialog) return ['no dialog'];
  const box = dialog.getBoundingClientRect();
  if (box.x < 0 || box.y < 32 /* below the title bar */ || box.right > innerWidth || box.bottom > innerHeight) failures.push('dialog outside ' + [box.x, box.y, box.right, box.bottom].map(Math.round).join(','));
  const body = dialog.querySelector('[data-slot=dialog-body]');
  if (body.scrollHeight > body.clientHeight + 1) failures.push('body scrolls ' + body.scrollHeight + '/' + body.clientHeight);
  if (dialog.scrollWidth > dialog.clientWidth + 1) failures.push('dialog overflow x');
  const label = (el) => (el.id || el.dataset.slot || el.tagName) + ':' + el.textContent.slice(0, 30);
  const controls = dialog.querySelectorAll('button, label, h3, output, input, [role=slider], [data-slot=channel-control] > span, #channel-latency-status, #channel-settings-message, p');
  for (const el of controls) {
    const r = el.getBoundingClientRect();
    if (r.height < 1 || el.classList.contains('sr-only')) continue;
    if (r.x < box.x - 0.5 || r.right > box.right + 0.5 || r.bottom > box.bottom + 0.5) failures.push('outside ' + label(el));
    if (el.matches('button, label, h3, output, [data-slot=channel-control] > span') && el.scrollWidth > el.clientWidth + 1) failures.push('cut ' + label(el) + ' ' + el.scrollWidth + '/' + el.clientWidth);
  }
  return failures;
}

// The channel context menu and its Disconnect submenu: inside the window, nothing cut; the menu
// opens beside the pointer and the submenu beside the menu on the reading side (left in Arabic).
function channelMenuFailures(pointerX) {
  const failures = [];
  const menus = [...document.querySelectorAll('[role=menu]')];
  if (menus.length !== 2) failures.push('menus ' + menus.length);
  else {
    const rtl = document.documentElement.dir === 'rtl';
    const main = document.querySelector('[data-slot=channel-menu]').getBoundingClientRect();
    const sub = document.querySelector('[data-slot=channel-menu-disconnect]').getBoundingClientRect();
    if (rtl ? main.right > pointerX + 4 : main.left < pointerX - 4) failures.push('menu side ' + [main.left, main.right, pointerX].map(Math.round).join(','));
    if (rtl ? sub.right > main.left + 8 : sub.left < main.right - 8) failures.push('submenu side ' + [sub.left, sub.right, main.left, main.right].map(Math.round).join(','));
    if (document.querySelector('[data-slot=channel-menu]').getAttribute('dir') !== (rtl ? 'rtl' : 'ltr')) failures.push('menu dir');
  }
  for (const menu of menus) {
    const box = menu.getBoundingClientRect();
    if (box.x < 0 || box.y < 0 || box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5) failures.push('menu outside ' + [box.x, box.y, box.right, box.bottom].map(Math.round).join(','));
    for (const el of menu.querySelectorAll('[role=menuitem], [data-slot=context-menu-label]')) {
      const r = el.getBoundingClientRect();
      if (r.right > box.right + 0.5 || r.height < 8) failures.push('item outside ' + el.textContent);
      if (el.matches('[role=menuitem]') && (el.scrollWidth > el.clientWidth + 1 || r.height > 44)) failures.push('item cut ' + el.textContent + ' ' + el.scrollWidth + '/' + el.clientWidth + ',' + Math.round(r.height));
    }
  }
  return failures;
}

// The saved/error notice of a take: inside the mixer card and the window, buttons and text not clipped.
function recordingNoticeFailures() {
  const failures = [];
  const notice = document.getElementById('recording-notice');
  if (!notice) return ['no notice'];
  const box = notice.getBoundingClientRect();
  const card = document.querySelector('[data-section=mixer]').getBoundingClientRect();
  if (box.left < card.left - 0.5 || box.right > card.right + 0.5 || box.top < card.top || box.bottom > card.bottom || box.right > innerWidth) failures.push('notice outside ' + [box.left, box.top, box.right, box.bottom].map(Math.round).join(','));
  if (box.width < 200) failures.push('notice too narrow ' + Math.round(box.width));
  for (const el of notice.querySelectorAll('button')) {
    const r = el.getBoundingClientRect();
    if (r.right > box.right + 0.5 || r.width < 16 || el.scrollWidth > el.clientWidth + 1) failures.push('notice button ' + (el.id || el.textContent));
  }
  const text = document.getElementById('recording-notice-text');
  if (text.scrollWidth > text.clientWidth + 1 || text.getBoundingClientRect().width < 60) failures.push('notice text ' + text.scrollWidth + '/' + text.clientWidth);
  return failures;
}

// The built-in Wi-Fi dialog: inside the window, no scrolling, nothing clipped, a usable QR.
function hotspotFailures() {
  const failures = [];
  const dialog = document.getElementById('hotspot-dialog');
  if (!dialog) return ['no dialog'];
  const box = dialog.getBoundingClientRect();
  if (box.x < 0 || box.y < 32 /* below the title bar */ || box.right > innerWidth || box.bottom > innerHeight) failures.push('dialog outside ' + [box.x, box.y, box.right, box.bottom].map(Math.round).join(','));
  const body = dialog.querySelector('[data-slot=dialog-body]');
  if (body.scrollHeight > body.clientHeight + 1) failures.push('body scrolls ' + body.scrollHeight + '/' + body.clientHeight);
  if (dialog.scrollWidth > dialog.clientWidth + 1) failures.push('dialog overflow x');
  const label = (el) => (el.id || el.dataset.slot || el.tagName) + ':' + el.textContent.slice(0, 30);
  for (const el of dialog.querySelectorAll('button, label, input, p, img, [data-slot=labeled-switch]')) {
    const r = el.getBoundingClientRect();
    if (r.height < 1) continue;
    if (r.x < box.x - 0.5 || r.right > box.right + 0.5 || r.bottom > box.bottom + 0.5) failures.push('outside ' + label(el));
    if (el.matches('button, label, [data-slot=labeled-switch]') && el.scrollWidth > el.clientWidth + 1) failures.push('cut ' + label(el) + ' ' + el.scrollWidth + '/' + el.clientWidth);
  }
  const qr = document.getElementById('hotspot-qr') || document.getElementById('hotspot-qr-placeholder');
  const q = qr.getBoundingClientRect();
  if (q.width < 150 || Math.abs(q.width - q.height) > 1) failures.push('qr ' + q.width + 'x' + q.height);
  return failures;
}

async function openChannelSettings(page, slot, tab) {
  await page.click(`#channel-${slot} [data-slot=channel-settings]`);
  await page.waitForSelector('#channel-settings');
  await page.waitForTimeout(250);
  if (tab) await showChannelTab(page, tab);
}
async function showChannelTab(page, tab) {
  await page.click(`#channel-tab-${tab}`);
  await page.waitForSelector(`#channel-tab-${tab}[data-state=active]`);
}
// Desktop settings (the gear): inside the window, nothing cut.
function settingsDialogFailures() {
  const failures = [];
  const dialog = document.getElementById('settings-dialog');
  if (!dialog) return ['no dialog'];
  const box = dialog.getBoundingClientRect();
  if (box.x < 0 || box.y < 32 /* below the title bar */ || box.right > innerWidth || box.bottom > innerHeight) failures.push('dialog outside ' + [box.x, box.y, box.right, box.bottom].map(Math.round).join(','));
  const body = dialog.querySelector('[data-slot=dialog-body]');
  if (body.scrollHeight > body.clientHeight + 1) failures.push('body scrolls ' + body.scrollHeight + '/' + body.clientHeight);
  for (const el of dialog.querySelectorAll('button, label, p, h2')) {
    const r = el.getBoundingClientRect();
    if (r.height < 1 || el.classList.contains('sr-only')) continue;
    if (r.x < box.x - 0.5 || r.right > box.right + 0.5 || r.bottom > box.bottom + 0.5) failures.push('outside ' + (el.id || el.tagName) + ':' + el.textContent.slice(0, 30));
    if (el.matches('button, label') && el.scrollWidth > el.clientWidth + 1) failures.push('cut ' + (el.id || el.tagName) + ':' + el.textContent.slice(0, 30));
  }
  return failures;
}
// Which points drag the window: the rule of Tauri 2's drag script (tauri/src/window/scripts/drag.js,
// isDragRegion), applied to the element under each point. Tauri injects that script only in the app.
function dragRegionFailures() {
  const failures = [];
  const clickable = (el) => ['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'LABEL', 'SUMMARY'].includes(el.tagName)
    || (el.hasAttribute('contenteditable') && el.getAttribute('contenteditable') !== 'false')
    || (el.hasAttribute('tabindex') && el.getAttribute('tabindex') !== '-1')
    || ['button', 'link', 'menuitem', 'tab', 'checkbox', 'radio', 'switch', 'option'].includes(el.getAttribute('role'));
  const drags = (x, y) => {
    const path = [];
    for (let el = document.elementFromPoint(x, y); el; el = el.parentElement) path.push(el);
    for (const el of path) {
      if (!(el instanceof HTMLElement)) continue;
      const attr = el.getAttribute('data-tauri-drag-region');
      if (clickable(el) && attr === null) return false;
      if (attr === null) continue;
      if (attr === 'false') return false;
      if (attr === 'deep') return true;
      if (attr === '' || attr === 'true') return el === path[0];
    }
    return false;
  };
  const center = (selector) => { const r = document.querySelector(selector).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const bar = document.querySelector('[data-slot=title-bar]').getBoundingClientRect();
  const header = document.querySelector('[data-slot=app-header]').getBoundingClientRect();
  const language = document.getElementById('language').getBoundingClientRect();
  const minimize = document.getElementById('window-minimize').getBoundingClientRect();
  // Right to left the empty space is on the other side of the buttons and the language select.
  const rtl = document.documentElement.dir === 'rtl';
  const expected = {
    'title text': [center('#window-title'), true],
    'title bar empty space': [[rtl ? minimize.right + 20 : minimize.left - 20, bar.top + bar.height / 2], true],
    'header title': [center('[data-slot=app-header] h1'), true],
    'header logo': [center('[data-slot=app-header] svg'), true],
    'header empty space': [[rtl ? language.right + 60 : language.left - 60, header.top + 3], true],
    'language select': [center('#language'), false],
    'help button': [center('#help-open'), false],
    'settings button': [center('#settings-open'), false],
    'minimize': [center('#window-minimize'), false],
    'hide to tray': [center('#window-tray'), false],
    'maximize': [center('#window-maximize'), false],
    'close': [center('#window-close'), false],
    'host switch': [center('#host-switch'), false],
    'host card': [center('[data-section=host] h2'), false],
    'mixer': [center('[data-section=mixer]'), false],
  };
  for (const [name, [[x, y], drag]] of Object.entries(expected)) if (drags(x, y) !== drag) failures.push(`${name} ${drag ? 'does not drag' : 'drags'} (${document.elementFromPoint(x, y)?.tagName})`);
  return failures;
}

// "Quit KaraokeLink?": below the title bar, inside the window, buttons and text not clipped.
function quitDialogFailures() {
  const failures = [];
  const dialog = document.getElementById('quit-dialog');
  if (!dialog) return ['no quit dialog'];
  const box = dialog.getBoundingClientRect();
  if (box.x < 0 || box.y < 32 || box.right > innerWidth || box.bottom > innerHeight) failures.push('dialog outside');
  for (const el of dialog.querySelectorAll('button, h2, p')) {
    const r = el.getBoundingClientRect();
    if (r.height < 1 || r.left < box.left - 0.5 || r.right > box.right + 0.5 || r.bottom > box.bottom + 0.5) failures.push('outside ' + el.textContent.slice(0, 30));
    if (el.scrollWidth > el.clientWidth + 1) failures.push('cut ' + el.textContent.slice(0, 30));
  }
  // The title bar stays usable above the dialog's overlay.
  const minimize = document.getElementById('window-minimize').getBoundingClientRect();
  if (document.elementFromPoint(minimize.left + 5, minimize.top + 5)?.closest('#window-minimize') === null) failures.push('title bar covered');
  // ...while the dashboard below it is covered by the dimmed overlay.
  const host = document.querySelector('[data-section=host] h2').getBoundingClientRect();
  const overlay = document.elementFromPoint(host.left + 5, host.top + 5)?.closest('[data-slot=dialog-overlay]');
  if (!overlay || getComputedStyle(overlay).backgroundColor === 'rgba(0, 0, 0, 0)') failures.push('dashboard not covered');
  return failures;
}

// The reading direction in every language (Arabic mirrored): the document, the order of the parts,
// level meters and sliders filled from the start side, On switches at the end side, the channel
// accent border on the start side, and numbers, times and addresses left to right.
function directionFailures(expected) {
  const failures = [];
  const rtl = expected === 'rtl';
  if (document.documentElement.dir !== expected) failures.push('html dir ' + document.documentElement.dir);
  if (getComputedStyle(document.body).direction !== expected) failures.push('body direction ' + getComputedStyle(document.body).direction);
  const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
  const center = (r) => r.left + r.width / 2;
  const before = (a, b, name) => { if (rtl ? a.left < b.right - 1 : a.right > b.left + 1) failures.push('order ' + name + ' ' + [a.left, a.right, b.left, b.right].map(Math.round).join(',')); };
  before(rect('[data-slot=app-header] svg'), rect('[data-slot=app-header] h1'), 'logo/title');
  before(rect('[data-section=mixer]'), rect('[data-section=web-mic]'), 'mixer/connect card');
  before(rect('#channel-1'), rect('#channel-2'), 'channel 1/2');
  before(rect('#window-title'), rect('#window-minimize'), 'title/caption buttons');
  // Channel 1's level meter (40 %) fills from the start side.
  const meter = rect('#channel-1 [data-slot=meter]');
  const fill = rect('#channel-1 [data-slot=meter] > div');
  if (fill.width < 4 || (rtl ? Math.abs(fill.right - meter.right) : Math.abs(fill.left - meter.left)) > 1) failures.push('meter fill ' + [meter.left, meter.right, fill.left, fill.right].map(Math.round).join(','));
  // Sliders run from the start side; channel 3 (80 of 200) has its thumb before the middle.
  for (const selector of ['[data-slot=master] [data-slot=slider]', '#channel-3 [data-slot=channel-gain]']) {
    const slider = document.querySelector(selector);
    const track = slider.querySelector('[data-slot=slider-track]').getBoundingClientRect();
    const range = slider.querySelector('[data-slot=slider-range]').getBoundingClientRect();
    if (slider.getAttribute('dir') !== expected) failures.push('slider dir ' + selector);
    if (range.width < 4 || (rtl ? Math.abs(range.right - track.right) : Math.abs(range.left - track.left)) > 1) failures.push('slider range ' + selector + ' ' + [track.left, track.right, range.left, range.right].map(Math.round).join(','));
  }
  // Channel 3 (80 of 200): the range covers 40 % of the track from the start edge and the thumb sits at its end.
  const track = rect('#channel-3 [data-slot=slider-track]');
  const range = rect('#channel-3 [data-slot=slider-range]');
  const thumb = rect('#channel-3 [role=slider]');
  const share = range.width / track.width;
  if (share < 0.35 || share > 0.45 || Math.abs(center(thumb) - (rtl ? range.left : range.right)) > thumb.width / 2 + 1) failures.push('channel 3 thumb ' + [share, center(thumb), range.left, range.right].map((value) => Math.round(value * 100) / 100).join(','));
  // On switches: the thumb at the end side, inside the switch.
  for (const id of ['master-sound', 'host-switch']) {
    const control = document.getElementById(id);
    if (control.getAttribute('aria-checked') !== 'true') { failures.push('switch off ' + id); continue; }
    const knob = control.querySelector('[data-slot=switch-thumb]').getBoundingClientRect();
    const box = control.getBoundingClientRect();
    if (rtl ? center(knob) > center(box) : center(knob) < center(box)) failures.push('switch thumb side ' + id);
    if (knob.left < box.left - 0.5 || knob.right > box.right + 0.5) failures.push('switch thumb outside ' + id);
  }
  // A long Latin channel name keeps its own direction: cut at its end ("Karaoke tablet…"), also in Arabic.
  const name = document.querySelector('#channel-3 [data-slot=channel-name]');
  if (name.scrollWidth > name.clientWidth) {
    const range = document.createRange();
    range.setStart(name.firstChild, 0); range.setEnd(name.firstChild, 1);
    if (Math.abs(range.getBoundingClientRect().left - name.getBoundingClientRect().left) > 1) failures.push('long channel name cut at its start');
  }
  // A connected, unmuted channel has its accent border on the start side.
  const card = getComputedStyle(document.getElementById('channel-2'));
  if ((rtl ? card.borderRightWidth : card.borderLeftWidth) !== '2px') failures.push('channel accent border ' + card.borderLeftWidth + '/' + card.borderRightWidth);
  // As drawn: a number with its unit reads left to right, each character right of the one before
  // (Arabic: the bidi isolates of the messages and the dir="ltr" values). Not checked where the text
  // is shortened with an ellipsis or the language words the unit differently.
  for (const [selector, run] of [['#channel-1 [data-slot=channel-buffer]', '≈15 ms'], ['#channel-1 [data-slot=channel-latency]', '84 ms'], ['#output-buffer', '≈10 ms'], ['#uptime', '00:01:02'], ['#master-gain-value', '100%']]) {
    const el = document.querySelector(selector);
    if (!el || el.scrollWidth > el.clientWidth) continue;
    // Every character with its position, across text nodes ("100" and "%" are two in React).
    const chars = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (let i = 0; i < node.data.length; i++) {
        const range = document.createRange();
        range.setStart(node, i); range.setEnd(node, i + 1);
        chars.push([node.data[i], range.getBoundingClientRect().left]);
      }
    }
    const start = chars.map(([char]) => char).join('').indexOf(run);
    const xs = start < 0 ? [] : chars.slice(start, start + run.length).filter(([char]) => char !== ' ').map(([, x]) => x);
    if (start < 0 ? rtl : !xs.every((x, index) => index === 0 || x > xs[index - 1])) failures.push(`"${run}" not drawn left to right in ${selector}: ${xs.map(Math.round).join(',')}`);
  }
  // Numbers, times, versions and addresses stay left to right inside Arabic text.
  for (const selector of ['#count', '#uptime', '#app-version', '#addresses', '#channel-1 [data-slot=channel-latency] bdi', '#channel-3 [data-slot=channel-key]', '#master-gain-value', '#channel-3 [data-slot=channel-gain-value]']) {
    const el = document.querySelector(selector);
    if (!el) failures.push('missing ' + selector);
    else if (!el.matches('output') && getComputedStyle(el).direction !== 'ltr') failures.push('not left to right ' + selector);
    // Percentages: aligned to the end of their column, next to the settings button (or the record controls).
    else if (el.matches('output') && getComputedStyle(el).textAlign !== 'end') failures.push('value alignment ' + selector);
  }
  return failures;
}

/** The families the browser used to draw the text of `selector` (Chrome DevTools protocol). */
async function platformFonts(page, selector) {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    return fonts.map((font) => font.familyName);
  } finally {
    await cdp.detach();
  }
}

async function closeDialog(page) {
  await page.keyboard.press('Escape');
  await page.waitForSelector('[role=dialog]', { state: 'detached' });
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
    // A returning user: the first-run setup guide (checked on its own below) stays closed.
    await page.addInitScript(() => localStorage.setItem('karaokelink.setupDone', '1'));
    // The dashboard area of 1100x720 and 900x600 plus the 32 px title bar (tauri.conf.json).
    for (const size of [{ width: 1100, height: 752 }, { width: 900, height: 632 }]) {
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
      // Measure channel 1 so every layout case also shows a measured latency on its card.
      await page.selectOption('#language', 'en');
      // Language picker order: System, English, Thai, then the other twelve (Arabic last).
      assert.deepEqual(await page.$$eval('#language option', (options) => options.map((option) => option.value)), ['system', ...languages]);
      await openChannelSettings(page, 1, 'device');
      await page.click('#channel-latency-measure');
      await page.waitForSelector('#channel-latency-status[data-state=preparing]');
      assert.match(await page.textContent('#channel-latency-status'), /near the speaker/);
      assert.match(await page.textContent('#channel-latency-detail'), /Starting in 5 s/);
      assert.equal(await page.$('#channel-latency-measure'), null);
      await page.waitForSelector('#channel-latency-cancel');
      await page.waitForSelector('#channel-latency-status[data-state=measuring]', { timeout: 5000 });
      assert.match(await page.textContent('#channel-latency-status'), /Measuring/);
      assert.equal(await page.getAttribute('#channel-latency-progress', 'aria-valuenow'), '40');
      if (size.width === 1100) await page.screenshot({ path: path.join(shots, 'desktop-channel-settings-measuring.png') });
      await page.waitForSelector('#channel-latency-status[data-state=done]', { timeout: 5000 });
      assert.match(await page.textContent('#channel-latency-status'), /^≈84 ms · measured at \d/);
      await closeDialog(page);
      assert.equal(await page.textContent('#channel-1 [data-slot=channel-latency]'), '84 ms');
      // Card names: custom name, sender name, fallback.
      assert.equal(await page.textContent('#channel-3 [data-slot=channel-name]'), 'Karaoke tablet in the living rm');
      assert.equal(await page.textContent('#channel-1 [data-slot=channel-name]'), 'Galaxy A54');
      assert.equal(await page.textContent('#channel-4 [data-slot=channel-name]'), 'Channel 4');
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
          // One dashboard screenshot per language at the small size, for reviewing translations.
          if (!muted && size.width === 900) { await page.mouse.move(0, 0); await page.screenshot({ path: path.join(shots, `desktop-dashboard-900-${language}.png`) }); }
          if (muted) {
            assert.equal(await page.getAttribute('#master-sound', 'aria-checked'), 'false');
            // Keyboard operable: Space on the focused switch turns the sound back on.
            await page.focus('#master-sound'); await page.keyboard.press('Space');
            await page.waitForFunction(() => document.getElementById('master-sound').getAttribute('aria-checked') === 'true');
            assert.equal(await page.$('#muted-badge'), null);
          }
        }
        // Reading direction: mirrored in Arabic, left to right in the other languages.
        {
          const name = `${size.width}x${size.height}/${language}/direction`;
          // The All sound switch was just turned back on: let its thumb finish sliding.
          await page.waitForTimeout(300);
          const failures = await page.evaluate(directionFailures, language === 'ar' ? 'rtl' : 'ltr');
          if (failures.length) await page.screenshot({ path: path.join(shots, 'desktop-fail.png') });
          assert.deepEqual(failures, [], name);
          if (language === 'ar') {
            // Arabic is drawn in Segoe UI, Windows' Arabic UI font, not in a fallback font.
            assert.match(await page.textContent('[data-slot=app-header] h1'), /\p{Script=Arabic}/u, name + ': Arabic headline');
            const fonts = await platformFonts(page, '[data-slot=app-header] h1');
            assert.ok(fonts.length > 0 && fonts.every((family) => /^Segoe UI/.test(family)), `${name}: Arabic headline fonts ${fonts.join(', ')}`);
            // ← turns the master volume up right to left, → turns it down.
            await page.evaluate(() => { window.qa.gain = []; });
            await page.focus('#master-gain'); await page.keyboard.press('ArrowLeft');
            await page.waitForFunction(() => document.getElementById('master-gain-value').textContent === '101%');
            await page.keyboard.press('ArrowRight');
            await page.waitForFunction(() => window.qa.gain.length === 2);
            assert.deepEqual(await page.evaluate(() => window.qa.gain), [1.01, 1], name + ': master slider keys');
            await page.evaluate(() => { window.qa.gain = []; });
            // Shift+F10 on a channel's mute button opens the channel menu at the button's start (right)
            // side, to the left of it, inside the window.
            await page.focus('#channel-1 [data-slot=channel-mute]');
            await page.keyboard.press('Shift+F10');
            await page.waitForSelector('[data-slot=channel-menu]');
            await page.waitForTimeout(150);
            const menu = await page.evaluate(() => {
              const r = document.querySelector('[data-slot=channel-menu]').getBoundingClientRect();
              const mute = document.querySelector('#channel-1 [data-slot=channel-mute]').getBoundingClientRect();
              return { left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom), muteRight: Math.round(mute.right) };
            });
            assert.ok(menu.left >= 0 && menu.right <= menu.muteRight + 4 && menu.bottom <= size.height, `${name}: Shift+F10 menu ${JSON.stringify(menu)}`);
            await page.keyboard.press('Escape');
            await page.waitForSelector('[role=menu]', { state: 'detached' });
            if (size.width === 900) await page.screenshot({ path: path.join(shots, 'desktop-rtl-900-ar.png') });
          }
        }
        // Title bar: drag regions, and × with 8 senders connected asks first (Cancel closes it).
        {
          const name = `${size.width}x${size.height}/${language}`;
          assert.deepEqual(await page.evaluate(dragRegionFailures), [], name + '/drag regions');
          if (size.width === 900 && ['th', 'en', 'de', 'ar'].includes(language)) {
            await page.hover('#window-close'); await page.waitForTimeout(150);
            await page.screenshot({ path: path.join(shots, `desktop-titlebar-900-${language}.png`), clip: { x: 0, y: 0, width: size.width, height: 120 } });
          }
          await page.click('#window-close');
          await page.waitForSelector('#quit-dialog');
          await page.mouse.move(0, 0); await page.waitForTimeout(250);
          const failures = await page.evaluate(quitDialogFailures);
          if (failures.length) await page.screenshot({ path: path.join(shots, 'desktop-fail.png') });
          assert.deepEqual(failures, [], name + '/quit dialog');
          if (size.width === 900 && ['th', 'en', 'de', 'ar'].includes(language)) await page.screenshot({ path: path.join(shots, `desktop-quit-900-${language}.png`) });
          await page.click('#quit-cancel');
          await page.waitForSelector('#quit-dialog', { state: 'detached' });
          assert.deepEqual(await page.evaluate(() => window.qa.windowCalls.filter((call) => call === 'quit_app')), [], name + ': Cancel does not quit');
        }
        // Recording: red dot + the longest elapsed time + Stop, then the saved notice with Open folder.
        await page.click('#record');
        await page.waitForSelector('#record-elapsed');
        await page.evaluate(() => { window.qa.recording.seconds = 3725; });
        await page.waitForFunction(() => document.getElementById('record-elapsed').textContent === '1:02:05');
        {
          const name = `${size.width}x${size.height}/${language}/recording`;
          const failures = await page.evaluate(layoutFailures);
          if (failures.length) await page.screenshot({ path: path.join(shots, 'desktop-fail.png') });
          assert.deepEqual(failures, [], name);
          cases++;
          if (size.width === 900) { await page.mouse.move(0, 0); await page.screenshot({ path: path.join(shots, `desktop-recording-900-${language}.png`) }); }
          await page.click('#record-stop');
          await page.waitForSelector('#recording-notice[data-kind=saved]');
          assert.match(await page.textContent('#recording-notice-text'), /KaraokeLink-20261201-210507\.m4a/);
          const noticeFailures = await page.evaluate(recordingNoticeFailures);
          if (noticeFailures.length) await page.screenshot({ path: path.join(shots, 'desktop-fail.png') });
          assert.deepEqual(noticeFailures, [], name + '/notice');
          assert.deepEqual(await page.evaluate(layoutFailures), [], name + '/saved');
          if (size.width === 900) { await page.mouse.move(0, 0); await page.screenshot({ path: path.join(shots, `desktop-recording-saved-900-${language}.png`) }); }
          await page.click('#recording-notice-close');
          await page.waitForSelector('#recording-notice', { state: 'detached' });
        }
        await page.click('#help-open');
        await page.waitForSelector('[role=dialog]');
        for (const tab of ['about', 'manual', 'changelog']) {
          await page.click(`[data-tab=${tab}]`);
          if (tab === 'changelog') await page.waitForSelector('#changelog-list section');
          const failures = await page.evaluate((tab) => {
            const result = [];
            const box = document.querySelector('[role=dialog]').getBoundingClientRect();
            if (box.x < 0 || box.y < 32 /* below the title bar */ || box.right > innerWidth || box.bottom > innerHeight) result.push('dialog outside');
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
        // (Arabic isolates the version: "v9.8.7" stays one left-to-right run.)
        const latest = (await page.textContent('#changelog-list section h3')).replace(BIDI_ISOLATES, '');
        assert.ok(latest.startsWith('v9.8.7'), latest);
        // Every release shows its time (the running version: the build's commit time) in the UI language.
        const times = await page.$$eval('#changelog-list section', (sections) => sections.map((section) => section.querySelector('time')?.textContent || ''));
        assert.ok(times.length > 2 && times.every(Boolean), `${language}: release times ${JSON.stringify(times.slice(0, 3))}`);
        assert.equal(times[1], await page.evaluate(([value, locale]) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium' }).format(new Date(value)),
          [await page.$eval('#changelog-list section:nth-child(2) time', (node) => node.getAttribute('datetime')), intlLocale(language)]));
        // Western digits in every language (Arabic too), never ٠١٢….
        assert.ok(times.every((time) => !/(?![0-9])\p{Nd}/u.test(time)), `${language}: digits in ${times[1]}`);
        if (language === 'ar') {
          // The notes are English in Arabic: they keep their own left-to-right direction in the mirrored dialog.
          assert.deepEqual(await page.$$eval('#changelog-list [data-slot=release-notes]', (groups) => [...new Set(groups.slice(0, 3).map((group) => getComputedStyle(group).direction))]), ['ltr'], 'Arabic: English notes left to right');
          assert.equal(await page.$eval('#changelog-list section h3', (node) => getComputedStyle(node).direction), 'rtl');
        }
        if (size.width === 900 && ['th', 'en', 'ar'].includes(language)) await page.screenshot({ path: path.join(shots, `desktop-changelog-900-${language}.png`) });
        assert.ok(await page.evaluate(() => !document.querySelector('#changelog-list a, #changelog-list b, #changelog-list code')));
        if (language === 'th' && size.width === 1100) {
          await page.click('[data-tab=manual]'); await page.waitForTimeout(200);
          await page.screenshot({ path: path.join(shots, 'desktop-manual.png') });
        }
        if (size.width === 900) {
          await page.click('[data-tab=about]'); await page.waitForTimeout(200);
          await page.screenshot({ path: path.join(shots, `desktop-about-900-${language}.png`) });
        }
        await page.keyboard.press('Escape');
        await page.waitForSelector('[role=dialog]', { state: 'detached' });
        // Update dialog: notes scroll inside it, the warning and both buttons stay in the window.
        await page.click('#update-now');
        await page.waitForSelector('#update-warning');
        const updateFailures = await page.evaluate(() => {
          const result = [];
          const box = document.querySelector('[role=dialog]').getBoundingClientRect();
          if (box.x < 0 || box.y < 32 /* below the title bar */ || box.right > innerWidth || box.bottom > innerHeight) result.push('dialog outside');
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
        // Channel settings, every tab: a microphone with a measured latency and a device, stereo music
        // with vocal removal, and an unnamed microphone without a device id (no Forget button).
        for (const slot of [1, 3, 4]) {
          await openChannelSettings(page, slot);
          assert.deepEqual(await page.$$eval('#channel-settings [role=tab]', (tabs) => tabs.map((tab) => tab.dataset.tab)), ['sound', 'helpers', 'device']);
          for (const tab of ['sound', 'helpers', 'device']) {
            if (tab !== 'sound') await showChannelTab(page, tab);
            const failures = await page.evaluate(channelSettingsFailures);
            const name = `${size.width}x${size.height}/${language}/channel-${slot}/${tab}`;
            if (failures.length) await page.screenshot({ path: path.join(shots, 'desktop-channel-settings-fail.png') });
            assert.deepEqual(failures, [], name);
            if (tab === 'sound') {
              assert.ok(await page.$('#channel-bass'), name + ' tone');
              assert.equal(Boolean(await page.$('#channel-key-up')), slot === 3, name + ' key only for music channels');
              if (slot === 3) assert.equal(await page.textContent('#channel-key-value'), '+2');
              // A howl being notched marks the Helpers tab (slot 1).
              assert.equal(Boolean(await page.$('#channel-tab-helpers [data-slot=channel-tab-howl]')), slot === 1, name + ' howl mark');
            } else if (tab === 'helpers') {
              assert.equal(Boolean(await page.$('#channel-vocal-removal')), slot === 3, name + ' vocal removal only for stereo');
              // Pop & wind filter, feedback suppression (on) and auto level (light, three radios): microphones only, with hints.
              for (const id of ['channel-pop-filter', 'channel-feedback', 'channel-autolevel']) assert.equal(Boolean(await page.$('#' + id)), slot !== 3, name + ' ' + id);
              if (slot !== 3) {
                assert.equal(await page.getAttribute('#channel-pop-filter', 'aria-checked'), 'true', name + ' pop filter on');
                assert.equal(await page.getAttribute('#channel-feedback', 'aria-checked'), 'true', name + ' feedback on');
                for (const id of ['channel-pop-filter-help', 'channel-feedback-help', 'channel-autolevel-help']) assert.ok((await page.textContent('#' + id)).trim().length > 0, name + ' ' + id);
                assert.equal(await page.$$eval('#channel-autolevel [role=radio]', (radios) => radios.length), 3, name + ' auto level radios');
                assert.equal(await page.getAttribute('#channel-autolevel-light', 'aria-checked'), 'true', name + ' auto level light');
              }
              // "Stopping feedback" next to the switch while notches are in use (slot 1).
              assert.equal(Boolean(await page.$('#channel-feedback-status')), slot === 1, name + ' feedback status');
            } else {
              assert.equal(Boolean(await page.$('#channel-latency-measure')), slot !== 3, name + ' latency only for microphones');
              assert.equal(Boolean(await page.$('#channel-forget')), slot !== 4, name + ' forget only with a device id');
              assert.ok(await page.$('#channel-name'), name + ' name');
              assert.ok(await page.$('#channel-disconnect'), name + ' disconnect');
              // Buffer mode on every channel: three radios, the current one checked, its hint shown.
              assert.equal(await page.$$eval('#channel-buffer [role=radio]', (radios) => radios.length), 3, name + ' buffer radios');
              assert.equal(await page.getAttribute('#channel-buffer-auto', 'aria-checked'), 'true', name + ' buffer auto');
              assert.ok((await page.textContent('#channel-buffer-help')).trim().length > 0, name + ' buffer hint');
              if (slot === 1) assert.match(await page.textContent('#channel-latency-status'), /84 (ms|мс)/);
              if (slot === 1 && language === 'ar') {
                // The Disconnect menu: right to left, under (or above) its button, aligned to the button's
                // start edge (the right one), inside the window.
                await page.click('#channel-disconnect');
                await page.waitForSelector('#channel-disconnect-menu');
                await page.waitForTimeout(150);
                const box = await page.evaluate(() => {
                  const menu = document.getElementById('channel-disconnect-menu');
                  const r = menu.getBoundingClientRect();
                  const button = document.getElementById('channel-disconnect').getBoundingClientRect();
                  return { dir: menu.getAttribute('dir'), left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom), button: Math.round(button.right) };
                });
                assert.ok(box.dir === 'rtl' && Math.abs(box.right - box.button) <= 2 && box.left >= 0 && box.bottom <= size.height, `${name}: Disconnect menu ${JSON.stringify(box)}`);
                await page.keyboard.press('Escape');
                await page.waitForSelector('#channel-disconnect-menu', { state: 'detached' });
                assert.ok(await page.$('#channel-settings'), name + ': Escape closes only the menu');
              }
            }
            await page.mouse.move(0, 0);
            await page.screenshot({ path: path.join(shots, `desktop-channel-settings-${size.width}-${language}-${slot}-${tab}.png`) });
          }
          await closeDialog(page);
        }
        // Channel context menu (right-click on the card) with the Disconnect submenu.
        const pointerX = await page.$eval('#channel-1 [data-slot=channel-name]', (el) => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; });
        await page.click('#channel-1 [data-slot=channel-name]', { button: 'right' });
        await page.waitForSelector('[data-slot=channel-menu]');
        await page.hover('[data-slot=channel-menu] [data-action=disconnect]');
        await page.waitForSelector('[data-slot=channel-menu-disconnect]');
        await page.waitForTimeout(200);
        {
          const failures = await page.evaluate(channelMenuFailures, pointerX);
          if (failures.length) await page.screenshot({ path: path.join(shots, 'desktop-fail.png') });
          assert.deepEqual(failures, [], `${size.width}x${size.height}/${language}/channel-menu`);
          if (size.width === 900 && ['th', 'en', 'de', 'ar'].includes(language)) await page.screenshot({ path: path.join(shots, `desktop-channel-menu-900-${language}.png`) });
        }
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await page.waitForSelector('[role=menu]', { state: 'detached' });
        // Desktop settings (the gear): low-latency mode and Remembered devices.
        await page.click('#settings-open');
        await page.waitForSelector('#settings-dialog');
        await page.waitForTimeout(200);
        {
          const failures = await page.evaluate(settingsDialogFailures);
          if (failures.length) await page.screenshot({ path: path.join(shots, 'desktop-fail.png') });
          assert.deepEqual(failures, [], `${size.width}x${size.height}/${language}/settings`);
          assert.equal(await page.getAttribute('#low-latency', 'aria-checked'), 'true');
          if (size.width === 900) await page.screenshot({ path: path.join(shots, `desktop-settings-900-${language}.png`) });
        }
        // Remembered devices dialog (from Desktop settings, which closes).
        await page.click('#remembered-open');
        await page.waitForSelector('#settings-dialog', { state: 'detached' });
        await page.waitForSelector('#remembered-list [data-device]');
        const devicesFailures = await page.evaluate(() => {
          const result = [];
          const box = document.getElementById('remembered-dialog').getBoundingClientRect();
          if (box.x < 0 || box.y < 32 /* below the title bar */ || box.right > innerWidth || box.bottom > innerHeight) result.push('dialog outside');
          for (const el of document.querySelectorAll('#remembered-dialog button')) {
            const r = el.getBoundingClientRect();
            if (r.right > box.right + 0.5 || el.scrollWidth > el.clientWidth + 1) result.push('button ' + el.textContent);
          }
          return result;
        });
        assert.deepEqual(devicesFailures, [], `${size.width}x${size.height}/${language}/remembered`);
        assert.ok(await page.$('#remembered-list [data-device=e5f6a1b2c3d4] [data-slot=device-banned]'), 'banned device marked');
        assert.ok(await page.$('#remembered-list [data-device=e5f6a1b2c3d4] [data-action=unban]'), 'banned device can be unbanned');
        if (language === 'th' && size.width === 900) { await page.waitForTimeout(300); await page.screenshot({ path: path.join(shots, 'desktop-channel-settings-remembered.png') }); }
        await closeDialog(page);
        // Built-in Wi-Fi: turned on once (Mobile hotspot, the PC on Wi-Fi, 5 GHz not available), then checked on in every
        // language: status with clients and address, band fallback note, Wi-Fi tip, Public-network note and the Wi-Fi QR.
        await page.click('#hotspot-open');
        await page.waitForSelector('#hotspot-dialog');
        if (!(await page.$('#hotspot-qr'))) {
          assert.equal(await page.getAttribute('#hotspot-password', 'type'), 'password');
          assert.deepEqual(await page.evaluate(hotspotFailures), [], `${size.width}x${size.height}/${language}/hotspot-off`);
          assert.equal(await page.getAttribute('#hotspot-mode', 'data-mode'), 'internet');
          assert.equal(await page.getAttribute('#hotspot-band-5', 'aria-checked'), 'true');
          await page.waitForSelector('#hotspot-wifi-tip');
          await page.click('#hotspot-switch');
          await page.waitForSelector('#hotspot-qr');
          assert.deepEqual(await page.evaluate(() => window.qa.hotspotStarts.at(-1)), [null, 'KaraokeLink-7F3A', 'mt7k2xqp9d', '5ghz']);
        }
        await page.waitForSelector('#hotspot-firewall');
        await page.waitForSelector('#hotspot-wifi-tip');
        assert.equal(await page.getAttribute('#hotspot-band-note', 'data-note'), 'hotspotBandFallback');
        assert.equal(await page.getAttribute('#hotspot-qr', 'data-qr'), 'WIFI:T:WPA;S:KaraokeLink-7F3A;P:mt7k2xqp9d;;');
        assert.match(await page.textContent('#hotspot-status'), /192\.168\.137\.1/);
        if ((await page.getAttribute('#hotspot-password', 'type')) === 'password') await page.click('#hotspot-reveal');
        assert.equal(await page.getAttribute('#hotspot-password', 'type'), 'text');
        {
          const failures = await page.evaluate(hotspotFailures);
          const name = `${size.width}x${size.height}/${language}/hotspot`;
          if (failures.length) await page.screenshot({ path: path.join(shots, 'desktop-hotspot-fail.png') });
          assert.deepEqual(failures, [], name);
          cases++;
        }
        if (size.width === 900) { await page.mouse.move(0, 0); await page.waitForTimeout(150); await page.screenshot({ path: path.join(shots, `desktop-hotspot-900-${language}.png`) }); }
        await closeDialog(page);
      }
      // Built-in Wi-Fi errors, with their fallback buttons; the layout holds in Thai and German:
      // no internet to share after all -> Wi-Fi Direct; Wi-Fi Direct never came up -> Windows Mobile hotspot.
      for (const language of ['th', 'de']) {
        await page.selectOption('#language', language);
        await page.click('#hotspot-open');
        await page.waitForSelector('#hotspot-dialog');
        if (await page.$('#hotspot-qr')) { await page.click('#hotspot-switch'); await page.waitForSelector('#hotspot-qr-placeholder'); }
        for (const [error, button, mode] of [['NO_INTERNET_PROFILE|', '#hotspot-use-local', 'local'], ['HOTSPOT_UNSUPPORTED|wifi-direct', '#hotspot-use-hotspot', 'internet']]) {
          await page.evaluate((code) => { window.qa.hotspotError = code; }, error);
          await page.click('#hotspot-switch');
          await page.waitForSelector(button);
          const failures = await page.evaluate(hotspotFailures);
          if (failures.length) await page.screenshot({ path: path.join(shots, 'desktop-hotspot-fail.png') });
          assert.deepEqual(failures, [], `${size.width}x${size.height}/${language}/hotspot-error-${mode}`);
          if (size.width === 900 && mode === 'local') { await page.mouse.move(0, 0); await page.screenshot({ path: path.join(shots, `desktop-hotspot-error-900-${language}.png`) }); }
          await page.evaluate(() => { window.qa.hotspotError = null; });
          await page.click(button);
          await page.waitForSelector('#hotspot-qr');
          assert.equal(await page.evaluate(() => window.qa.hotspotStarts.at(-1)[0]), mode);
          assert.equal(await page.getAttribute('#hotspot-mode', 'data-mode'), mode);
          if (mode === 'local') {
            await page.click('#hotspot-switch');
            await page.waitForSelector('#hotspot-qr-placeholder');
          }
        }
        // Left on as the Mobile hotspot for the next case.
        await closeDialog(page);
      }
      await page.selectOption('#language', 'th');
      await page.mouse.move(0, 0); await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(shots, `desktop-dashboard-${size.width}.png`) });
      await page.selectOption('#language', 'en');
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(shots, `desktop-dashboard-${size.width}-en.png`) });
    }
    assert.deepEqual(await page.evaluate(() => window.qa.mute), Array.from({ length: 2 * languages.length }, (_, index) => index % 2 === 0));
    // Title bar buttons (mouse and keyboard); maximize turns into restore; × → Hide to tray instead.
    await page.evaluate(() => { window.qa.windowCalls = []; });
    await page.click('#window-minimize');
    await page.click('#window-tray');
    await page.click('#window-maximize');
    await page.waitForFunction(() => document.getElementById('window-maximize').getAttribute('aria-label') === 'Restore');
    await page.focus('#window-maximize'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('window-maximize').getAttribute('aria-label') === 'Maximize');
    assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).boxShadow !== 'none'), true, 'focus ring on caption buttons');
    await page.click('#window-close');
    await page.click('#quit-hide');
    await page.waitForSelector('#quit-dialog', { state: 'detached' });
    await page.click('#window-close');
    await page.click('#quit-confirm');
    assert.deepEqual(await page.evaluate(() => window.qa.windowCalls), ['minimize_window', 'hide_to_tray', 'toggle_maximize', 'toggle_maximize', 'hide_to_tray', 'quit_app']);
    // While a dialog is open the title bar still works and does not close it.
    await page.click('#help-open'); await page.waitForSelector('[role=dialog]');
    await page.click('#window-minimize');
    assert.ok(await page.$('[role=dialog]'), 'title bar click keeps the dialog');
    await closeDialog(page);
    // A desktop app: no text selection by dragging or image drag, except values people copy;
    // the browser context menu only on editable fields (and selected text).
    assert.deepEqual(await page.evaluate(() => ['body', '#window-title', '[data-slot=app-header] h1', '#addresses', '#app-version', '#message'].map((selector) => getComputedStyle(document.querySelector(selector)).userSelect)),
      ['none', 'none', 'none', 'text', 'text', 'text']);
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('web-qr')).webkitUserDrag), 'none');
    assert.equal(await page.getAttribute('#web-qr', 'draggable'), 'false');
    {
      // Dragging across the dashboard (from a channel name over the cards, the header and the title) selects nothing.
      const point = (selector) => page.$eval(selector, (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      await page.mouse.move(...await point('#channel-1 [data-slot=channel-name]')); await page.mouse.down();
      await page.mouse.move(...await point('#channel-8 [data-slot=channel-name]'), { steps: 5 });
      await page.mouse.move(...await point('[data-section=host] h2'), { steps: 5 });
      await page.mouse.up();
      assert.equal(await page.evaluate(() => getSelection().toString()), '', 'dragging selects nothing');
    }
    assert.deepEqual(await page.evaluate(() => ['[data-section=mixer]', '#output-device'].map((selector) => {
      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      document.querySelector(selector).dispatchEvent(event);
      return event.defaultPrevented;
    })), [true, true]);
    // Channel strip controls: mute button and keyboard on the gain slider.
    await page.click('#channel-1 [data-slot=channel-mute]');
    await page.waitForSelector('#channel-1[data-muted=true]');
    await page.focus('#channel-3 [role=slider]'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.querySelector('#channel-3 [data-slot=channel-gain-value]').textContent === '82%');
    await page.focus('#master-gain'); await page.keyboard.press('ArrowLeft');
    assert.deepEqual(await page.evaluate(() => window.qa.channelMuted), [[1, true]]);
    // Shared mute states on the cards: the phone's own mute, this PC's mute of a sharing phone,
    // and an older phone muted here only (with the explanation as a tooltip).
    assert.equal(await page.getAttribute('#channel-7', 'data-muted-by'), 'sender');
    assert.ok(Boolean(await page.$('#channel-7 [data-slot=channel-mic-off]')));
    assert.equal(await page.getAttribute('#channel-1', 'data-muted-by'), 'main');
    assert.ok(Boolean(await page.$('#channel-4 [data-slot=channel-muted][data-local=true][title]')));
    assert.ok(await page.$('#channel-1 [data-slot=channel-muted]') && !(await page.$('#channel-1 [data-slot=channel-muted][data-local=true]')), 'a sharing phone muted here is not "here only"');
    // The same button lifts the phone's own mute.
    await page.click('#channel-7 [data-slot=channel-mute]');
    await page.waitForSelector('#channel-7:not([data-muted])');
    assert.deepEqual(await page.evaluate(() => window.qa.channelMuted), [[1, true], [7, false]]);
    assert.deepEqual(await page.evaluate(() => window.qa.channelGain), [[3, 0.81], [3, 0.82]]);
    await page.waitForFunction(() => window.qa.gain.length === 1);
    assert.deepEqual(await page.evaluate(() => window.qa.gain), [0.99]);
    // Channel settings controls: debounced tone/reverb, vocal removal, rename, reset, forget with confirmation.
    await openChannelSettings(page, 3);
    await page.focus('#channel-bass');
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => window.qa.eq.length > 0);
    await page.waitForTimeout(300);
    assert.deepEqual(await page.evaluate(() => window.qa.eq), [[3, 7, -2]], 'one debounced EQ command');
    assert.equal(await page.textContent('#channel-bass-value'), '+7 dB');
    await page.focus('#channel-reverb'); await page.keyboard.press('End');
    await page.waitForFunction(() => window.qa.reverb.length === 1);
    assert.deepEqual(await page.evaluate(() => window.qa.reverb), [[3, 1]]);
    // Key stepper: debounced commands; the card badge follows.
    await page.click('#channel-key-up'); await page.click('#channel-key-up');
    await page.waitForFunction(() => window.qa.pitch.length > 0 && window.qa.pitch.at(-1)[1] === 4);
    assert.equal(await page.textContent('#channel-key-value'), '+4');
    await page.waitForFunction(() => document.querySelector('#channel-3 [data-slot=channel-key]').textContent === '♯+4');
    await page.mouse.move(0, 0); await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(shots, 'desktop-channel-settings-key.png') });
    await showChannelTab(page, 'helpers');
    await page.click('#channel-vocal-removal');
    await page.waitForFunction(() => window.qa.vocal.length === 1);
    // Buffer: Low latency on the music channel; the card's ≈ms follows on the next poll.
    await showChannelTab(page, 'device');
    await page.click('#channel-buffer-low');
    await page.waitForFunction(() => window.qa.buffer.length === 1);
    assert.deepEqual(await page.evaluate(() => window.qa.buffer), [[3, 'low']]);
    assert.equal(await page.getAttribute('#channel-buffer-low', 'aria-checked'), 'true');
    await page.waitForFunction(() => document.querySelector('#channel-3 [data-slot=channel-buffer]').dataset.mode === 'low');
    await page.waitForFunction(() => document.querySelector('#channel-3 [data-slot=channel-buffer]').textContent === '≈15 ms');
    await page.focus('#channel-buffer-low'); await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => window.qa.buffer.length === 2);
    assert.deepEqual(await page.evaluate(() => window.qa.buffer.at(-1)), [3, 'stable']);
    await page.waitForFunction(() => document.querySelector('#channel-3 [data-slot=channel-buffer]').textContent === '≈80 ms');
    await page.mouse.move(0, 0); await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(shots, 'desktop-channel-settings-buffer.png') });
    await showChannelTab(page, 'sound');
    await page.click('#channel-key-reset');
    await page.waitForFunction(() => window.qa.pitch.at(-1)[1] === 0);
    await page.waitForSelector('#channel-3 [data-slot=channel-key]', { state: 'detached' });
    assert.deepEqual(await page.evaluate(() => window.qa.vocal), [[3, false]]);
    await showChannelTab(page, 'device');
    await page.click('#channel-name-default');
    await page.waitForFunction(() => window.qa.names.length === 1);
    await closeDialog(page);
    await openChannelSettings(page, 4, 'helpers');
    await page.click('#channel-feedback');
    await page.waitForFunction(() => window.qa.feedback.length === 1);
    assert.equal(await page.getAttribute('#channel-feedback', 'aria-checked'), 'false');
    await page.click('#channel-autolevel-medium');
    await page.waitForFunction(() => window.qa.autoLevel.length === 1);
    await page.focus('#channel-autolevel-medium'); await page.keyboard.press('ArrowLeft');
    await page.waitForFunction(() => window.qa.autoLevel.length === 2);
    assert.deepEqual(await page.evaluate(() => [window.qa.feedback, window.qa.autoLevel]), [[[4, false]], [[4, 'medium'], [4, 'light']]]);
    await page.click('#channel-autolevel-off');
    await page.waitForFunction(() => window.qa.autoLevel.length === 3);
    assert.equal(await page.getAttribute('#channel-autolevel-off', 'aria-checked'), 'true');
    assert.deepEqual(await page.evaluate(channelSettingsFailures), [], 'feedback off, auto level off');
    await page.mouse.move(0, 0); await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(shots, 'desktop-channel-settings-voice.png') });
    await showChannelTab(page, 'device');
    await page.fill('#channel-name', '  Lead   singer ');
    await page.press('#channel-name', 'Enter');
    await page.waitForFunction(() => window.qa.names.length === 2);
    assert.deepEqual(await page.evaluate(() => window.qa.names), [[3, null], [4, 'Lead singer']]);
    await page.waitForFunction(() => document.querySelector('#channel-4 [data-slot=channel-name]').textContent === 'Lead singer');
    await page.click('#channel-reset');
    await page.waitForFunction(() => window.qa.resets.length === 1);
    // Reset: feedback suppression on and auto level light again.
    await showChannelTab(page, 'helpers');
    await page.waitForFunction(() => document.getElementById('channel-feedback').getAttribute('aria-checked') === 'true');
    await page.waitForFunction(() => document.getElementById('channel-autolevel-light').getAttribute('aria-checked') === 'true');
    await closeDialog(page);
    await openChannelSettings(page, 1, 'device');
    await page.click('#channel-forget');
    await page.waitForSelector('#channel-forget-confirm');
    assert.deepEqual(await page.evaluate(() => window.qa.forgotten), []);
    await page.screenshot({ path: path.join(shots, 'desktop-channel-settings-forget.png') });
    await page.click('#channel-forget-yes');
    await page.waitForFunction(() => window.qa.forgotten.length === 1);
    assert.deepEqual(await page.evaluate(() => window.qa.forgotten), ['a1b2c3d4e5f6']);
    await closeDialog(page);
    await page.mouse.move(0, 0); await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shots, 'desktop-dashboard.png') });
    await page.click('#master-sound'); await page.waitForSelector('#muted-badge'); await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shots, 'desktop-dashboard-muted.png') });
    // Host switch: On -> stop (stays stopped across polls), Enter -> start; mute is untouched.
    await page.click('#host-switch');
    await page.waitForFunction(() => document.getElementById('host-switch').getAttribute('aria-checked') === 'false');
    await page.waitForTimeout(1600);
    assert.equal(await page.getAttribute('#host-switch', 'aria-checked'), 'false');
    // Slot 2's last sender is still blocked (cooldowns outlive a host stop).
    assert.equal(await page.$$eval('[data-slot=channel][data-state=empty]', (list) => list.length), 7);
    assert.equal(await page.$$eval('[data-slot=channel][data-state=blocked]', (list) => list.length), 1);
    assert.equal(await page.isDisabled('#record'), true, 'Record is disabled while receiving is off');
    await page.screenshot({ path: path.join(shots, 'desktop-dashboard-stopped.png') });
    await page.focus('#host-switch'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('host-switch').getAttribute('aria-checked') === 'true');
    assert.deepEqual(await page.evaluate(() => window.qa.host), ['stop_host', 'start_host']);
    assert.equal(await page.getAttribute('#master-sound', 'aria-checked'), 'false');
    await page.click('#master-sound'); await page.waitForSelector('#muted-badge', { state: 'detached' });
    // Record -> Stop -> Open folder.
    const starts = await page.evaluate(() => window.qa.recordStarts);
    await page.click('#record');
    await page.waitForSelector('#record-elapsed');
    await page.evaluate(() => { window.qa.recording.seconds = 83; });
    await page.waitForFunction(() => document.getElementById('record-elapsed').textContent === '01:23');
    await page.mouse.move(0, 0); await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(shots, 'desktop-recording.png') });
    await page.click('#record-stop');
    await page.waitForSelector('#recording-notice[data-kind=saved]');
    await page.click('#recording-open-folder');
    await page.waitForFunction(() => window.qa.openFolder === 1);
    assert.equal(await page.evaluate(() => window.qa.recordStarts), starts + 1);
    await page.mouse.move(0, 0); await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(shots, 'desktop-recording-saved.png') });
    await page.click('#recording-notice-close');
    await page.click('#help-open'); await page.click('[data-tab=about]'); await page.click('#link-releases');
    assert.deepEqual(await page.evaluate(() => window.qa.links), ['releases']);
    await page.click('#link-support');
    assert.deepEqual(await page.evaluate(() => window.qa.links), ['releases', 'support']);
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
    // Sarabun: bundled (font-src 'self'), Thai block only, first in the font stack of every UI language
    // (Japanese/Korean/Arabic have their own stacks), loaded in the three weights the UI uses.
    for (const language of ['en', 'ja', 'ko', 'th', 'ar']) {
      await page.selectOption('#language', language);
      await page.waitForFunction((language) => document.documentElement.lang === language, language);
      await page.evaluate(() => document.fonts.ready);
      assert.match(await page.evaluate(() => getComputedStyle(document.body).fontFamily), /^"?Sarabun"?,/, `${language}: Sarabun first`);
      // Arabic: Segoe UI right after Sarabun (it has the Arabic glyphs), no CJK or Thai UI font before it.
      if (language === 'ar') assert.match(await page.evaluate(() => getComputedStyle(document.body).fontFamily), /^"?Sarabun"?, "?Segoe UI"?,/, 'ar: Segoe UI for Arabic');
      assert.equal(await page.evaluate(() => document.fonts.check('16px Sarabun', 'ก') && document.fonts.check('600 16px Sarabun', 'ไทย')), true, `${language}: Sarabun loaded for Thai`);
    }
    assert.deepEqual(await page.evaluate(() => [...document.fonts].filter((face) => face.family.replace(/"/g, '') === 'Sarabun')
      .map((face) => `${face.weight} ${face.unicodeRange} ${face.status}`).sort()), ['400 U+E00-E7F loaded', '500 U+E00-E7F loaded', '600 U+E00-E7F loaded']);
    assert.deepEqual(await page.evaluate(() => [...new Set(performance.getEntriesByType('resource').map((entry) => entry.name).filter((name) => /\.(woff2?|ttf|otf)(\?|$)/.test(name))
      .map((name) => (new URL(name).origin === location.origin ? '' : 'REMOTE ') + new URL(name).pathname.replace(/^.*\/assets\/(sarabun-thai-[a-z]+)-[\w-]+\.woff2$/, '$1')))].sort()),
      ['sarabun-thai-medium', 'sarabun-thai-regular', 'sarabun-thai-semibold'], 'Sarabun served from the bundle');
    await page.selectOption('#language', 'en');
    {
      // Disconnect ▸ Block 30 s from the card's menu: the slot is free at once and shows the countdown
      // with Allow back now; then the sender comes back.
      await page.click('#channel-8 [data-slot=channel-name]', { button: 'right' });
      await page.hover('[data-slot=channel-menu] [data-action=disconnect]');
      await page.click('[data-slot=channel-menu-disconnect] [data-action=disconnect-30]');
      await page.waitForSelector('#channel-8[data-state=blocked]');
      assert.deepEqual(await page.evaluate(() => window.qa.disconnects), [[8, 30]]);
      assert.equal(await page.textContent('#channel-8 [role=timer]'), 'Blocked 30 s');
      assert.equal(await page.textContent('#count'), '7 / 8');
      await page.mouse.move(0, 0); await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(shots, 'desktop-channel-blocked.png') });
      await page.click('#channel-8 [data-action=allow-back]');
      await page.waitForSelector('#channel-8[data-state=empty]');
      assert.deepEqual(await page.evaluate(() => window.qa.allowed), [10]);
      await page.evaluate(() => window.qa.restore());
      await page.waitForSelector('#channel-8[data-state=connected]');
      // Keyboard: Shift+F10 on a control inside a card opens the same menu; arrows and Enter use it.
      await page.focus('#channel-1 [data-slot=channel-mute]');
      await page.keyboard.press('Shift+F10');
      await page.waitForSelector('[data-slot=channel-menu]');
      assert.match(await page.getAttribute('[data-slot=channel-menu]', 'aria-label'), /Galaxy A54/);
      await page.keyboard.press('Escape');
      await page.waitForSelector('[role=menu]', { state: 'detached' });
      // Ban from Channel settings, then unban from the card's menu.
      await openChannelSettings(page, 1, 'device');
      await page.click('#channel-ban');
      await page.waitForSelector('#channel-unban');
      assert.ok(await page.$('#channel-1[data-banned=true]'));
      await closeDialog(page);
      await page.click('#channel-1 [data-slot=channel-name]', { button: 'right' });
      await page.click('[data-slot=channel-menu] [data-action=unban]');
      await page.waitForFunction(() => !document.querySelector('#channel-1[data-banned]'));
      assert.deepEqual(await page.evaluate(() => window.qa.bans), [['a1b2c3d4e5f6', true], ['a1b2c3d4e5f6', false]]);
    }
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
    console.log(`PASS: ${cases} desktop language/layout cases (${languages.length} languages x 1100x752 and 900x632 windows with the title bar, normal, muted, recording and the built-in Wi-Fi dialog; title bar drag regions, the quit confirmation and the reading direction in every case) with 8 mixer channels and the update banner under the Tauri CSP, channel settings (microphone, stereo music, unnamed; pop filter, feedback suppression with its status, auto level; disconnect and ban), the channel context menu with its Disconnect submenu, the Banned badge, the blocked-device row and remembered devices dialogs in every case, disconnect with a block / Allow back now / ban and unban (mouse and Shift+F10), "Stopping feedback" card badges, latency measurement, key change, recording (Record/Stop/saved notice/Open folder), About/manual/history and update dialogs, update download progress, Host/master/channel controls (mouse and keyboard), Arabic right to left (mirrored layout, title bar with the window buttons on the left, level meters, sliders with their arrow keys, switches, channel and Disconnect menus with Shift+F10, left-to-right numbers, Western digits, English history notes left to right, Segoe UI for Arabic text), the title bar buttons (minimize, hide to tray, maximize/restore, quit with Hide to tray/Quit), no text selection or context menu outside copyable values, and the startup-error fallback`);
  } finally {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
