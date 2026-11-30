import { useEffect, useReducer, useRef } from 'react';
import { languageChoices, resolveLanguage, translate, translateError, type Language, type LanguageChoice, type MessageKey, type Params } from './i18n';
import { channels, invoke, type Channel, type DesktopInfo, type HostStatus, type OutputDevice } from './tauri';
import { keys, load, save } from './storage';

export type HelpTab = 'about' | 'manual' | 'changelog';
export const helpTabs: HelpTab[] = ['about', 'manual', 'changelog'];
export const linkKeys = ['project', 'releases', 'webMic'] as const;
type Notification = { key: MessageKey; params?: Params } | { error: string } | null;

/** How long a local fader/mute change wins over polled status while the PC applies it. */
export const OVERRIDE_MS = 1500;
const POLL_MS = 700;

interface Model {
  languageChoice: LanguageChoice;
  busy: boolean;
  loadingOutputs: boolean;
  running: boolean;
  status: HostStatus;
  devices: OutputDevice[];
  selectedOutput: string;
  notification: Notification;
  trayEnabled: boolean;
  lowLatency: boolean;
  micMuted: boolean;
  masterGain: number;
  maxMicrophones: number;
  appVersion: string;
  helpOpen: boolean;
  helpTab: HelpTab;
  helpMessage: string;
  changelogText: string | null;
  startupError: string | null;
  overrides: Record<number, { gain?: number; muted?: boolean; until: number }>;
}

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
    trayEnabled: load(keys.tray, '1') !== '0',
    // Low-latency PC playout is the default; stable mode is the fallback if audio crackles.
    lowLatency: load(keys.lowLatency, '1') !== '0',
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
  };
}

declare global {
  interface Window { KaraokeBoot?: { report?: (detail: string) => void } }
}

/** All dashboard state and Tauri calls. A mutable model plus explicit re-render keeps async
 * flows (startup, polling, Host switch) free of stale closures, like the 0.4 dashboard. */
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
    try {
      m.status = await invoke<HostStatus>('host_status');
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
    try { await invoke('configure_tray', { enabled: m.trayEnabled, language: language() }); } catch (error) { showError(error); }
  }
  async function syncLatency() {
    try { await invoke('set_low_latency', { enabled: m.lowLatency }); } catch (error) { showError(error); }
  }

  async function poll() {
    if (disposed) return;
    await refresh();
    if (!disposed) pollTimer = setTimeout(poll, POLL_MS);
  }

  async function initialize() {
    await syncTray();
    await syncLatency();
    try {
      const info = await invoke<DesktopInfo>('desktop_info');
      m.appVersion = info?.version ? String(info.version) : '';
      if (Number.isInteger(info?.maxMicrophones) && (info.maxMicrophones as number) > 0) m.maxMicrophones = info.maxMicrophones as number;
      // A reloaded dashboard shows a mute that is still applied in this app session.
      m.micMuted = info?.micMuted === true;
      if (typeof info?.gain === 'number' && Number.isFinite(info.gain)) m.masterGain = Math.round(Math.max(0, Math.min(2, info.gain)) * 100);
      render();
    } catch (error) { showError(error); }
    const [statusReady, outputsReady] = await Promise.all([refresh(), loadOutputs()]);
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

  function channelView(channel: Channel): Channel {
    const override = m.overrides[channel.slot];
    if (!override || Date.now() > override.until) return channel;
    return { ...channel, gain: override.gain ?? channel.gain, muted: override.muted ?? channel.muted };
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
      return () => { disposed = true; clearTimeout(pollTimer); pollTimer = undefined; };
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
    async setTray(enabled: boolean) {
      m.trayEnabled = enabled; save(keys.tray, enabled ? '1' : '0'); render(); await syncTray();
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
    async openLink(key: (typeof linkKeys)[number]) {
      m.helpMessage = ''; render();
      try { await invoke('open_link', { key }); } catch (error) { m.helpMessage = translateError(language(), error); render(); }
    },
  };
  return actions;
}
