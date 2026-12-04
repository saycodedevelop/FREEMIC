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
  /** `muted` because the phone or web mic muted itself ("Mic off"). */
  mutedBySender?: boolean;
  /** The sender shows and changes this channel's mute, volume, bass/treble, reverb and echo (STATE / SET);
   *  false for older senders and music: the controls stay on this PC only. */
  synced?: boolean;
  /** Music channel that negotiated stereo (984-byte packets). */
  stereo?: boolean;
  /** Custom name (set_channel_name), else the name the sender announced, else "". */
  name?: string;
  /** True when `name` is a custom name. */
  customName?: boolean;
  /** Short device key (12 hex) once the sender sent HELLO, else "". Key for forget_device. */
  deviceId?: string;
  /** Bass / treble in dB, -12..12 (set_channel_eq). */
  bass?: number;
  treble?: number;
  /** Reverb send 0..1 (set_channel_reverb). */
  reverb?: number;
  /** Karaoke echo send 0..1 (set_channel_echo; absent from 0.7 hosts = 0). */
  echo?: number;
  /** Vocal removal active (stereo channels only; set_channel_vocal_removal). */
  vocalRemoval?: boolean;
  /** Key change in semitones, -6..6 (music channels only; set_channel_pitch). */
  pitch?: number;
  /** Playout buffer mode (set_channel_buffer); bufferMs shows its effect. */
  bufferMode?: BufferMode | string;
  /** Pop & wind filter on (microphone channels; always false for music; set_channel_pop_filter). */
  popFilter?: boolean;
  /** Feedback suppression on (microphone channels; always false for music; set_channel_feedback). */
  feedback?: boolean;
  /** Feedback notches in use right now, 0..8 (stays above 0 for a while after a howl; 0 for music). */
  feedbackActive?: number;
  /** Auto level (microphone channels; always "off" for music; set_channel_autolevel). */
  autoLevel?: AutoLevel | string;
  /** The sender's device is banned (set_device_banned): connected, never played (0.8). */
  banned?: boolean;
  /** "Lower under voices" (music channels; always false for microphones; set_channel_duck, 0.8). */
  duck?: boolean;
  /** The MC's microphone (talk-over: every music channel goes down while it talks; always false for music; set_channel_talkover, 0.8.8). */
  talkover?: boolean;
  /** Format of the channel's audio right now: "pcm", "opus" (0.8.3) or "" before its first packet. */
  codec?: string;
  /** Signal light (0.8.4): "good", "fair" or "poor" from the channel's dropouts in the last 10 s. */
  signal?: string;
  /** Main cause of a "fair" or "poor" light (0.8.5): "wifi-lost", "wifi-late", "phone", "weak-wifi" or "". */
  signalCause?: string;
  /** The last 10 s (0.8.5): dropouts, packets lost / recovered / late, blocks the phone paused, its Wi-Fi (dBm). */
  link?: { dropouts?: number; lost?: number; recovered?: number; late?: number; paused?: number; rssi?: number | null };
  /** The audio is encrypted on the network (0.9.1): always for browser channels; Android ones once their packets arrive encrypted. */
  encrypted?: boolean;
}

/** Signal light of a channel (0.8.4). */
export type Signal = 'good' | 'fair' | 'poor';
export function signal(value: unknown): Signal { return value === 'fair' || value === 'poor' ? value : 'good'; }
/** Main cause of a yellow or red light (0.8.5); '' while green or when nothing explains it. */
export type SignalCause = '' | 'wifi-lost' | 'wifi-late' | 'phone' | 'weak-wifi';
const SIGNAL_CAUSES: readonly SignalCause[] = ['wifi-lost', 'wifi-late', 'phone', 'weak-wifi'];
export function signalCause(value: unknown): SignalCause { return SIGNAL_CAUSES.find((cause) => cause === value) ?? ''; }
/** What happened in the last 10 s (0.8.5). */
export interface LinkStats { dropouts: number; lost: number; recovered: number; late: number; paused: number; rssi: number | null }
const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0);
export function linkStats(value: PeerInfo['link']): LinkStats {
  const rssi = value?.rssi;
  return {
    dropouts: count(value?.dropouts), lost: count(value?.lost), recovered: count(value?.recovered), late: count(value?.late), paused: count(value?.paused),
    rssi: typeof rssi === 'number' && Number.isFinite(rssi) && rssi < 0 && rssi > -127 ? Math.round(rssi) : null,
  };
}

/** Audio transport (set_transport, 0.8.3): Auto, Lowest latency (PCM) or Save Wi-Fi (Opus). */
export type TransportMode = 'auto' | 'low' | 'save';
export const TRANSPORT_MODES: readonly TransportMode[] = ['auto', 'low', 'save'];
export function transportMode(value: unknown): TransportMode { return value === 'low' || value === 'save' ? value : 'auto'; }
/** Opus quality of music channels. */
export type MusicQuality = 'standard' | 'high';
export const MUSIC_QUALITIES: readonly MusicQuality[] = ['standard', 'high'];
export function musicQuality(value: unknown): MusicQuality { return value === 'high' ? 'high' : 'standard'; }

/** Per-channel playout buffer: auto (microphones follow Low-latency mode, music is stable), low, stable. */
export type BufferMode = 'auto' | 'low' | 'stable';
export const BUFFER_MODES: readonly BufferMode[] = ['auto', 'low', 'stable'];
/** Unknown or missing values read as auto (older PCs, damaged data). */
export function bufferMode(value: unknown): BufferMode {
  return value === 'low' || value === 'stable' ? value : 'auto';
}

/** Auto level of a microphone: off, light (the default) or medium. */
export type AutoLevel = 'off' | 'light' | 'medium';
export const AUTO_LEVELS: readonly AutoLevel[] = ['off', 'light', 'medium'];
/** Unknown or missing values read as light (the default for microphones). */
export function autoLevel(value: unknown): AutoLevel {
  return value === 'off' || value === 'medium' ? value : 'light';
}
/** Most feedback notches a channel uses at once (kl::FeedbackSuppressor). */
export const FEEDBACK_NOTCHES = 8;

/** `host_status().latency` (measure_latency, docs/MIXER.md). */
export interface LatencyStatus {
  slot: number;
  /** preparing: 5 s countdown (bring the phone to the speaker); measuring: test sweeps play. */
  state: 'preparing' | 'measuring' | 'done' | 'failed' | string;
  /** Round trip in ms when done. */
  ms: number | null;
  /** 0..1 when done. */
  confidence: number;
  reason: 'quiet' | 'noisy' | 'silent' | 'channelGone' | 'timeout' | string | null;
  /** Whole seconds until the first sweep while preparing. */
  countdown?: number;
  /** 0..1 while measuring. */
  progress?: number;
  /** Agreeing sweeps (done) or sweeps heard (failed), out of 8. */
  detections?: number;
}

/** One entry of `remembered_devices`. */
export interface RememberedDevice { deviceId: string; name?: string | null; gain: number; bass: number; treble: number; reverb: number; echo?: number; vocalRemoval: boolean; pitch?: number;
  /** Buffer mode for when the device connects as a microphone / as music (absent = auto). */
  bufferModeMic?: BufferMode | string; bufferModeMusic?: BufferMode | string;
  /** Pop & wind filter of the device's microphone (absent = on). */
  popFilter?: boolean;
  /** Feedback suppression (absent = on) and auto level (absent or unknown = light) of the device's microphone. */
  feedback?: boolean; autoLevel?: AutoLevel | string;
  /** Banned on this PC (0.8; absent = not banned). */
  banned?: boolean;
  /** "Lower under voices" when the device sends music (0.8; absent = off). */
  duck?: boolean;
  /** The MC's microphone when the device is a microphone (talk-over, 0.8.8; absent = off). */
  talkover?: boolean }

/** Cooldown choices of "Disconnect" in seconds (0 = may rejoin at once). */
export const BLOCK_SECONDS: readonly number[] = [5, 10, 30, 60];
/** `host_status().cooldowns` entry: a device refused for a while after "Disconnect ▸ Block N s". */
export interface CooldownStatus { id: number; name?: string; deviceId?: string; address?: string; kind?: string; transport?: string; slot?: number; seconds: number }
export interface Cooldown { id: number; name: string; deviceId: string; address: string; kind: 'mic' | 'music'; transport: 'android' | 'browser'; slot: number; seconds: number }
/** Normalized `host_status().cooldowns`: running ones only (older PCs send none). */
export function cooldowns(status: HostStatus): Cooldown[] {
  const list = Array.isArray(status.cooldowns) ? status.cooldowns : [];
  return list.filter((c) => c && Number.isInteger(c.id) && typeof c.seconds === 'number' && c.seconds > 0).map((c) => ({
    id: c.id,
    name: typeof c.name === 'string' ? c.name.trim() : '',
    deviceId: typeof c.deviceId === 'string' ? c.deviceId : '',
    address: typeof c.address === 'string' ? c.address : '',
    kind: c.kind === 'music' ? 'music' : 'mic',
    transport: c.transport === 'browser' ? 'browser' : 'android',
    slot: Number.isInteger(c.slot) ? Number(c.slot) : 0,
    seconds: Math.ceil(c.seconds),
  }));
}

/** `host_status().recording` (start_recording, docs/MIXER.md). */
export interface RecordingStatus {
  state: 'idle' | 'recording' | 'error' | string;
  /** Current or last take's file name in the recordings folder. */
  file: string | null;
  /** Whole seconds recorded in the current or last take. */
  seconds: number;
  /** "DISK_FULL|" or "RECORDING_FAILED|<reason>" when state is "error". */
  error: string | null;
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
  /** Last latency measurement, null until one is started. */
  latency?: LatencyStatus | null;
  /** Recording of the whole mix (0.7). */
  recording?: RecordingStatus | null;
  /** Devices refused for a while (0.8, "Disconnect ▸ Block N s"), soonest to end first. */
  cooldowns?: CooldownStatus[];
  /** Music with "Lower under voices" is turned down right now: a microphone is heard (0.8). */
  ducking?: boolean;
  /** Every music channel is turned down right now: the MC's microphone is heard (talk-over, 0.8.8). */
  talkingOver?: boolean;
}


export interface DesktopInfo { version?: string; maxMicrophones?: number; micMuted?: boolean; gain?: number }

/** Result of the `check_update` command (src-tauri/src/update.rs UpdateInfo). */
export interface UpdateInfo { available: boolean; currentVersion: string; version: string; notes: string; date: string; portable: boolean }
/** Progress messages of `install_update` (src-tauri/src/update.rs UpdateEvent). */
export type UpdateEvent = { event: 'progress'; downloaded: number; total?: number | null } | { event: 'installing' };

/** Tauri IPC channel: the Rust side streams messages to `onmessage`. */
export interface IpcChannel<T> { onmessage: (message: T) => void }
type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;
type Listen = (event: string, handler: (event: unknown) => void) => Promise<() => void>;
declare global {
  interface Window { __TAURI__?: { core?: { invoke?: Invoke; Channel?: new () => IpcChannel<unknown> }; event?: { listen?: Listen } } }
}

/** Subscribes to an event the Rust side emits (withGlobalTauri); resolves to the unsubscribe
 *  function, a no-op when the bridge has no event API. */
export function listen(event: string, handler: () => void): Promise<() => void> {
  const subscribe = window.__TAURI__?.event?.listen;
  if (!subscribe) return Promise.resolve(() => {});
  return subscribe(event, () => handler());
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
export interface Channel {
  slot: number; kind: 'mic' | 'music'; transport: 'android' | 'browser'; address: string; level: number; bufferMs: number; gain: number; muted: boolean; stereo: boolean;
  /** Settings shared with the sender (docs/PROTOCOL.md "STATE / SET"): `muted` came from the
   *  phone/web mic's own mute button ("Mic off"). Always false when not muted. */
  mutedBySender: boolean;
  /** The sender shows and changes this channel's settings; false for older senders and music. */
  synced: boolean;
  /** Custom name, else the sender's name, else "" (the UI shows "Channel N"). */
  name: string;
  customName: boolean;
  /** Short device key, "" until the sender sent HELLO. */
  deviceId: string;
  /** dB, -12..12. */
  bass: number;
  treble: number;
  /** Reverb send 0..1. */
  reverb: number;
  /** Echo send 0..1. */
  echo: number;
  /** Always false for mono channels. */
  vocalRemoval: boolean;
  /** Key change in whole semitones, -6..6; always 0 for microphones and browser channels. */
  pitch: number;
  bufferMode: BufferMode;
  /** Pop & wind filter on; always false for music channels. */
  popFilter: boolean;
  /** Feedback suppression on; always false for music channels. */
  feedback: boolean;
  /** Feedback notches in use (0..8); the card shows "Stopping feedback" while above 0. Always 0 for music. */
  feedbackActive: number;
  /** Auto level; always 'off' for music channels. */
  autoLevel: AutoLevel;
  /** The device is banned: its audio is never played (only with a deviceId). */
  banned: boolean;
  /** "Lower under voices"; always false for microphones. */
  duck: boolean;
  /** The MC's microphone (talk-over); always false for music. */
  talkover: boolean;
  /** The audio arrives as Opus right now (set_transport). */
  opus: boolean;
  /** 0.9.1: an Android channel's audio arrives unencrypted (its app is older); false before its first packet. */
  plainAudio: boolean;
  /** Dropouts in the last 10 s: green, yellow or red light. */
  signal: Signal;
  /** Main cause of a yellow or red light (0.8.5). */
  signalCause: SignalCause;
  /** The last 10 s (0.8.5). */
  link: LinkStats;
}

export const EQ_DB = 12;
/** Largest key change in semitones (set_channel_pitch). */
export const PITCH_MAX = 6;
const finite = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;

export function channels(status: HostStatus): Channel[] {
  return (status.peers ?? []).map((peer) => {
    const stereo = peer.stereo === true;
    const name = typeof peer.name === 'string' ? peer.name.trim() : '';
    return {
      slot: peer.slot,
      kind: peer.kind === 'music' ? 'music' : 'mic',
      transport: peer.transport === 'browser' ? 'browser' : 'android',
      address: peer.address || '',
      level: Math.max(0, Math.min(1, Number(peer.level) || 0)),
      bufferMs: Number(peer.bufferMs) || 0,
      gain: Number.isFinite(peer.gain) ? Math.max(0, Math.min(2, Number(peer.gain))) : 1,
      muted: peer.muted === true,
      mutedBySender: peer.muted === true && peer.mutedBySender === true,
      synced: peer.synced === true,
      stereo,
      name,
      customName: peer.customName === true && name !== '',
      deviceId: typeof peer.deviceId === 'string' ? peer.deviceId.trim() : '',
      bass: finite(peer.bass, 0, -EQ_DB, EQ_DB),
      treble: finite(peer.treble, 0, -EQ_DB, EQ_DB),
      reverb: finite(peer.reverb, 0, 0, 1),
      echo: finite(peer.echo, 0, 0, 1),
      vocalRemoval: stereo && peer.vocalRemoval === true,
      pitch: peer.kind === 'music' && peer.transport !== 'browser' ? Math.round(finite(peer.pitch, 0, -PITCH_MAX, PITCH_MAX)) : 0,
      bufferMode: bufferMode(peer.bufferMode),
      popFilter: peer.kind !== 'music' && peer.popFilter !== false,
      feedback: peer.kind !== 'music' && peer.feedback !== false,
      feedbackActive: peer.kind === 'music' ? 0 : Math.round(finite(peer.feedbackActive, 0, 0, FEEDBACK_NOTCHES)),
      autoLevel: peer.kind === 'music' ? 'off' : autoLevel(peer.autoLevel),
      banned: peer.banned === true,
      duck: peer.kind === 'music' && peer.duck === true,
      talkover: peer.kind !== 'music' && peer.talkover === true,
      opus: peer.codec === 'opus',
      plainAudio: peer.transport !== 'browser' && (peer.codec === 'pcm' || peer.codec === 'opus') && peer.encrypted !== true,
      signal: signal(peer.signal),
      signalCause: signal(peer.signal) === 'good' ? '' : signalCause(peer.signalCause),
      link: linkStats(peer.link),
    };
  });
}

/** Normalized `host_status().recording`: idle when missing or malformed. */
export function recording(status: HostStatus): { state: 'idle' | 'recording' | 'error'; file: string; seconds: number; error: string } {
  const value = status.recording;
  const state = value?.state === 'recording' || value?.state === 'error' ? value.state : 'idle';
  return {
    state,
    file: typeof value?.file === 'string' ? value.file.trim() : '',
    seconds: Math.floor(finite(value?.seconds, 0, 0, Number.MAX_SAFE_INTEGER)),
    error: typeof value?.error === 'string' ? value.error : '',
  };
}

/** `hotspot_status` (built-in Wi-Fi, docs/HOTSPOT.md). */
export interface HotspotStatus {
  state?: 'off' | 'starting' | 'on' | 'error' | string;
  /** Running (or last) access point: Wi-Fi Direct without internet, or the Windows Mobile hotspot. */
  mode?: 'local' | 'internet' | null;
  /** The mode the next start uses: the Mobile hotspot when this PC's internet can be shared. */
  autoMode?: 'local' | 'internet';
  ssid?: string;
  password?: string;
  /** Chosen band (Mobile hotspot). */
  band?: '5ghz' | '2.4ghz' | string;
  /** Band in use while on: the chosen one, 2.4 GHz when 5 GHz was not available, or auto (Wi-Fi Direct). */
  activeBand?: '5ghz' | '2.4ghz' | 'auto' | null;
  /** Connected devices and the limit (Mobile hotspot only). */
  clients?: number | null;
  maxClients?: number | null;
  /** This PC's address on its own Wi-Fi. */
  address?: string | null;
  /** How the PC itself reaches the internet. */
  internet?: 'none' | 'wifi' | 'wired' | string;
  /** Windows treats the new network as Public (the firewall may block senders). */
  publicNetwork?: boolean | null;
  error?: string | null;
  /** `WIFI:T:WPA;S:…;P:…;;` while on. */
  wifiQr?: string;
  wifiQrSvg?: string;
}
export interface Hotspot {
  state: 'off' | 'starting' | 'on' | 'error';
  mode: 'local' | 'internet' | null; autoMode: 'local' | 'internet';
  ssid: string; password: string; band: HotspotBand; activeBand: HotspotBand | 'auto' | null;
  clients: number | null; maxClients: number | null;
  address: string; internet: 'none' | 'wifi' | 'wired'; publicNetwork: boolean;
  error: string; wifiQr: string; wifiQrSvg: string;
}
export type HotspotBand = '5ghz' | '2.4ghz';
/** Longest network name in bytes (UTF-8) and the WPA2 password length (src-tauri/src/hotspot.rs). */
export const SSID_MAX_BYTES = 32;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 63;
export function validSsid(ssid: string) {
  // eslint-disable-next-line no-control-regex
  return ssid.length > 0 && ssid.trim() === ssid && new TextEncoder().encode(ssid).length <= SSID_MAX_BYTES && !/[\u0000-\u001f\u007f-\u009f]/.test(ssid);
}
export function validPassword(password: string) {
  return password.length >= PASSWORD_MIN && password.length <= PASSWORD_MAX && /^[\x20-\x7e]*$/.test(password);
}
/** Normalized `hotspot_status`: off with empty settings when missing or malformed (older PCs). */
export function hotspot(value: HotspotStatus | null | undefined): Hotspot {
  const v = value ?? {};
  const text = (x: unknown) => (typeof x === 'string' ? x : '');
  const count = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : null);
  return {
    state: v.state === 'starting' || v.state === 'on' || v.state === 'error' ? v.state : 'off',
    mode: v.mode === 'local' || v.mode === 'internet' ? v.mode : null,
    autoMode: v.autoMode === 'internet' ? 'internet' : 'local',
    ssid: text(v.ssid), password: text(v.password), band: v.band === '2.4ghz' ? '2.4ghz' : '5ghz',
    activeBand: v.activeBand === '5ghz' || v.activeBand === '2.4ghz' || v.activeBand === 'auto' ? v.activeBand : null,
    clients: count(v.clients), maxClients: count(v.maxClients),
    address: text(v.address), internet: v.internet === 'wifi' || v.internet === 'wired' ? v.internet : 'none',
    publicNetwork: v.publicNetwork === true,
    error: text(v.error), wifiQr: text(v.wifiQr), wifiQrSvg: text(v.wifiQrSvg),
  };
}
