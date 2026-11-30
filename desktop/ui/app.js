(() => {
const $ = (id) => document.getElementById(id);
const invoke = window.__TAURI__.core.invoke;
const { resolveLanguage, translate, translateError } = KaraokeI18n;
function saved(key, fallback) { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } }
function save(key, value) { try { localStorage.setItem(key, value); } catch { /* Storage may be unavailable. */ } }
const languages = ['system', 'th', 'en', 'zh-CN', 'vi', 'id'];
let languageChoice = saved('karaokelink.language', 'system');
if (!languages.includes(languageChoice)) languageChoice = 'system';
let language = resolveLanguage(languageChoice, navigator.language);
const t = (key, params) => translate(language, key, params);
let busy = true;
let loadingOutputs = true;
let running = false;
let state = { addresses: [], microphones: [], output: '', packets: 0, dropped: 0 };
let devices = [];
let selectedOutput = saved('karaokelink.output', '');
let notification = null;
let trayEnabled = saved('karaokelink.tray', '1') !== '0';
// Low-latency PC playout is the default; stable mode is the fallback if audio crackles.
let lowLatency = saved('karaokelink.lowLatency', '1') !== '0';
// Master mute of all microphones on the PC output. Deliberately not saved: microphones are
// audible after every app launch. The PC keeps it across Host restarts and output changes.
let micMuted = false;
let lastQr = '';
let maxMicrophones = 8;
let appVersion = '';
let helpTab = 'about';
let changelogText = null;
const helpTabs = ['about', 'manual', 'changelog'];
const links = ['project', 'releases', 'webMic'];
function renderMessage() {
  $('message').textContent = notification ? (notification.error ? translateError(language, notification.error) : t(notification.key, notification.params)) : '';
  $('message').classList.toggle('error', Boolean(notification?.error));
  $('message').title = $('message').textContent;
}
function message(key, params) { notification = { key, params }; renderMessage(); }
function showError(error) { notification = { error: String(error) }; renderMessage(); }
function validOutput() { return !selectedOutput || devices.some((d) => d.id === selectedOutput && d.supported); }
function buttons() {
  // One Host switch: Off -> start (needs a usable output), On -> stop. A manual stop stays stopped.
  $('host-switch').disabled = busy || (!running && (loadingOutputs || !validOutput()));
  $('host-switch').setAttribute?.('aria-busy', String(busy));
  $('output-device').disabled = busy || loadingOutputs;
  $('refresh-outputs').disabled = busy || loadingOutputs;
  $('copy-web').disabled = !running || !state.webUrl;
}
function renderOutputs() {
  const select = $('output-device');
  select.replaceChildren();
  const add = (value, text, disabled = false) => {
    const option = document.createElement('option');
    option.value = value; option.textContent = text; option.disabled = disabled;
    select.append(option);
  };
  add('', t('defaultOutput'));
  devices.forEach((d) => add(d.id, d.supported ? d.name : `${d.name} (${t('outputUnsupportedSuffix')})`, !d.supported));
  if (selectedOutput && !devices.some((d) => d.id === selectedOutput)) {
    add(selectedOutput, t('outputMissing', { name: selectedOutput.slice(selectedOutput.indexOf(':') + 1) }), true);
  }
  select.value = selectedOutput;
  buttons();
}
function renderSwitch(id, on) {
  $(id).setAttribute?.('aria-checked', String(on));
  $(`${id}-state`).textContent = t(on ? 'switchOn' : 'switchOff');
}
function renderMute() {
  renderSwitch('mic-sound', !micMuted);
  $('muted-badge').hidden = !micMuted;
  $('microphones').classList.toggle('muted', micMuted);
}
function renderState() {
  renderSwitch('host-switch', running);
  renderMute();
  $('status').textContent = t(running ? 'statusLive' : 'statusOff');
  $('status').classList.toggle('live', running);
  $('addresses').textContent = state.addresses.join(' / ') || t('addressesEmpty');
  $('output').textContent = state.output || t('defaultOutput');
  $('count').textContent = `${state.microphones.length} / ${maxMicrophones}`;
  $('microphones').replaceChildren();
  const peers = state.peers || state.microphones.map((ip, index) => ({ slot: index + 1, kind: 'android', address: ip, level: 0 }));
  for (let slot = 1; slot <= maxMicrophones; slot++) {
    const peer = peers.find((value) => value.slot === slot);
    const card = document.createElement('div'); card.className = `mic-card${peer ? ' connected' : ''}`;
    const heading = document.createElement('div'); heading.className = 'mic-heading';
    const name = document.createElement('span'); name.textContent = t('micSlot', { number: slot }); heading.append(name);
    const kind = document.createElement('span'); kind.className = 'mic-kind'; kind.textContent = peer ? t(peer.kind === 'browser' ? 'webDevice' : 'androidDevice') : ''; heading.append(kind);
    const meta = document.createElement('div'); meta.className = 'mic-meta';
    const where = document.createElement('span'); where.textContent = peer ? (peer.address || t('connected')) : t('waitingMic'); meta.append(where);
    meta.title = where.textContent;
    if (peer && peer.bufferMs > 0) {
      const latency = document.createElement('span'); latency.className = 'mic-latency';
      latency.textContent = t('micBuffer', { ms: peer.bufferMs }); meta.append(latency);
      meta.title = `${where.textContent} · ${t('micBufferTitle', { ms: peer.bufferMs })}`;
    }
    const level = document.createElement('progress'); level.max = 1; level.value = peer ? Math.max(0, Math.min(1, peer.level || 0)) : 0;
    card.append(heading); card.append(meta); card.append(level); $('microphones').append(card);
  }
  const seconds = Math.floor((state.uptimeMs || 0) / 1000);
  $('uptime').textContent = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map((part) => String(part).padStart(2, '0')).join(':');
  $('output').title = state.output || t('defaultOutput');
  $('addresses').title = state.addresses.join(' / ');
  const webKey = !running ? 'webOff' : state.webState === 'ready' ? 'webReady' : state.webState === 'retrying' ? 'webRetry' : 'webPreparing';
  $('web-status').textContent = t(webKey); $('web-status').classList.toggle('live', running && state.webState === 'ready');
  const hasQr = Boolean(running && state.webQrSvg && state.webUrl);
  $('web-qr').hidden = !hasQr; $('web-placeholder').hidden = hasQr; $('web-placeholder').textContent = t(webKey);
  if (hasQr && lastQr !== state.webQrSvg) { $('web-qr').src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(state.webQrSvg); lastQr = state.webQrSvg; }
  // The iPhone relay is optional: when it is unreachable show a soft note, never an error state.
  $('web-error').textContent = state.webError ? translateError(language, state.webError) : running && state.webState === 'ready' && state.webRelay === 'offline' ? t('webRelayOffline') : '';
  $('web-error').title = $('web-error').textContent;
  const format = new Intl.NumberFormat(language);
  $('packets').textContent = t('packets', { packets: format.format(state.packets), dropped: format.format(state.dropped) });
  $('output-buffer').textContent = running && state.outputBufferMs > 0 ? t('outputBuffer', { ms: format.format(Math.round(state.outputBufferMs * 10) / 10) }) : '';
  $('warning').textContent = state.warning ? translateError(language, state.warning) : '';
  buttons();
}
function applyLanguage() {
  language = resolveLanguage(languageChoice, navigator.language);
  document.documentElement.lang = language;
  document.title = t('appTitle');
  $('language').value = languageChoice;
  document.querySelectorAll('[data-i18n]').forEach((node) => { node.textContent = t(node.dataset.i18n); });
  $('minimize-tray').checked = trayEnabled;
  $('low-latency').checked = lowLatency;
  renderOutputs(); renderState(); renderMessage(); renderHelp();
}
function renderChangelog() {
  const list = $('changelog-list');
  list.replaceChildren();
  const releases = changelogText ? KaraokeChangelog.entries(changelogText, language) : [];
  if (!releases.length) {
    const empty = document.createElement('p'); empty.className = 'hint';
    empty.textContent = changelogText === null ? t('working') : t('changelogEmpty');
    list.append(empty); return;
  }
  for (const release of releases) {
    const section = document.createElement('section'); section.className = `release${release.latest ? ' latest' : ''}`;
    const title = document.createElement('h3');
    title.textContent = release.latest ? t('changelogLatest', { version: appVersion || '?' }) : `v${release.version}${release.suffix ? ` ${release.suffix}` : ''}`;
    section.append(title);
    for (const group of release.groups) {
      if (group.heading) { const heading = document.createElement('h4'); heading.textContent = group.heading; section.append(heading); }
      const items = document.createElement('ul');
      for (const text of group.items) { const item = document.createElement('li'); item.textContent = text; items.append(item); }
      section.append(items);
    }
    list.append(section);
  }
}
function renderHelp() {
  $('about-version').textContent = t('aboutVersion', { version: appVersion || '?' });
  for (const tab of helpTabs) {
    const selected = tab === helpTab;
    $(`tab-${tab}`).classList.toggle('active', selected);
    $(`tab-${tab}`).setAttribute?.('aria-selected', String(selected));
    $(`pane-${tab}`).hidden = !selected;
  }
  if (helpTab === 'changelog') renderChangelog();
}
async function showHelpTab(tab) {
  helpTab = helpTabs.includes(tab) ? tab : 'about';
  $('help-body').scrollTop = 0;
  renderHelp();
  if (helpTab === 'changelog' && changelogText === null) {
    try { changelogText = String(await invoke('changelog')); } catch (error) { changelogText = ''; showError(error); }
    if (helpTab === 'changelog') renderChangelog();
  }
}
function openHelp(tab = helpTab) {
  $('help').hidden = false; $('help-message').textContent = '';
  showHelpTab(tab); $('help-close').focus?.();
}
function closeHelp() { $('help').hidden = true; $('help-open').focus?.(); }
async function refresh() {
  try {
    state = await invoke('host_status'); running = state.running;
    if (running && !busy && typeof state.outputId === 'string' && state.outputId !== selectedOutput) {
      selectedOutput = state.outputId; save('karaokelink.output', selectedOutput); renderOutputs();
    }
    if (state.error) showError(state.error);
    renderState();
    return true;
  } catch (error) { showError(error); return false; }
}
async function loadOutputs() {
  loadingOutputs = true; buttons();
  try { devices = await invoke('list_outputs'); return true; }
  catch (error) { showError(error); return false; }
  finally { loadingOutputs = false; renderOutputs(); }
}
async function action(command) {
  if (busy) return;
  busy = true; buttons(); message('working');
  try {
    await invoke(command, command === 'start_host' ? { outputId: selectedOutput } : {});
    message(command === 'start_host' ? 'started' : 'stopped');
  } catch (error) { showError(error); }
  finally { busy = false; await refresh(); buttons(); }
}
$('language').addEventListener('change', (event) => {
  languageChoice = languages.includes(event.target.value) ? event.target.value : 'system';
  save('karaokelink.language', languageChoice); applyLanguage(); syncTray();
});
$('output-device').addEventListener('change', async (event) => {
  const previous = selectedOutput;
  const requested = event.target.value;
  if (!running) { selectedOutput = requested; save('karaokelink.output', requested); buttons(); return; }
  busy = true; buttons(); message('working');
  try {
    await invoke('select_output', { outputId: requested });
    selectedOutput = requested; save('karaokelink.output', requested); message('outputChanged');
  } catch (error) { selectedOutput = previous; showError(error); }
  finally { busy = false; renderOutputs(); await refresh(); }
});
async function syncTray() {
  try { await invoke('configure_tray', { enabled: trayEnabled, language }); } catch (error) { showError(error); }
}
$('minimize-tray').addEventListener('change', async (event) => {
  trayEnabled = event.target.checked; save('karaokelink.tray', trayEnabled ? '1' : '0'); await syncTray();
});
async function syncLatency() {
  try { await invoke('set_low_latency', { enabled: lowLatency }); } catch (error) { showError(error); }
}
$('low-latency').addEventListener('change', async (event) => {
  lowLatency = event.target.checked; save('karaokelink.lowLatency', lowLatency ? '1' : '0'); await syncLatency();
});
$('copy-web').addEventListener('click', async () => {
  if (!state.webUrl) return;
  try { await navigator.clipboard.writeText(state.webUrl); message('webCopied'); } catch (error) { showError(error); }
});
$('help-open').addEventListener('click', () => openHelp());
$('help-close').addEventListener('click', closeHelp);
$('help').addEventListener('click', (event) => { if (event.target === $('help')) closeHelp(); });
window.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !$('help').hidden) closeHelp(); });
for (const tab of helpTabs) $(`tab-${tab}`).addEventListener('click', () => showHelpTab(tab));
for (const key of links) {
  $(`link-${key}`).addEventListener('click', async () => {
    $('help-message').textContent = '';
    try { await invoke('open_link', { key }); } catch (error) { $('help-message').textContent = translateError(language, String(error)); }
  });
}
$('refresh-outputs').addEventListener('click', loadOutputs);
$('host-switch').addEventListener('click', () => action(running ? 'stop_host' : 'start_host'));
$('mic-sound').addEventListener('click', async () => {
  const previous = micMuted;
  micMuted = !micMuted; renderMute();
  try { await invoke('set_mic_muted', { muted: micMuted }); message(micMuted ? 'micMutedMessage' : 'micUnmutedMessage'); }
  catch (error) { micMuted = previous; renderMute(); showError(error); }
});
$('gain').addEventListener('input', async (event) => {
  const value = Number(event.target.value); $('gain-value').textContent = `${value}%`;
  try { await invoke('set_gain', { gain: value / 100 }); } catch (error) { showError(error); }
});
async function poll() { await refresh(); setTimeout(poll, 700); }
async function initialize() {
  await syncTray();
  await syncLatency();
  try {
    const info = await invoke('desktop_info');
    appVersion = info?.version ? String(info.version) : '';
    if (Number.isInteger(info?.maxMicrophones) && info.maxMicrophones > 0) maxMicrophones = info.maxMicrophones;
    // A reloaded dashboard shows a mute that is still applied in this app session.
    micMuted = info?.micMuted === true;
    $('app-version').textContent = appVersion ? `v${appVersion}` : '';
    renderState(); renderHelp();
  } catch (error) { showError(error); }
  const [statusReady, outputsReady] = await Promise.all([refresh(), loadOutputs()]);
  busy = false;
  if (!statusReady || !outputsReady) { renderState(); return; }
  if (running) {
    // A UI reload must not interrupt a running host or overwrite its route.
    selectedOutput = state.outputId ?? selectedOutput;
    save('karaokelink.output', selectedOutput);
    renderOutputs();
    return;
  }
  let fallback = false;
  if (!validOutput()) {
    selectedOutput = '';
    save('karaokelink.output', selectedOutput);
    fallback = true;
  }
  renderOutputs();
  // Start once per app/UI launch. Polling and a manual Stop never restart Host.
  await action('start_host');
  if (fallback && running) message('outputFallback');
}
applyLanguage();
initialize().catch((error) => {
  busy = false; loadingOutputs = false; showError(error); buttons();
}).finally(() => { setTimeout(poll, 700); });

})();
