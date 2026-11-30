// Bridge to the Rust commands (withGlobalTauri). Kept tiny so tests can mock window.__TAURI__.

export interface OutputDevice { id: string; name: string; supported: boolean }

/** One mixer channel (docs/MIXER.md PeerInfo). */
export interface PeerInfo {
  slot: number;
  kind: 'mic' | 'music' | string;
  transport?: 'android' | 'browser' | string;
  address?: string;
  level?: number;
  bufferMs?: number;
  gain?: number;
  muted?: boolean;
  /** Music channel that negotiated stereo (984-byte packets). */
  stereo?: boolean;
}

export interface HostStatus {
  running: boolean;
  addresses?: string[];
  microphones?: string[];
  peers?: PeerInfo[];
  output?: string;
  outputId?: string | null;
  outputBufferMs?: number;
  packets?: number;
  dropped?: number;
  uptimeMs?: number;
  webState?: string;
  webUrl?: string;
  webQrSvg?: string;
  webRelay?: string;
  webError?: string;
  warning?: string;
  error?: string;
}

export interface DesktopInfo { version?: string; maxMicrophones?: number; micMuted?: boolean; gain?: number }

/** Result of the `check_update` command (src-tauri/src/update.rs UpdateInfo). */
export interface UpdateInfo { available: boolean; currentVersion: string; version: string; notes: string; date: string; portable: boolean }
/** Progress messages of `install_update` (src-tauri/src/update.rs UpdateEvent). */
export type UpdateEvent = { event: 'progress'; downloaded: number; total?: number | null } | { event: 'installing' };

/** Tauri IPC channel: the Rust side streams messages to `onmessage`. */
export interface IpcChannel<T> { onmessage: (message: T) => void }
type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;
declare global {
  interface Window { __TAURI__?: { core?: { invoke?: Invoke; Channel?: new () => IpcChannel<unknown> } } }
}

export function channel<T>(onmessage: (message: T) => void): IpcChannel<T> {
  const Channel = window.__TAURI__?.core?.Channel;
  if (!Channel) throw new Error('Tauri bridge unavailable');
  const result = new Channel() as IpcChannel<T>;
  result.onmessage = onmessage;
  return result;
}

export function invoke<T = unknown>(command: string, args?: Record<string, unknown>): Promise<T> {
  const call = window.__TAURI__?.core?.invoke;
  if (!call) return Promise.reject(new Error('Tauri bridge unavailable'));
  return call(command, args) as Promise<T>;
}

/** A normalized mixer channel. */
export interface Channel { slot: number; kind: 'mic' | 'music'; transport: 'android' | 'browser'; address: string; level: number; bufferMs: number; gain: number; muted: boolean; stereo: boolean }

export function channels(status: HostStatus): Channel[] {
  return (status.peers ?? []).map((peer) => ({
    slot: peer.slot,
    kind: peer.kind === 'music' ? 'music' : 'mic',
    transport: peer.transport === 'browser' ? 'browser' : 'android',
    address: peer.address || '',
    level: Math.max(0, Math.min(1, Number(peer.level) || 0)),
    bufferMs: Number(peer.bufferMs) || 0,
    gain: Number.isFinite(peer.gain) ? Math.max(0, Math.min(2, Number(peer.gain))) : 1,
    muted: peer.muted === true,
    stereo: peer.stereo === true,
  }));
}
