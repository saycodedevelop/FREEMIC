import fs from 'node:fs';
import path from 'node:path';
import type { HostStatus, HotspotStatus, IpcChannel, PeerInfo, RememberedDevice, UpdateEvent, UpdateInfo } from '@/tauri';

export const realChangelog = fs.readFileSync(path.resolve(__dirname, '../../../CHANGELOG.md'), 'utf8');

export interface Call { command: string; args?: Record<string, unknown> }

/** Eight channels per docs/MIXER.md: microphones and music, Android and browser. */
export function eightPeers(): PeerInfo[] {
  return [
    { slot: 1, kind: 'mic', transport: 'android', address: '192.168.1.21', level: 0.4, bufferMs: 15, gain: 1, muted: false },
    { slot: 2, kind: 'mic', transport: 'browser', address: '', level: 0.7, bufferMs: 45, gain: 1, muted: false },
    { slot: 3, kind: 'music', transport: 'android', address: '192.168.1.23', level: 0.6, bufferMs: 20, gain: 0.8, muted: false, stereo: true },
    { slot: 4, kind: 'mic', transport: 'android', address: '192.168.1.24', level: 0.2, bufferMs: 60, gain: 1.5, muted: true },
    { slot: 5, kind: 'mic', transport: 'browser', address: '', level: 0.5, bufferMs: 15, gain: 1, muted: false },
    { slot: 6, kind: 'music', transport: 'android', address: '192.168.100.226', level: 0.9, bufferMs: 25, gain: 2, muted: false },
    { slot: 7, kind: 'mic', transport: 'android', address: '192.168.1.27', level: 0.1, bufferMs: 0, gain: 0, muted: false },
    { slot: 8, kind: 'music', transport: 'android', address: '10.0.0.8', level: 0.3, bufferMs: 30, gain: 1, muted: false },
  ];
}

export interface HostOptions {
  running?: boolean;
  peers?: PeerInfo[];
  startError?: string | null;
  info?: Record<string, unknown>;
  changelog?: string;
  status?: Partial<HostStatus>;
  /** Newer release returned by check_update; omitted or null means up to date. */
  update?: Partial<UpdateInfo> | null;
  remembered?: RememberedDevice[];
  /** Built-in Wi-Fi status before any command (defaults: off, remembered settings, wired internet). */
  hotspot?: Partial<HotspotStatus>;
}

/** The PC's Wi-Fi QR text (src-tauri/src/hotspot.rs wifi_qr). */
export function wifiQr(ssid: string, password: string) {
  const escape = (value: string) => value.replace(/[\\;,:"]/g, (c) => `\\${c}`);
  return `WIFI:T:WPA;S:${escape(ssid)};P:${escape(password)};;`;
}

/** 0.6 channels: named, custom-named and unnamed senders, stereo and mono music. */
export function namedPeers(): PeerInfo[] {
  return [
    { slot: 1, kind: 'mic', transport: 'android', address: '192.168.1.21', level: 0.3, bufferMs: 15, gain: 1, muted: false, name: 'Galaxy A54', customName: false, deviceId: 'a1b2c3d4e5f6', bass: 0, treble: 0, reverb: 0, vocalRemoval: false },
    { slot: 2, kind: 'music', transport: 'android', address: '192.168.1.22', level: 0.5, bufferMs: 20, gain: 1, muted: false, stereo: true, name: 'Karaoke tablet', customName: true, deviceId: 'b2c3d4e5f6a1', bass: 4, treble: -2, reverb: 0.25, vocalRemoval: true },
    { slot: 3, kind: 'music', transport: 'android', address: '192.168.1.23', level: 0.5, bufferMs: 20, gain: 1, muted: false, stereo: false, name: 'Pixel', deviceId: 'c3d4e5f6a1b2', vocalRemoval: true },
    { slot: 4, kind: 'mic', transport: 'browser', address: '', level: 0.2, bufferMs: 40, gain: 1, muted: false },
  ];
}

/** Stand-in for window.__TAURI__.core.Channel. */
class MockChannel { onmessage: (message: unknown) => void = () => {}; }

/** In-memory stand-in for the Rust commands, recording every invoke. */
export function installHost(options: HostOptions = {}) {
  const calls: Call[] = [];
  const control = {
    rejectRoute: false, rejectMute: false, startError: options.startError ?? null, rejectChannel: null as string | null,
    update: options.update ?? null,
    checkError: null as string | null,
    installError: null as string | null,
    /** The pending install_update: send progress events, then finish() or fail(). */
    install: null as null | { send: (event: UpdateEvent) => void; finish: () => void; fail: (error: string) => void },
    /** Error thrown by every 0.6 channel command (EQ, reverb, vocal removal, name, reset, forget, latency). */
    rejectSettings: null as string | null,
    remembered: structuredClone(options.remembered ?? []) as RememberedDevice[],
    /** Error thrown by set_channel_pitch (besides the NOT_MUSIC rule). */
    rejectPitch: null as string | null,
    /** Error thrown by set_channel_buffer. */
    rejectBuffer: null as string | null,
    /** Error thrown by start_recording / open_recordings_folder. */
    recordError: null as string | null,
    openFolderError: null as string | null,
    recordFile: 'KaraokeLink-20261201-210507.m4a',
    /** Built-in Wi-Fi: the PC's status, the next start's error and the firewall page opens. */
    hotspot: {
      state: 'off', mode: null, autoMode: 'local', ssid: 'KaraokeLink-1A2B', password: 'abcd2345', band: '5ghz', activeBand: null,
      clients: null, maxClients: null, address: null, internet: 'wired', publicNetwork: null, error: null, wifiQr: '', wifiQrSvg: '',
      ...options.hotspot,
    } as HotspotStatus,
    hotspotStartError: null as string | null,
    /** The Mobile hotspot cannot use 5 GHz here (falls back to 2.4 GHz). */
    hotspotNo5Ghz: false,
    /** Network category Windows gives the new Wi-Fi (true: Public). */
    hotspotPublic: false,
    firewallOpened: 0,
    /** Last cooldown id handed out by disconnect_channel. */
    nextCooldown: 0,
  };
  const state: HostStatus = {
    running: options.running ?? true,
    outputId: '',
    output: 'Default Speaker',
    addresses: ['192.168.1.20'],
    peers: options.peers ?? [
      { slot: 1, kind: 'mic', transport: 'android', address: '192.168.1.21', level: 0.3, bufferMs: 15, gain: 1, muted: false },
      { slot: 2, kind: 'music', transport: 'android', address: '192.168.1.22', level: 0.5, bufferMs: 20, gain: 1, muted: false },
    ],
    packets: 100,
    dropped: 0,
    recording: { state: 'idle', file: null, seconds: 0, error: null },
    ...options.status,
  };
  const invoke = async (command: string, args?: Record<string, unknown>) => {
    calls.push({ command, args });
    switch (command) {
      case 'host_status': return structuredClone(state);
      case 'desktop_info': return { version: '1.2.3', maxMicrophones: 8, micMuted: false, ...options.info };
      case 'changelog': return options.changelog ?? realChangelog;
      case 'list_outputs': return [{ id: '0:USB', name: 'USB', supported: true }, { id: '0:HDMI', name: 'HDMI', supported: false }];
      case 'select_output':
        if (control.rejectRoute) throw 'OUTPUT_MISSING|USB';
        state.outputId = args!.outputId as string; state.output = 'USB';
        return null;
      case 'start_host':
        if (control.startError) throw control.startError;
        state.running = true; state.outputId = args!.outputId as string;
        return null;
      case 'stop_host':
        state.running = false; state.peers = [];
        // The take ends normally and is saved when the host stops.
        if (state.recording?.state === 'recording') state.recording = { ...state.recording, state: 'idle' };
        return null;
      case 'set_channel_pitch': {
        if (control.rejectPitch) throw control.rejectPitch;
        const peer = state.peers!.find((value) => value.slot === args!.slot);
        const music = peer && peer.kind === 'music' && peer.transport !== 'browser';
        if (!music && args!.semitones !== 0) throw 'NOT_MUSIC|';
        if (peer) peer.pitch = args!.semitones as number;
        return null;
      }
      case 'set_channel_buffer': {
        if (control.rejectBuffer) throw control.rejectBuffer;
        const peer = state.peers!.find((value) => value.slot === args!.slot);
        if (!peer) throw 'Slot is empty';
        const mode = args!.mode as string;
        if (!['auto', 'low', 'stable'].includes(mode)) throw 'Buffer mode must be auto, low or stable';
        // Like the PC mixer: the reserve follows the mode (auto: microphones 15 ms, music 80 ms).
        peer.bufferMode = mode;
        peer.bufferMs = mode === 'stable' || (mode === 'auto' && peer.kind === 'music') ? 80 : 15;
        return null;
      }
      case 'set_channel_pop_filter': {
        if (!state.running) throw 'HOST_STOPPED|';
        const peer = state.peers!.find((value) => value.slot === args!.slot);
        // Like the PC: microphones only (an empty slot or a music channel is NOT_MIC).
        if (!peer || peer.kind === 'music') throw 'NOT_MIC|';
        peer.popFilter = args!.enabled as boolean;
        return null;
      }
      case 'set_channel_feedback': {
        if (!state.running) throw 'HOST_STOPPED|';
        const peer = state.peers!.find((value) => value.slot === args!.slot);
        if (!peer || peer.kind === 'music') throw 'NOT_MIC|';
        peer.feedback = args!.enabled as boolean;
        // Like the PC mixer: switched off, no notches stay in use.
        if (!peer.feedback) peer.feedbackActive = 0;
        return null;
      }
      case 'set_channel_autolevel': {
        // Like the PC: the mode is checked first, then the host and the slot.
        const mode = args!.mode as string;
        if (!['off', 'light', 'medium'].includes(mode)) throw 'Auto level must be off, light or medium';
        if (!state.running) throw 'HOST_STOPPED|';
        const peer = state.peers!.find((value) => value.slot === args!.slot);
        if (!peer || peer.kind === 'music') throw 'NOT_MIC|';
        peer.autoLevel = mode;
        return null;
      }
      case 'start_recording':
        if (!state.running) throw 'HOST_STOPPED|';
        if (control.recordError) throw control.recordError;
        if (state.recording?.state !== 'recording') state.recording = { state: 'recording', file: control.recordFile, seconds: 0, error: null };
        return state.recording.file;
      case 'stop_recording':
        if (state.recording?.state === 'recording') state.recording = { ...state.recording, state: 'idle' };
        return null;
      case 'open_recordings_folder':
        if (control.openFolderError) throw control.openFolderError;
        return null;
      case 'set_mic_muted': if (control.rejectMute) throw 'mixer unavailable'; return null;
      case 'set_channel_gain': {
        if (control.rejectChannel) throw control.rejectChannel;
        const peer = state.peers!.find((value) => value.slot === args!.slot);
        if (peer) peer.gain = args!.gain as number;
        return null;
      }
      case 'set_channel_muted': {
        if (control.rejectChannel) throw control.rejectChannel;
        const peer = state.peers!.find((value) => value.slot === args!.slot);
        if (peer) Object.assign(peer, { muted: args!.muted as boolean, mutedBySender: false });
        return null;
      }
      case 'cancel_latency':
        if (!state.running) throw 'HOST_STOPPED|';
        if (state.latency?.state === 'preparing' || state.latency?.state === 'measuring') state.latency = null;
        return null;
      case 'set_channel_duck': {
        if (control.rejectChannel) throw control.rejectChannel;
        const peer = state.peers!.find((value) => value.slot === args!.slot);
        if (!peer || peer.kind !== 'music') throw 'NOT_MUSIC|';
        peer.duck = args!.enabled as boolean;
        return null;
      }
      case 'set_channel_talkover': {
        if (control.rejectChannel) throw control.rejectChannel;
        const peer = state.peers!.find((value) => value.slot === args!.slot);
        if (!peer || peer.kind === 'music') throw 'NOT_MIC|';
        peer.talkover = args!.enabled as boolean;
        return null;
      }
      case 'set_channel_eq': case 'set_channel_reverb': case 'set_channel_echo': case 'set_channel_vocal_removal': case 'set_channel_name':
      case 'reset_channel': case 'measure_latency': {
        if (control.rejectSettings) throw control.rejectSettings;
        const peer = state.peers!.find((value) => value.slot === args!.slot);
        if (command === 'measure_latency') {
          if (!peer) throw 'CHANNEL_EMPTY|';
          if (state.latency?.state === 'preparing' || state.latency?.state === 'measuring') throw 'LATENCY_BUSY|';
          state.latency = { slot: args!.slot as number, state: 'preparing', ms: null, confidence: 0, reason: null, countdown: 5, progress: 0 };
          return null;
        }
        if (!peer) throw 'Slot is empty';
        if (command === 'set_channel_eq') Object.assign(peer, { bass: args!.bass, treble: args!.treble });
        if (command === 'set_channel_reverb') peer.reverb = args!.send as number;
        if (command === 'set_channel_echo') peer.echo = args!.send as number;
        if (command === 'set_channel_vocal_removal') {
          if (!peer.stereo && args!.enabled) throw 'NOT_STEREO|';
          peer.vocalRemoval = args!.enabled as boolean;
        }
        if (command === 'set_channel_name') Object.assign(peer, { name: (args!.name as string | null) ?? 'Sender name', customName: args!.name !== null });
        if (command === 'reset_channel') Object.assign(peer, { gain: 1, bass: 0, treble: 0, reverb: 0, echo: 0, vocalRemoval: false, pitch: 0, bufferMode: 'auto', customName: false, name: 'Sender name' },
          peer.kind === 'music' ? {} : { popFilter: true, feedback: true, autoLevel: 'light' });
        return null;
      }
      case 'forget_device': {
        if (control.rejectSettings) throw control.rejectSettings;
        const before = control.remembered.length;
        control.remembered = control.remembered.filter((device) => device.deviceId !== args!.deviceId);
        return control.remembered.length < before;
      }
      case 'remembered_devices': return structuredClone(control.remembered);
      case 'disconnect_channel': {
        // Like the PC: the sender is removed at once; a block lists a cooldown with its old slot.
        if (!state.running) throw 'HOST_STOPPED|';
        const seconds = args!.seconds as number;
        if (!Number.isInteger(seconds) || seconds < 0 || seconds > 3600) throw 'Block must be between 0 and 3600 seconds';
        const peer = state.peers!.find((value) => value.slot === args!.slot);
        if (!peer) throw 'CHANNEL_EMPTY|';
        state.peers = state.peers!.filter((value) => value !== peer);
        if (seconds > 0) {
          control.nextCooldown++;
          state.cooldowns = [...(state.cooldowns ?? []), { id: control.nextCooldown, name: peer.name ?? '', deviceId: peer.deviceId ?? '', address: peer.address ?? '', kind: peer.kind, transport: peer.transport, slot: peer.slot, seconds }];
        }
        return null;
      }
      case 'allow_back': {
        const before = state.cooldowns?.length ?? 0;
        state.cooldowns = (state.cooldowns ?? []).filter((entry) => entry.id !== args!.id);
        return state.cooldowns.length < before;
      }
      case 'set_device_banned': {
        const deviceId = args!.deviceId as string;
        if (!/^[0-9a-f]{12}$/i.test(deviceId)) throw 'NO_DEVICE|';
        const banned = args!.banned as boolean;
        for (const peer of state.peers ?? []) if (peer.deviceId === deviceId) peer.banned = banned;
        const known = control.remembered.find((device) => device.deviceId === deviceId);
        if (known) known.banned = banned;
        else if (banned) control.remembered.unshift({ deviceId, name: null, gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false, banned: true });
        return null;
      }
      case 'check_update':
        if (control.checkError) throw control.checkError;
        return control.update
          ? { available: true, currentVersion: '1.2.3', version: '1.3.0', notes: '- Faster mixer\n- New update banner', date: '2026-12-01', portable: false, ...control.update }
          : { available: false, currentVersion: '1.2.3', version: '', notes: '', date: '', portable: false };
      case 'install_update': {
        if (control.installError) throw control.installError;
        const events = args!.onEvent as IpcChannel<UpdateEvent>;
        return new Promise((resolve, reject) => {
          control.install = { send: (event) => events.onmessage(event), finish: () => resolve(null), fail: reject };
        });
      }
      case 'hotspot_status': return structuredClone(control.hotspot);
      case 'hotspot_start': {
        const { ssid, password, band, mode: forced } = args as { ssid: string; password: string; band: '5ghz' | '2.4ghz'; mode?: 'local' | 'internet' };
        // Like the PC: the Mobile hotspot when this PC's internet can be shared, unless a mode is forced.
        const mode = forced ?? control.hotspot.autoMode ?? 'local';
        const internet = mode === 'internet';
        Object.assign(control.hotspot, { ssid, password, band, mode });
        if (control.hotspotStartError) {
          Object.assign(control.hotspot, { state: 'error', error: control.hotspotStartError });
          throw control.hotspotStartError;
        }
        Object.assign(control.hotspot, {
          state: 'on', error: null, activeBand: internet ? (control.hotspotNo5Ghz ? '2.4ghz' : band) : 'auto',
          clients: internet ? 2 : null, maxClients: internet ? 8 : null, address: '192.168.137.1',
          publicNetwork: control.hotspotPublic, wifiQr: wifiQr(ssid, password),
          wifiQrSvg: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>',
        });
        return null;
      }
      case 'hotspot_stop':
        Object.assign(control.hotspot, { state: 'off', mode: null, activeBand: null, error: null, clients: null, maxClients: null, address: null, publicNetwork: null, wifiQr: '', wifiQrSvg: '' });
        return null;
      case 'hotspot_open_firewall': control.firewallOpened++; return null;
      case 'open_music': throw new Error('open_music was removed');
      default: return null;
    }
  };
  window.__TAURI__ = { core: { invoke, Channel: MockChannel } };
  const clipboard: string[] = [];
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => { clipboard.push(text); } } });
  return {
    calls, state, control, clipboard,
    commands: (name: string) => calls.filter((call) => call.command === name),
  };
}
