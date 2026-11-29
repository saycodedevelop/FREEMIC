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
function renderMessage() {
  $('message').textContent = notification ? (notification.error ? translateError(language, notification.error) : t(notification.key, notification.params)) : '';
  $('message').classList.toggle('error', Boolean(notification?.error));
}
function message(key, params) { notification = { key, params }; renderMessage(); }
function showError(error) { notification = { error: String(error) }; renderMessage(); }
function validOutput() { return !selectedOutput || devices.some((d) => d.id === selectedOutput && d.supported); }
function buttons() {
  $('start').disabled = busy || loadingOutputs || running || !validOutput();
  $('stop').disabled = busy || !running;
  $('output-device').disabled = busy || loadingOutputs;
  $('refresh-outputs').disabled = busy || loadingOutputs;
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
function renderState() {
  $('status').textContent = t(running ? 'statusLive' : 'statusOff');
  $('status').classList.toggle('live', running);
  $('addresses').textContent = state.addresses.join(' / ') || t('addressesEmpty');
  $('output').textContent = state.output || t('defaultOutput');
  $('count').textContent = `${state.microphones.length} / 2`;
  $('microphones').replaceChildren();
  if (!state.microphones.length) {
    const empty = document.createElement('p');
    empty.className = 'empty'; empty.textContent = t('microphonesEmpty');
    $('microphones').append(empty);
  }
  state.microphones.forEach((ip, index) => {
    const mic = document.createElement('div'); mic.className = 'mic';
    mic.textContent = t('micLabel', { number: index + 1, ip }); $('microphones').append(mic);
  });
  const format = new Intl.NumberFormat(language);
  $('packets').textContent = t('packets', { packets: format.format(state.packets), dropped: format.format(state.dropped) });
  $('warning').textContent = state.warning ? translateError(language, state.warning) : '';
  buttons();
}
function applyLanguage() {
  language = resolveLanguage(languageChoice, navigator.language);
  document.documentElement.lang = language;
  document.title = t('appTitle');
  $('language').value = languageChoice;
  document.querySelectorAll('[data-i18n]').forEach((node) => { node.textContent = t(node.dataset.i18n); });
  renderOutputs(); renderState(); renderMessage();
}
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
  save('karaokelink.language', languageChoice); applyLanguage();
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
$('refresh-outputs').addEventListener('click', loadOutputs);
$('start').addEventListener('click', () => action('start_host'));
$('stop').addEventListener('click', () => action('stop_host'));
$('gain').addEventListener('input', async (event) => {
  const value = Number(event.target.value); $('gain-value').textContent = `${value}%`;
  try { await invoke('set_gain', { gain: value / 100 }); } catch (error) { showError(error); }
});
$('music-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try { await invoke('open_music', { url: $('music-url').value.trim() }); } catch (error) { showError(error); }
});
async function poll() { await refresh(); setTimeout(poll, 700); }
async function initialize() {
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
