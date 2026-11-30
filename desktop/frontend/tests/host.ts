import fs from 'node:fs';
import path from 'node:path';
import type { HostStatus, IpcChannel, PeerInfo, UpdateEvent, UpdateInfo } from '@/tauri';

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
      case 'stop_host': state.running = false; state.peers = []; return null;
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
        if (peer) peer.muted = args!.muted as boolean;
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
