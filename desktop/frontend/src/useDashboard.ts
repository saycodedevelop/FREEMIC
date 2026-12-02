import { useEffect, useReducer, useRef } from 'react';
import { languageChoices, resolveLanguage, translate, translateError, type Language, type LanguageChoice, type MessageKey, type Params } from './i18n';
import { channel, channels, cooldowns, EQ_DB, hotspot, invoke, listen, PITCH_MAX, recording, validPassword, validSsid, type AutoLevel, type BufferMode, type Channel, type Cooldown, type DesktopInfo, type Hotspot, type HostStatus, type HotspotBand, type HotspotStatus, type OutputDevice, type RememberedDevice, type UpdateEvent, type UpdateInfo, transportMode, musicQuality, type TransportMode, type MusicQuality } from './tauri';
import { keys, load, remove, retiredKeys, save } from './storage';
import { loadMyPreset, normalized, saveMyPreset, type SoundPreset } from './presets';

export type HelpTab = 'about' | 'manual' | 'changelog';
export const helpTabs: HelpTab[] = ['about', 'manual', 'changelog'];
export const linkKeys = ['project', 'releases', 'webMic'] as const;
/** Allowlisted pages of src-tauri/src/about.rs; `latestRelease` is used by the portable update notice.
 *  `privacy:<language>` / `terms:<language>` open the Privacy Policy / Terms of Use in that language. */
export type LinkKey = (typeof linkKeys)[number] | 'latestRelease' | 'support' | `${'privacy' | 'terms'}:${Language}`;
type Notification = { key: MessageKey; params?: Params } | { error: string } | null;

/** How long a local fader/mute change wins over polled status while the PC applies it. */
export const OVERRIDE_MS = 1500;
const POLL_MS = 700;
/** Slider drags send at most one command per control and channel in this interval. */
export const DEBOUNCE_MS = 80;
/** Longest channel name (docs/MIXER.md; the PC cleans and cuts it again). */
export const NAME_MAX = 32;

type Override = { gain?: number; muted?: boolean; bass?: number; treble?: number; reverb?: number; echo?: number; vocalRemoval?: boolean; pitch?: number; bufferMode?: BufferMode; popFilter?: boolean; duck?: boolean; talkover?: boolean; feedback?: boolean; autoLevel?: AutoLevel; until: number };
/** Message after a take: saved (with its file), nothing recorded, or an error (a file when part of the take was kept). */
export interface RecordingNotice { kind: 'saved' | 'empty' | 'error'; file: string; error: string }
/** A saved/empty notice hides itself after this long; errors stay until closed. */
export const RECORDING_NOTICE_MS = 30000;
type RecordingSnapshot = ReturnType<typeof recording>;

/** Elapsed recording time: m:ss → mm:ss, h:mm:ss from one hour. */
export function formatElapsed(total: number) {
  const seconds = Math.max(0, Math.floor(total));
  const two = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds % 60)}` : `${two(minutes)}:${two(seconds % 60)}`;
}
export type LatencyReason = 'quiet' | 'noisy' | 'silent' | 'channelGone' | 'timeout' | 'unknown';
const LATENCY_REASONS: readonly LatencyReason[] = ['quiet', 'noisy', 'silent', 'channelGone', 'timeout'];
/** Finished measurement, kept per slot while the same sender stays on it. */
export interface LatencyResult { key: string; state: 'done' | 'failed'; ms: number | null; reason: LatencyReason | null; at: number; confidence: number }
/** A measurement running on a slot: the countdown (preparing) or the share done (measuring). */
export interface LatencyRun { state: 'preparing' | 'measuring'; countdown: number; progress: number }

/** Identity of the sender on a slot: a result belongs to it until the slot changes hands. */
export function channelKey(channel: Channel) { return [channel.deviceId, channel.kind, channel.transport, channel.address].join('|'); }
/** First automatic update check after launch, then one per day while the app runs. */
export const updateTiming = { startupMs: 5000, intervalMs: 24 * 60 * 60 * 1000 };

export type UpdatePhase = 'idle' | 'checking' | 'upToDate' | 'available' | 'downloading' | 'installing' | 'error';
interface UpdateModel {
  phase: UpdatePhase;
  /** Last successful check that found a newer version (kept while downloading or after errors). */
  info: UpdateInfo | null;
  downloaded: number;
  total: number | null;
  error: string;
  /** Which step failed: a manual check or the download/installation. */
  failed: 'check' | 'install' | null;
  /** "Later" hides the banner for this version until the app restarts. */
  dismissed: string;
  dialogOpen: boolean;
}

interface Model {
  languageChoice: LanguageChoice;
  busy: boolean;
  loadingOutputs: boolean;
  running: boolean;
  status: HostStatus;
  devices: OutputDevice[];
  selectedOutput: string;
  notification: Notification;
  /** The window is maximized (title bar shows Restore). */
  maximized: boolean;
  /** "Quit KaraokeLink?" confirmation (× or Alt+F4 while senders are connected or recording). */
  quitOpen: boolean;
  lowLatency: boolean;
  /** Audio transport and music quality (0.8.3), remembered on this PC and sent at startup. */
  transport: TransportMode;
  musicQuality: MusicQuality;
  micMuted: boolean;
  masterGain: number;
  maxMicrophones: number;
  appVersion: string;
  helpOpen: boolean;
  helpTab: HelpTab;
  helpMessage: string;
  changelogText: string | null;
  startupError: string | null;
  overrides: Record<number, Override>;
  /** Slot whose settings dialog is open. */
  channelDialog: number | null;
  /** Last error / confirmation inside the channel settings dialog. */
  channelError: string;
  channelNotice: { key: MessageKey; params?: Params } | null;
  /** measure_latency sent and not finished; `after` = refresh sequence that may report it (-1 while sending). */
  latencyRequest: { slot: number; key: string; after: number } | null;
  latencyResults: Record<number, LatencyResult>;
  devicesOpen: boolean;
  /** "My sound" preset saved on this PC (presets.ts), or null. */
  myPreset: SoundPreset | null;
  /** Desktop settings dialog (low-latency mode, remembered devices). */
  settingsOpen: boolean;
  /** First-run setup guide (0.8.1): open, and its step 0 speaker, 1 Wi-Fi, 2 connect. */
  setupOpen: boolean;
  setupStep: number;
  remembered: RememberedDevice[] | null;
  devicesError: string;
  update: UpdateModel;
  /** start_recording / stop_recording in flight. */
  recordingBusy: boolean;
  recordingNotice: RecordingNotice | null;
  /** Last polled recording state, to notice when a take ends (null before the first status). */
  lastRecording: RecordingSnapshot | null;
  /** Built-in Wi-Fi as the PC reports it (docs/HOTSPOT.md). */
  hotspot: Hotspot;
  hotspotOpen: boolean;
  /** Settings being edited; filled from the PC's remembered settings on the first status. */
  hotspotForm: HotspotForm | null;
  /** hotspot_start / hotspot_stop in flight. */
  hotspotBusy: boolean;
  /** Error of the last start (until the next start or stop). */
  hotspotError: string;
  hotspotReveal: boolean;
}
export interface HotspotForm { ssid: string; password: string; band: HotspotBand }

function initialModel(): Model {
  const choice = load(keys.language, 'system');
  return {
    languageChoice: (languageChoices as readonly string[]).includes(choice) ? (choice as LanguageChoice) : 'system',
    busy: true,
    loadingOutputs: true,
    running: false,
    status: { running: false, addresses: [], microphones: [], output: '', packets: 0, dropped: 0 },
    devices: [],
    selectedOutput: load(keys.output, ''),
    notification: null,
    maximized: false,
    quitOpen: false,
    // Low-latency PC playout is the default; stable mode is the fallback if audio crackles.
    lowLatency: load(keys.lowLatency, '1') !== '0',
    transport: transportMode(load(keys.transport, 'auto')),
    musicQuality: musicQuality(load(keys.musicQuality, 'standard')),
    // Master mute is deliberately not saved: senders are audible after every app launch.
    // The PC keeps it across Host restarts and output changes.
    micMuted: false,
    masterGain: 100,
    maxMicrophones: 8,
    appVersion: '',
    helpOpen: false,
    helpTab: 'about',
    helpMessage: '',
    changelogText: null,
    startupError: null,
    overrides: {},
    channelDialog: null,
    channelError: '',
    channelNotice: null,
    latencyRequest: null,
    latencyResults: {},
    devicesOpen: false,
    myPreset: loadMyPreset(),
    settingsOpen: false,
    setupOpen: firstRun(),
    setupStep: 0,
    remembered: null,
    devicesError: '',
    update: { phase: 'idle', info: null, downloaded: 0, total: null, error: '', failed: null, dismissed: '', dialogOpen: false },
    recordingBusy: false,
    recordingNotice: null,
    lastRecording: null,
    hotspot: hotspot(null),
    hotspotOpen: false,
    hotspotForm: null,
    hotspotBusy: false,
    hotspotError: '',
    hotspotReveal: false,
  };
}

declare global {
  interface Window { KaraokeBoot?: { report?: (detail: string) => void } }
}

/** All dashboard state and Tauri calls. A mutable model plus explicit re-render keeps async
 * flows (startup, polling, Host switch) free of stale closures, like the 0.4 dashboard. */
/** The setup guide opens by itself only on the very first start: not after it was finished or
 *  skipped, and not for people upgrading from an older version (they already saved a setting). */
function firstRun(): boolean {
  if (load(keys.setupDone, '') === '1') return false;
  if ([keys.language, keys.output, keys.lowLatency].some((key) => load(key, '') !== '')) { save(keys.setupDone, '1'); return false; }
  return true;
}

export function useDashboard() {
  const ref = useRef<ReturnType<typeof createController> | null>(null);
  const [, rerender] = useReducer((value: number) => value + 1, 0);
  if (!ref.current) ref.current = createController(rerender);
  const controller = ref.current;
  useEffect(() => controller.start(), [controller]);
  return controller;
}

function createController(update: () => void) {
  const m = initialModel();
  let disposed = false;
  let pollTimer: ReturnType<typeof setTimeout> | undefined;
  let started = false;
  let changelogRequested = false;
  let updateTimer: ReturnType<typeof setTimeout> | undefined;
  let updateInterval: ReturnType<typeof setInterval> | undefined;
  const debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  let refreshSeq = 0;
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;

  const language = (): Language => resolveLanguage(m.languageChoice, navigator.language);
  const t = (key: MessageKey, params?: Params) => translate(language(), key, params);
  const render = () => { if (!disposed) update(); };

  function message(key: MessageKey, params?: Params) { m.notification = { key, params }; render(); }
  function showError(error: unknown) { m.notification = { error: String(error) }; render(); }
  function notificationText(): { text: string; error: boolean } {
    const n = m.notification;
    if (!n) return { text: '', error: false };
    if ('error' in n) return { text: translateError(language(), n.error), error: true };
    return { text: t(n.key, n.params), error: false };
  }
  function validOutput() { return !m.selectedOutput || m.devices.some((d) => d.id === m.selectedOutput && d.supported); }

  async function refresh(): Promise<boolean> {
    const seq = ++refreshSeq;
    try {
      m.status = await invoke<HostStatus>('host_status');
      trackLatency(seq);
      trackRecording();
      m.running = Boolean(m.status.running);
      if (m.running && !m.busy && typeof m.status.outputId === 'string' && m.status.outputId !== m.selectedOutput) {
        m.selectedOutput = m.status.outputId; save(keys.output, m.selectedOutput);
      }
      if (m.status.error) showError(m.status.error);
      render();
      return true;
    } catch (error) { showError(error); return false; }
  }

  async function loadOutputs(): Promise<boolean> {
    m.loadingOutputs = true; render();
    try { m.devices = await invoke<OutputDevice[]>('list_outputs'); return true; }
    catch (error) { showError(error); return false; }
    finally { m.loadingOutputs = false; render(); }
  }

  async function action(command: 'start_host' | 'stop_host') {
    if (m.busy) return;
    m.busy = true; message('working');
    try {
      await invoke(command, command === 'start_host' ? { outputId: m.selectedOutput } : {});
      message(command === 'start_host' ? 'started' : 'stopped');
    } catch (error) { showError(error); }
    finally { m.busy = false; await refresh(); render(); }
  }

  async function syncTray() {
    try { await invoke('configure_tray', { language: language() }); } catch (error) { showError(error); }
  }
  /** Follows maximize/restore from the title bar, a double-click on it, Windows snapping or Win+Up. */
  async function syncMaximized() {
    try { m.maximized = (await invoke<boolean>('window_maximized')) === true; render(); } catch { /* Not in the app window. */ }
  }
  /** Senders that quitting disconnects and whether a take is being recorded. */
  function activity() {
    return { senders: m.running ? channels(m.status).length : 0, recording: recording(m.status).state === 'recording' };
  }
  async function quit() {
    m.quitOpen = false; render();
    try { await invoke('quit_app'); } catch (error) { showError(error); }
  }
  async function syncLatency() {
    try { await invoke('set_low_latency', { enabled: m.lowLatency }); } catch (error) { showError(error); }
  }
  /** The remembered audio transport, sent at startup with the latency mode. */
  async function syncTransport() {
    try { await invoke('set_transport', { mode: m.transport, quality: m.musicQuality }); } catch (error) { showError(error); }
  }

  /** Polled with the host status; an older PC without the command reads as off. */
  async function refreshHotspot() {
    try { m.hotspot = hotspot(await invoke<HotspotStatus | null>('hotspot_status')); }
    catch { m.hotspot = hotspot(null); }
    if (!m.hotspotForm && (m.hotspot.ssid || m.hotspot.password)) {
      m.hotspotForm = { ssid: m.hotspot.ssid, password: m.hotspot.password, band: m.hotspot.band };
    }
    render();
  }
  /** `mode` forces Wi-Fi Direct ('local') or the Mobile hotspot ('internet'); else the PC picks. */
  async function startHotspot(form: HotspotForm, mode?: 'local' | 'internet') {
    if (m.hotspotBusy) return;
    m.hotspotBusy = true; m.hotspotError = ''; m.hotspot = { ...m.hotspot, state: 'starting', error: '' }; render();
    const args = { ssid: form.ssid, password: form.password, band: form.band, ...(mode ? { mode } : {}) };
    try { await invoke('hotspot_start', args); }
    catch (error) { m.hotspotError = String(error); }
    finally { m.hotspotBusy = false; }
    await refreshHotspot();
  }

  async function poll() {
    if (disposed) return;
    await refresh();
    await refreshHotspot();
    if (!disposed) pollTimer = setTimeout(poll, POLL_MS);
  }

  async function initialize() {
    for (const key of retiredKeys) remove(key);
    await syncTray();
    await syncLatency();
    await syncTransport();
    try {
      const info = await invoke<DesktopInfo>('desktop_info');
      m.appVersion = info?.version ? String(info.version) : '';
      if (Number.isInteger(info?.maxMicrophones) && (info.maxMicrophones as number) > 0) m.maxMicrophones = info.maxMicrophones as number;
      // A reloaded dashboard shows a mute that is still applied in this app session.
      m.micMuted = info?.micMuted === true;
      if (typeof info?.gain === 'number' && Number.isFinite(info.gain)) m.masterGain = Math.round(Math.max(0, Math.min(2, info.gain)) * 100);
      render();
    } catch (error) { showError(error); }
    const [statusReady, outputsReady] = await Promise.all([refresh(), loadOutputs(), refreshHotspot()]);
    m.busy = false;
    if (!statusReady || !outputsReady) { render(); return; }
    if (m.running) {
      // A UI reload must not interrupt a running host or overwrite its route.
      m.selectedOutput = m.status.outputId ?? m.selectedOutput;
      save(keys.output, m.selectedOutput);
      render();
      return;
    }
    let fallback = false;
    if (!validOutput()) { m.selectedOutput = ''; save(keys.output, ''); fallback = true; }
    render();
    // Start once per app/UI launch. Polling and a manual switch-Off never restart it.
    await action('start_host');
    if (fallback && m.running) message('outputFallback');
  }

  /** Automatic checks stay silent on failure; a manual check shows its error with Retry. */
  async function checkUpdate(manual: boolean) {
    const u = m.update;
    if (u.phase === 'checking' || u.phase === 'downloading' || u.phase === 'installing') return;
    const previous = { phase: u.phase, error: u.error, failed: u.failed };
    u.phase = 'checking'; u.error = ''; u.failed = null; render();
    try {
      const info = await invoke<UpdateInfo>('check_update');
      if (info?.available && info.version) {
        u.info = info; u.phase = 'available';
      } else {
        u.info = null; u.phase = 'upToDate';
      }
    } catch (error) {
      if (manual) { u.phase = 'error'; u.failed = 'check'; u.error = String(error); }
      else Object.assign(u, previous);
    }
    render();
  }

  function scheduleUpdates() {
    if (updateTimer || updateInterval) return;
    updateTimer = setTimeout(() => {
      updateTimer = undefined;
      void checkUpdate(false);
      updateInterval = setInterval(() => void checkUpdate(false), updateTiming.intervalMs);
    }, updateTiming.startupMs);
  }

  function channelView(channel: Channel): Channel {
    const override = m.overrides[channel.slot];
    if (!override || Date.now() > override.until) return channel;
    return {
      ...channel,
      gain: override.gain ?? channel.gain,
      muted: override.muted ?? channel.muted,
      // Just pressed here: whatever the PC reports next, it is this PC's choice.
      mutedBySender: override.muted === undefined && channel.mutedBySender,
      bass: override.bass ?? channel.bass,
      treble: override.treble ?? channel.treble,
      reverb: override.reverb ?? channel.reverb,
      echo: override.echo ?? channel.echo,
      vocalRemoval: channel.stereo && (override.vocalRemoval ?? channel.vocalRemoval),
      pitch: override.pitch ?? channel.pitch,
      bufferMode: override.bufferMode ?? channel.bufferMode,
      popFilter: channel.kind !== 'music' && (override.popFilter ?? channel.popFilter),
      duck: channel.kind === 'music' && (override.duck ?? channel.duck),
      talkover: channel.kind !== 'music' && (override.talkover ?? channel.talkover),
      feedback: channel.kind !== 'music' && (override.feedback ?? channel.feedback),
      // Just switched off here: no "Stopping feedback" until the PC reports again.
      feedbackActive: override.feedback === false ? 0 : channel.feedbackActive,
      autoLevel: channel.kind === 'music' ? 'off' : override.autoLevel ?? channel.autoLevel,
    };
  }

  function findChannel(slot: number) { return actions.channels().find((value) => value.slot === slot); }
  function setOverride(slot: number, patch: Omit<Override, 'until'>) {
    m.overrides[slot] = { ...m.overrides[slot], ...patch, until: Date.now() + OVERRIDE_MS };
    render();
  }
  function dropOverride(slot: number, fields: (keyof Omit<Override, 'until'>)[]) {
    const override = m.overrides[slot];
    if (override) for (const field of fields) delete override[field];
  }
  /** A rejected channel command: shown in the settings dialog and the status line. Callers drop their
   * override and poll again, so the controls roll back to the PC's state. */
  function channelFailure(error: unknown) { m.channelError = String(error); m.channelNotice = null; showError(error); }
  function channelDone(key: MessageKey, params?: Params) { m.channelError = ''; m.channelNotice = { key, params }; message(key, params); }
  function debounce(key: string, task: () => Promise<void>) {
    clearTimeout(debounceTimers.get(key));
    debounceTimers.set(key, setTimeout(() => { debounceTimers.delete(key); void task(); }, DEBOUNCE_MS));
  }
  function cancelDebounce(slot: number) {
    for (const [key, timer] of debounceTimers) if (key.startsWith(`${slot}:`)) { clearTimeout(timer); debounceTimers.delete(key); }
  }

  /** Finishes a pending measurement from the polled status and drops results of senders that left. */
  function trackLatency(seq: number) {
    const request = m.latencyRequest;
    const latency = m.status.latency;
    if (request && request.after >= 0 && seq > request.after) {
      const finish = (state: 'done' | 'failed', ms: number | null, reason: LatencyReason | null, confidence = 0) => {
        m.latencyResults[request.slot] = { key: request.key, state, ms, reason, at: Date.now(), confidence };
        m.latencyRequest = null;
      };
      if (!m.status.running || !latency || latency.slot !== request.slot) finish('failed', null, 'channelGone');
      else if (latency.state === 'done' && typeof latency.ms === 'number' && Number.isFinite(latency.ms)) {
        const confidence = typeof latency.confidence === 'number' && Number.isFinite(latency.confidence) ? Math.min(1, Math.max(0, latency.confidence)) : 0;
        finish('done', Math.round(latency.ms), null, confidence);
      } else if (latency.state === 'done' || latency.state === 'failed') {
        const reason = LATENCY_REASONS.find((value) => value === latency.reason) ?? 'unknown';
        finish('failed', null, reason);
      }
    }
    const list = channels(m.status);
    for (const slot of Object.keys(m.latencyResults).map(Number)) {
      const current = list.find((value) => value.slot === slot);
      if (!current || channelKey(current) !== m.latencyResults[slot].key) delete m.latencyResults[slot];
    }
  }

  function setRecordingNotice(notice: RecordingNotice | null) {
    clearTimeout(noticeTimer); noticeTimer = undefined;
    m.recordingNotice = notice;
    if (notice && notice.kind !== 'error') noticeTimer = setTimeout(() => { noticeTimer = undefined; m.recordingNotice = null; render(); }, RECORDING_NOTICE_MS);
  }
  /** Announces the end of a take (stopped here, by the host stopping, or by an error) from the polled status.
   * The first status after launch only sets the baseline: earlier takes are not announced. */
  function trackRecording() {
    const now = recording(m.status);
    const previous = m.lastRecording;
    m.lastRecording = now;
    if (!previous) return;
    if (now.state === 'error') {
      if (previous.state !== 'error' || previous.error !== now.error || previous.file !== now.file) setRecordingNotice({ kind: 'error', file: now.file, error: now.error || 'RECORDING_FAILED|' });
    } else if (now.state === 'idle' && (previous.state === 'recording' || (now.file && now.file !== previous.file))) {
      setRecordingNotice(now.file ? { kind: 'saved', file: now.file, error: '' } : { kind: 'empty', file: '', error: '' });
    }
  }

  async function loadRemembered() {
    m.devicesError = ''; render();
    try {
      const list = await invoke<RememberedDevice[]>('remembered_devices');
      m.remembered = Array.isArray(list) ? list.filter((device) => device && typeof device.deviceId === 'string' && device.deviceId) : [];
    } catch (error) { m.remembered = m.remembered ?? []; m.devicesError = String(error); }
    render();
  }

  const actions = {
    get model() { return m; },
    get language() { return language(); },
    t,
    notificationText,
    channels(): Channel[] { return channels(m.status).map(channelView); },
    canSwitchHost() { return !(m.busy || (!m.running && (m.loadingOutputs || !validOutput()))); },
    start() {
      disposed = false;
      if (!started) {
        started = true;
        window.KaraokeBoot = { report: (detail: string) => { m.startupError = detail; m.notification = { key: 'errorStartup', params: { detail } }; render(); } };
        initialize()
          .catch((error) => { m.busy = false; m.loadingOutputs = false; showError(error); })
          .finally(() => { if (!disposed && !pollTimer) pollTimer = setTimeout(poll, POLL_MS); });
      } else if (!pollTimer) {
        pollTimer = setTimeout(poll, POLL_MS);
      }
      scheduleUpdates();
      // Alt+F4 / taskbar "Close window" while senders are connected or recording: the PC asks here.
      const unlisten = listen('close-requested', () => { void refresh().then(() => { m.quitOpen = true; render(); }); });
      const onResize = () => void syncMaximized();
      window.addEventListener('resize', onResize);
      void syncMaximized();
      return () => {
        void unlisten.then((stop) => stop());
        window.removeEventListener('resize', onResize);
        disposed = true; clearTimeout(pollTimer); pollTimer = undefined;
        for (const timer of debounceTimers.values()) clearTimeout(timer);
        debounceTimers.clear();
        clearTimeout(updateTimer); clearInterval(updateInterval); updateTimer = undefined; updateInterval = undefined;
        clearTimeout(noticeTimer); noticeTimer = undefined;
      };
    },
    setLanguage(value: string) {
      m.languageChoice = (languageChoices as readonly string[]).includes(value) ? (value as LanguageChoice) : 'system';
      save(keys.language, m.languageChoice);
      render();
      void syncTray();
    },
    toggleHost() { return action(m.running ? 'stop_host' : 'start_host'); },
    async selectOutput(requested: string) {
      const previous = m.selectedOutput;
      if (!m.running) { m.selectedOutput = requested; save(keys.output, requested); render(); return; }
      m.busy = true; m.selectedOutput = requested; message('working');
      try {
        await invoke('select_output', { outputId: requested });
        save(keys.output, requested); message('outputChanged');
      } catch (error) { m.selectedOutput = previous; showError(error); }
      finally { m.busy = false; render(); await refresh(); }
    },
    refreshOutputs: loadOutputs,
    activity,
    async minimizeWindow() {
      try { await invoke('minimize_window'); } catch (error) { showError(error); }
    },
    async toggleMaximize() {
      try { m.maximized = (await invoke<boolean>('toggle_maximize')) === true; render(); } catch (error) { showError(error); }
    },
    async hideToTray() {
      m.quitOpen = false; render();
      try { await invoke('hide_to_tray'); } catch (error) { showError(error); }
    },
    /** ×: quits at once when nothing would be interrupted, else asks first. */
    requestClose() {
      const { senders, recording: active } = activity();
      if (senders > 0 || active) { m.quitOpen = true; render(); return Promise.resolve(); }
      return quit();
    },
    quit,
    setQuitOpen(open: boolean) { m.quitOpen = open; render(); },
    async setTransport(mode: TransportMode, quality: MusicQuality) {
      m.transport = mode; m.musicQuality = quality;
      save(keys.transport, mode); save(keys.musicQuality, quality); render();
      try { await invoke('set_transport', { mode, quality }); } catch (error) { showError(error); }
    },
    async setLowLatency(enabled: boolean) {
      m.lowLatency = enabled; save(keys.lowLatency, enabled ? '1' : '0'); render(); await syncLatency();
    },
    async toggleMasterMute() {
      const previous = m.micMuted;
      m.micMuted = !m.micMuted; render();
      try { await invoke('set_mic_muted', { muted: m.micMuted }); message(m.micMuted ? 'micMutedMessage' : 'micUnmutedMessage'); }
      catch (error) { m.micMuted = previous; showError(error); }
    },
    async setMasterGain(percent: number) {
      m.masterGain = percent; render();
      try { await invoke('set_gain', { gain: percent / 100 }); } catch (error) { showError(error); }
    },
    async setChannelGain(slot: number, percent: number) {
      const gain = Math.max(0, Math.min(200, Math.round(percent))) / 100;
      m.overrides[slot] = { ...m.overrides[slot], gain, until: Date.now() + OVERRIDE_MS }; render();
      try { await invoke('set_channel_gain', { slot, gain }); } catch (error) { delete m.overrides[slot]; showError(error); }
    },
    async toggleChannelMute(slot: number) {
      const current = actions.channels().find((channel) => channel.slot === slot);
      if (!current) return;
      const muted = !current.muted;
      m.overrides[slot] = { ...m.overrides[slot], muted, until: Date.now() + OVERRIDE_MS }; render();
      try { await invoke('set_channel_muted', { slot, muted }); }
      catch (error) { delete m.overrides[slot]; showError(error); }
    },
    /** Every connected microphone is muted (music keeps playing), e.g. during a break. */
    allMicsMuted() {
      const mics = actions.channels().filter((channel) => channel.kind === 'mic');
      return mics.length > 0 && mics.every((channel) => channel.muted);
    },
    /** Mutes every microphone, or unmutes them all when all are muted; music channels stay as they are. */
    async toggleAllMics() {
      const muted = !actions.allMicsMuted();
      const targets = actions.channels().filter((channel) => channel.kind === 'mic' && channel.muted !== muted);
      const until = Date.now() + OVERRIDE_MS;
      for (const channel of targets) m.overrides[channel.slot] = { ...m.overrides[channel.slot], muted, until };
      render();
      await Promise.all(targets.map(async (channel) => {
        try { await invoke('set_channel_muted', { slot: channel.slot, muted }); }
        catch (error) { delete m.overrides[channel.slot]; showError(error); }
      }));
    },
    /** A measurement runs (this dashboard's request or one the PC reports). */
    latencyBusy() { return m.latencyRequest !== null || m.status.latency?.state === 'preparing' || m.status.latency?.state === 'measuring'; },
    /** The measurement running on this slot (this dashboard's request or one the PC reports). */
    latencyRun(slot: number): LatencyRun | null {
      const latency = m.status.latency;
      const reported = latency && latency.slot === slot && (latency.state === 'preparing' || latency.state === 'measuring') ? latency : null;
      if (!reported && m.latencyRequest?.slot !== slot) return null;
      // Just requested (not polled yet): the countdown starts at 5 s.
      if (!reported) return { state: 'preparing', countdown: 5, progress: 0 };
      const countdown = Number.isFinite(reported.countdown) ? Math.max(0, Math.round(reported.countdown!)) : 0;
      const progress = Number.isFinite(reported.progress) ? Math.min(1, Math.max(0, reported.progress!)) : 0;
      return { state: reported.state as LatencyRun['state'], countdown, progress };
    },
    /** The finished measurement of the sender now on this slot, if any. */
    latencyResult(slot: number): LatencyResult | null {
      const current = findChannel(slot);
      const result = m.latencyResults[slot];
      return current && result && result.key === channelKey(current) ? result : null;
    },
    openChannelSettings(slot: number | null) {
      m.channelDialog = slot; m.channelError = ''; m.channelNotice = null; render();
    },
    /** Bass or treble in dB (-12..12), debounced; both bands are sent together. */
    setChannelEq(slot: number, band: 'bass' | 'treble', db: number) {
      const value = Math.max(-EQ_DB, Math.min(EQ_DB, Math.round(db)));
      setOverride(slot, { [band]: value });
      debounce(`${slot}:eq`, async () => {
        const current = findChannel(slot);
        if (!current) return;
        setOverride(slot, {});
        try { await invoke('set_channel_eq', { slot, bass: current.bass, treble: current.treble }); }
        catch (error) { dropOverride(slot, ['bass', 'treble']); channelFailure(error); await refresh(); }
      });
    },
    /** Reverb send in percent (0..100), debounced. */
    setChannelReverb(slot: number, percent: number) {
      const send = Math.max(0, Math.min(100, Math.round(percent))) / 100;
      setOverride(slot, { reverb: send });
      debounce(`${slot}:reverb`, async () => {
        setOverride(slot, {});
        try { await invoke('set_channel_reverb', { slot, send }); }
        catch (error) { dropOverride(slot, ['reverb']); channelFailure(error); await refresh(); }
      });
    },
    /** One tap: bass, treble, reverb and echo of a preset (each debounced like its slider). */
    applyPreset(slot: number, sound: SoundPreset) {
      const value = normalized(sound);
      actions.setChannelEq(slot, 'bass', value.bass);
      actions.setChannelEq(slot, 'treble', value.treble);
      actions.setChannelReverb(slot, value.reverb * 100);
      actions.setChannelEcho(slot, value.echo * 100);
    },
    /** Saves the channel's current bass, treble, reverb and echo as "My sound" on this PC. */
    saveMyPreset(slot: number) {
      const channel = findChannel(slot);
      if (!channel) return;
      m.myPreset = saveMyPreset({ bass: channel.bass, treble: channel.treble, reverb: channel.reverb, echo: channel.echo });
      channelDone('presetSaved');
    },
    /** Echo send in percent (0..100), debounced. */
    setChannelEcho(slot: number, percent: number) {
      const send = Math.max(0, Math.min(100, Math.round(percent))) / 100;
      setOverride(slot, { echo: send });
      debounce(`${slot}:echo`, async () => {
        setOverride(slot, {});
        try { await invoke('set_channel_echo', { slot, send }); }
        catch (error) { dropOverride(slot, ['echo']); channelFailure(error); await refresh(); }
      });
    },
    async setVocalRemoval(slot: number, enabled: boolean) {
      setOverride(slot, { vocalRemoval: enabled });
      try { await invoke('set_channel_vocal_removal', { slot, enabled }); }
      catch (error) { dropOverride(slot, ['vocalRemoval']); channelFailure(error); await refresh(); }
    },
    /** Pop & wind filter of a microphone channel; shown at once, rolled back when the PC rejects it. */
    async setPopFilter(slot: number, enabled: boolean) {
      setOverride(slot, { popFilter: enabled });
      try { await invoke('set_channel_pop_filter', { slot, enabled }); }
      catch (error) { dropOverride(slot, ['popFilter']); channelFailure(error); await refresh(); }
    },
    /** "Lower under voices" of a music channel; shown at once, rolled back when the PC rejects it. */
    async setDuck(slot: number, enabled: boolean) {
      setOverride(slot, { duck: enabled });
      try { await invoke('set_channel_duck', { slot, enabled }); }
      catch (error) { dropOverride(slot, ['duck']); channelFailure(error); await refresh(); }
    },
    /** Music with "Lower under voices" is turned down right now. */
    ducking() { return m.running && m.status.ducking === true; },
    /** The MC's microphone of a microphone channel (talk-over, 0.8.8); shown at once, rolled back when the PC rejects it. */
    async setTalkover(slot: number, enabled: boolean) {
      setOverride(slot, { talkover: enabled });
      try { await invoke('set_channel_talkover', { slot, enabled }); }
      catch (error) { dropOverride(slot, ['talkover']); channelFailure(error); await refresh(); }
    },
    /** Every music channel is turned down right now under the MC's microphone. */
    talkingOver() { return m.running && m.status.talkingOver === true; },
    /** Feedback suppression of a microphone channel; shown at once, rolled back when the PC rejects it. */
    async setFeedback(slot: number, enabled: boolean) {
      setOverride(slot, { feedback: enabled });
      try { await invoke('set_channel_feedback', { slot, enabled }); }
      catch (error) { dropOverride(slot, ['feedback']); channelFailure(error); await refresh(); }
    },
    /** Auto level of a microphone channel; shown at once, rolled back when the PC rejects it. */
    async setAutoLevel(slot: number, mode: AutoLevel) {
      setOverride(slot, { autoLevel: mode });
      try { await invoke('set_channel_autolevel', { slot, mode }); }
      catch (error) { dropOverride(slot, ['autoLevel']); channelFailure(error); await refresh(); }
    },
    /** Key change of a music channel in semitones (-6..6), debounced; rolled back when the PC rejects it. */
    setChannelPitch(slot: number, semitones: number) {
      const value = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, Math.round(semitones)));
      setOverride(slot, { pitch: value });
      debounce(`${slot}:pitch`, async () => {
        setOverride(slot, {});
        try { await invoke('set_channel_pitch', { slot, semitones: value }); }
        catch (error) { dropOverride(slot, ['pitch']); channelFailure(error); await refresh(); }
      });
    },
    /** Playout buffer mode of a channel; shown at once, rolled back when the PC rejects it. */
    async setChannelBuffer(slot: number, mode: BufferMode) {
      setOverride(slot, { bufferMode: mode });
      try { await invoke('set_channel_buffer', { slot, mode }); }
      catch (error) { dropOverride(slot, ['bufferMode']); channelFailure(error); await refresh(); }
    },
    /** A blank name restores the sender's own name. */
    async renameChannel(slot: number, name: string | null) {
      const clean = (name ?? '').replace(/\s+/g, ' ').trim();
      const value = clean ? [...clean].slice(0, NAME_MAX).join('') : null;
      try {
        await invoke('set_channel_name', { slot, name: value });
        channelDone(value ? 'channelNameSaved' : 'channelNameRestored');
      } catch (error) { channelFailure(error); }
      await refresh();
    },
    async resetChannel(slot: number) {
      cancelDebounce(slot);
      try {
        await invoke('reset_channel', { slot });
        dropOverride(slot, ['gain', 'bass', 'treble', 'reverb', 'echo', 'duck', 'talkover', 'vocalRemoval', 'pitch', 'bufferMode', 'popFilter', 'feedback', 'autoLevel']);
        channelDone('channelResetDone', { number: slot });
      } catch (error) { channelFailure(error); }
      await refresh();
    },
    async forgetDevice(deviceId: string) {
      if (!deviceId) return;
      try {
        await invoke<boolean>('forget_device', { deviceId });
        channelDone('forgetDone');
        if (m.remembered) m.remembered = m.remembered.filter((device) => device.deviceId !== deviceId);
        render();
      } catch (error) { channelFailure(error); if (m.devicesOpen) { m.devicesError = String(error); render(); } }
    },
    /** Devices refused for a while ("Disconnect ▸ Block N s"), soonest to end first. */
    cooldowns(): Cooldown[] { return cooldowns(m.status); },
    /** Name shown for a cooldown: the channel's name, else "Channel N" for the slot it had. */
    cooldownLabel(entry: Cooldown) { return entry.name || (entry.slot > 0 ? t('channel', { number: entry.slot }) : t('unnamedDevice')); },
    /** The cooldown of the sender that last had this (now free) slot, if it still runs. */
    slotCooldown(slot: number): Cooldown | null {
      return cooldowns(m.status).find((entry) => entry.slot === slot) ?? null;
    },
    /** Removes the sender on `slot` at once (its slot is free); `seconds` > 0 also refuses its
     *  device that long (newer senders count down and come back by themselves). */
    async disconnectChannel(slot: number, seconds: number) {
      const current = findChannel(slot);
      if (!current) return;
      const name = current.name || t('channel', { number: slot });
      cancelDebounce(slot);
      try {
        await invoke('disconnect_channel', { slot, seconds });
        delete m.overrides[slot];
        if (m.channelDialog === slot) m.channelDialog = null;
        message(seconds > 0 ? 'disconnectBlockedDone' : 'disconnectDone', { name, seconds });
      } catch (error) { channelFailure(error); }
      await refresh();
    },
    /** "Allow back now": ends a cooldown early. */
    async allowBack(id: number) {
      const entry = cooldowns(m.status).find((value) => value.id === id);
      try {
        await invoke<boolean>('allow_back', { id });
        message('allowBackDone', { name: entry ? actions.cooldownLabel(entry) : t('unnamedDevice') });
      } catch (error) { showError(error); }
      await refresh();
    },
    /** Bans (or unbans) a sender device: it may connect, but this PC never plays it. */
    async setBanned(deviceId: string, banned: boolean, name = '') {
      if (!deviceId) return;
      try {
        await invoke('set_device_banned', { deviceId, banned });
        channelDone(banned ? 'banDone' : 'unbanDone', { name: name || deviceId });
      } catch (error) { channelFailure(error); if (m.devicesOpen) { m.devicesError = String(error); render(); } }
      if (m.devicesOpen) await loadRemembered();
      await refresh();
    },
    async measureLatency(slot: number) {
      const current = findChannel(slot);
      if (!current || actions.latencyBusy()) return;
      const request = { slot, key: channelKey(current), after: -1 };
      m.latencyRequest = request; m.channelError = ''; m.channelNotice = null;
      delete m.latencyResults[slot];
      render();
      try {
        await invoke('measure_latency', { slot });
        request.after = refreshSeq;
      } catch (error) {
        if (m.latencyRequest === request) m.latencyRequest = null;
        channelFailure(error);
        return;
      }
      await refresh();
    },
    /** Stops the running measurement; the section goes back to its Measure button. */
    async cancelLatency() {
      if (!actions.latencyBusy()) return;
      m.latencyRequest = null; m.channelError = ''; m.channelNotice = null;
      render();
      try { await invoke('cancel_latency'); }
      catch (error) { channelFailure(error); return; }
      await refresh();
    },
    /** Recording of the whole mix as the PC reports it (idle while the host is off). */
    recording() {
      const value = recording(m.status);
      return m.running ? value : { ...value, state: value.state === 'recording' ? 'idle' as const : value.state };
    },
    async startRecording() {
      if (!m.running || m.recordingBusy || actions.recording().state === 'recording') return;
      m.recordingBusy = true; setRecordingNotice(null); render();
      try { await invoke<string>('start_recording'); }
      catch (error) { setRecordingNotice({ kind: 'error', file: '', error: String(error) }); }
      finally { m.recordingBusy = false; }
      await refresh();
    },
    async stopRecording() {
      if (m.recordingBusy) return;
      m.recordingBusy = true; render();
      try { await invoke('stop_recording'); }
      catch (error) { setRecordingNotice({ kind: 'error', file: '', error: String(error) }); }
      finally { m.recordingBusy = false; }
      await refresh();
    },
    async openRecordingsFolder() {
      try { await invoke('open_recordings_folder'); }
      catch (error) { setRecordingNotice({ kind: 'error', file: m.recordingNotice?.file ?? '', error: String(error) }); render(); }
    },
    dismissRecordingNotice() { setRecordingNotice(null); render(); },
    setHotspotOpen(open: boolean) {
      m.hotspotOpen = open; if (!open) m.hotspotReveal = false; render();
      if (open) void refreshHotspot();
    },
    /** The settings shown in the built-in Wi-Fi dialog (the running ones while on). */
    hotspotForm(): HotspotForm {
      const h = m.hotspot;
      if (h.state === 'on' || h.state === 'starting' || !m.hotspotForm) return { ssid: h.ssid, password: h.password, band: h.band };
      return m.hotspotForm;
    },
    setHotspotField<K extends keyof HotspotForm>(field: K, value: HotspotForm[K]) {
      m.hotspotForm = { ...actions.hotspotForm(), [field]: value };
      render();
    },
    /** The error to show: the last start's, else what the PC reports (e.g. Windows turned it off). */
    hotspotErrorCode() { return m.hotspotError || (m.hotspot.state === 'error' ? m.hotspot.error : ''); },
    hotspotValid() { const f = actions.hotspotForm(); return validSsid(f.ssid) && validPassword(f.password); },
    async toggleHotspot() {
      if (m.hotspotBusy) return;
      if (m.hotspot.state === 'on' || m.hotspot.state === 'starting') {
        m.hotspotBusy = true; m.hotspotError = ''; render();
        try { await invoke('hotspot_stop'); } catch (error) { m.hotspotError = String(error); }
        finally { m.hotspotBusy = false; }
        await refreshHotspot();
        return;
      }
      if (!actions.hotspotValid()) return;
      await startHotspot(actions.hotspotForm());
    },
    /** After a Mobile hotspot error: Wi-Fi Direct without internet ('local'); after Wi-Fi Direct
     * could not come up: the Windows Mobile hotspot ('internet'). */
    async startHotspotAs(mode: 'local' | 'internet') {
      if (actions.hotspotValid()) await startHotspot(actions.hotspotForm(), mode);
    },
    toggleHotspotReveal() { m.hotspotReveal = !m.hotspotReveal; render(); },
    async openFirewallSettings() {
      try { await invoke('hotspot_open_firewall'); } catch (error) { m.hotspotError = String(error); render(); }
    },
    /** Opens the setup guide at its first step (Desktop settings > Setup guide). */
    openSetup() {
      m.settingsOpen = false; m.setupOpen = true; m.setupStep = 0; render();
    },
    setSetupStep(step: number) {
      m.setupStep = Math.max(0, Math.min(2, step)); render();
    },
    /** Finished or skipped: not shown again at startup. */
    closeSetup() {
      m.setupOpen = false; save(keys.setupDone, '1'); render();
    },
    setSettingsOpen(open: boolean) {
      m.settingsOpen = open; render();
    },
    setDevicesOpen(open: boolean) {
      m.devicesOpen = open; render();
      if (open) void loadRemembered();
    },
    async copyWebLink() {
      if (!m.status.webUrl) return;
      try { await navigator.clipboard.writeText(m.status.webUrl); message('webCopied'); } catch (error) { showError(error); }
    },
    setHelpOpen(open: boolean) {
      m.helpOpen = open; if (open) m.helpMessage = ''; render();
      if (open) void actions.showHelpTab(m.helpTab);
    },
    async showHelpTab(tab: string) {
      m.helpTab = helpTabs.includes(tab as HelpTab) ? (tab as HelpTab) : 'about';
      render();
      if (m.helpTab === 'changelog' && m.changelogText === null && !changelogRequested) {
        changelogRequested = true;
        try { m.changelogText = String(await invoke('changelog')); } catch (error) { m.changelogText = ''; showError(error); }
        render();
      }
    },
    async openLink(key: LinkKey) {
      m.helpMessage = ''; render();
      try { await invoke('open_link', { key }); } catch (error) { m.helpMessage = translateError(language(), error); render(); }
    },
    checkUpdate: () => checkUpdate(true),
    /** The banner is shown for a found update (unless dismissed), a running install or its error. */
    updateBannerVisible() {
      const u = m.update;
      if (!u.info) return false;
      if (u.phase === 'downloading' || u.phase === 'installing' || (u.phase === 'error' && u.failed === 'install')) return true;
      return u.dismissed !== u.info.version;
    },
    /** Download progress 0..100, or null while the size is unknown. */
    updatePercent(): number | null {
      const { downloaded, total } = m.update;
      return total && total > 0 ? Math.min(100, Math.floor((downloaded / total) * 100)) : null;
    },
    setUpdateDialogOpen(open: boolean) {
      m.update.dialogOpen = open;
      if (open) m.helpOpen = false;
      render();
    },
    dismissUpdate() {
      const u = m.update;
      if (u.info && u.phase !== 'downloading' && u.phase !== 'installing') { u.dismissed = u.info.version; u.dialogOpen = false; }
      render();
    },
    /** Installed copy: download, verify, install and restart. Portable EXE: open the release page. */
    async installUpdate() {
      const u = m.update;
      if (!u.info || u.phase === 'downloading' || u.phase === 'installing' || u.phase === 'checking') return;
      if (u.info.portable) { await actions.openLink('latestRelease'); return; }
      u.phase = 'downloading'; u.downloaded = 0; u.total = null; u.error = ''; u.failed = null; render();
      try {
        const onEvent = channel<UpdateEvent>((event) => {
          if (event.event === 'progress') {
            u.downloaded = Number(event.downloaded) || 0;
            u.total = typeof event.total === 'number' && event.total > 0 ? event.total : null;
          } else if (event.event === 'installing') u.phase = 'installing';
          render();
        });
        await invoke('install_update', { onEvent });
        // Windows exits during installation and the installer restarts the app.
        u.phase = 'installing'; render();
      } catch (error) {
        u.phase = 'error'; u.failed = 'install'; u.error = String(error); u.dialogOpen = true; render();
      }
    },
  };
  return actions;
}
