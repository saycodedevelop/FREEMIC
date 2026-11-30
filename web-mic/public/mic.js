(() => {
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.hash.slice(1));
  const previous = history.state || {};
  const hosts = (params.get('hosts') || previous.hosts || '').split(',').filter(Boolean).slice(0, 8);
  const port = Number(params.get('port') || previous.port || 40103);
  const key = params.get('key') || previous.key || '';
  function privateIPv4(host) {
    const parts = host.split('.'); if (parts.length !== 4 || !parts.every(v => /^\d{1,3}$/.test(v) && Number(v) <= 255 && String(Number(v)) === v)) return false;
    const [a,b] = parts.map(Number); return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  const validRoom = hosts.length > 0 && hosts.every(privateIPv4) && Number.isInteger(port) && port >= 1024 && port <= 65535 && /^[0-9a-f]{64}$/.test(key);
  if (validRoom) history.replaceState({ hosts: hosts.join(','), port, key }, '', location.pathname);
  let endpoint = '';
  const messages = WebMicMessages;
  let language = (navigator.language || 'en').toLowerCase().startsWith('zh') ? 'zh-CN' : (navigator.language || 'en').split('-')[0];
  try { language = localStorage.getItem('karaokelink.webLanguage') || language; } catch {}
  if (!messages[language]) language = 'en';
  let status = validRoom ? 'ready' : 'scan';
  let problem = '';
  let generation = 0, active = false, muted = false, session = 0, sequence = 0, timestamp = 0;
  let media, context, processor, peer, channel, interval, abort, wake, identity, relay;
  let build = { version: 'dev', commit: '' }, changelog = null, changelogRequest = null;
  // The per-packet path (200/s) does no DOM work: gain is cached and the meter is drawn at most
  // once per animation frame, so main-thread layout cannot delay sending audio.
  let gain = Number($('gain').value) / 100, levelPeak = 0, levelFrame = 0;
  function drawLevel() { levelFrame = 0; $('level').value = muted ? 0 : Math.min(levelPeak, 1); levelPeak = 0; }
  function showLevel(peak) {
    levelPeak = Math.max(levelPeak, peak);
    if (!levelFrame && window.requestAnimationFrame) levelFrame = requestAnimationFrame(drawLevel);
  }
  function clearLevel() { if (levelFrame) cancelAnimationFrame(levelFrame); levelFrame = 0; levelPeak = 0; $('level').value = 0; }
  const t = (name) => messages[language][name] || messages.en[name] || name;
  function render() {
    document.documentElement.lang = language; $('language').value = language;
    document.querySelectorAll('[data-t]').forEach((node) => { node.textContent = t(node.dataset.t); });
    $('status').textContent = t(muted && status === 'live' ? 'muted' : status);
    $('status').classList.toggle('live', status === 'live');
    $('start').disabled = active || !validRoom; $('stop').disabled = !active; $('mute').disabled = status !== 'live';
    $('mute').textContent = t(muted ? 'unmute' : 'mute'); $('message').textContent = problem ? t(problem) : '';
    renderInfo();
  }
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  // AbortSignal.any is Safari 17.4+; fall back to a manual combination on older WebKit.
  function anySignal(signals) {
    if (AbortSignal.any) return AbortSignal.any(signals);
    const controller = new AbortController();
    for (const signal of signals) { if (signal.aborted) { controller.abort(signal.reason); break; } signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true }); }
    return controller.signal;
  }
  function timeoutSignal(ms) { if (AbortSignal.timeout) return AbortSignal.timeout(ms); const controller = new AbortController(); setTimeout(() => controller.abort(), ms); return controller.signal; }
  function token() { return [...crypto.getRandomValues(new Uint8Array(32))].map((value) => value.toString(16).padStart(2, '0')).join(''); }
  async function localRequest(base, path, method = 'GET', value, signal = abort?.signal, secret = identity?.secret) {
    // Direct probes fail fast (2.5 s) so browsers that cannot reach the LAN host fall back to the relay quickly.
    const timeout = timeoutSignal(method === 'POST' ? 15000 : method === 'GET' ? 2500 : 5000);
    const response = await fetch(base + path, { method, mode: 'cors', cache: 'no-store', targetAddressSpace: new URL(base).hostname.startsWith('127.') ? 'loopback' : 'local', headers: { Authorization: 'Bearer ' + key, ...(secret ? { 'X-Peer-Secret': secret } : {}), ...(value ? { 'Content-Type': 'application/json' } : {}) }, ...(value ? { body: JSON.stringify(value) } : {}), signal: signal ? anySignal([signal, timeout]) : timeout });
    const result = await response.json(); if (!response.ok) throw new Error(result.error || 'localNetwork'); return result;
  }
  async function findHost() {
    const probes = new AbortController();
    try {
      return await Promise.any(hosts.map(async host => {
        const base = 'http://' + host + ':' + port;
        const result = await localRequest(base, '/health', 'GET', null, anySignal([abort.signal, probes.signal]));
        if (!result.ok || result.protocol !== 'KaraokeLink/1') throw new Error('offline');
        return base;
      }));
    } catch { throw new Error('localNetwork'); } finally { probes.abort(); }
  }
  async function awake() { if (wake && !wake.released) return; if (active && navigator.wakeLock && document.visibilityState === 'visible') { try { wake = await navigator.wakeLock.request('screen'); } catch {} } }
  async function stop(reason = '') {
    const oldIdentity = identity; identity = null; generation++; active = false; session = 0;
    clearInterval(interval); abort?.abort();
    try { if (channel?.readyState === 'open') channel.send(JSON.stringify({ type: 'bye' })); } catch {}
    channel?.close(); peer?.close(); media?.getTracks().forEach((track) => track.stop()); processor?.disconnect();
    // Tell the host before any await so it also goes out from pagehide.
    relay?.close(); relay = null;
    if (oldIdentity?.created && oldIdentity.endpoint) { localRequest(oldIdentity.endpoint, '/peers/' + oldIdentity.id, 'DELETE', null, null, oldIdentity.secret).catch(() => {}); }
    else if (oldIdentity?.created && oldIdentity.viaRelay) { KaraokeRelay.send(key, { type: 'bye', id: oldIdentity.id, secret: oldIdentity.secret }).catch(() => {}); }
    const oldContext = context; context = null; if (oldContext) { try { await oldContext.close(); } catch {} }
    if (wake) { try { await wake.release(); } catch {} wake = null; }
    status = reason ? 'offline' : 'stopped'; problem = reason; muted = false; clearLevel(); render();
  }
  function encode(samples) {
    let peak = 0;
    for (const value of samples) peak = Math.max(peak, Math.abs(value * gain));
    showLevel(muted ? 0 : peak);
    const seq = sequence++ >>> 0, clock = timestamp >>> 0; timestamp = (timestamp + 240) >>> 0;
    if (!session || channel?.readyState !== 'open' || channel.bufferedAmount > 8192) return;
    const bytes = new ArrayBuffer(504), view = new DataView(bytes);
    view.setUint32(0, 0x4b4c4131); view.setUint32(4, session); view.setUint32(8, seq); view.setUint32(12, clock);
    view.setUint32(16, 48000); view.setUint16(20, 240); view.setUint8(22, 1); view.setUint8(23, 1);
    for (let i = 0; i < 240; i++) { const sample = muted ? 0 : Math.max(-1, Math.min(1, samples[i] * gain)); view.setInt16(24 + i * 2, Math.round(sample * (sample < 0 ? 32768 : 32767))); }
    channel.send(bytes);
  }
  async function gather(connection) {
    const deadline = Date.now() + 8000;
    while (connection.iceGatheringState !== 'complete') { if (!active || Date.now() > deadline) throw new Error('timeout'); await sleep(30); }
  }
  async function start() {
    if (active) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { problem = 'https'; render(); return; }
    active = true; muted = false; problem = ''; status = 'connecting'; render();
    const epoch = ++generation;
    abort = new AbortController(); identity = { id: crypto.randomUUID(), secret: token(), created: false };
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      // 'interactive' asks for the smallest safe audio buffers (the default on most browsers,
      // explicit so none picks a larger 'balanced'/'playback' one).
      try { context = new Audio({ sampleRate: 48000, latencyHint: 'interactive' }); }
      catch { try { context = new Audio({ latencyHint: 'interactive' }); } catch { context = new Audio(); } }
      const resumed = context.resume();
      // Direct LAN first (Chrome on Android). If the browser cannot reach the host (Safari
      // blocks https->http LAN requests as mixed content), pair through the encrypted relay;
      // audio still goes directly over the LAN with WebRTC either way. The relay
      // subscription is opened before capture so an unreachable relay never starts the mic.
      try { endpoint = await findHost(); identity.endpoint = endpoint; }
      catch {
        if (epoch !== generation) return;
        endpoint = ''; identity.endpoint = '';
        let pairing; try { pairing = await KaraokeRelay.session(key, identity.id); } catch { throw new Error('relay'); }
        if (epoch !== generation) { pairing.close(); return; }
        relay = pairing; identity.viaRelay = true;
      }
      if (epoch !== generation) return;
      const capture = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
      if (epoch !== generation) { capture.getTracks().forEach((track) => track.stop()); return; }
      media = capture; await resumed;
      if (!context.audioWorklet || !window.AudioWorkletNode) throw new Error('unsupported');
      await context.audioWorklet.addModule('pcm-worklet.js');
      processor = new AudioWorkletNode(context, 'karaokelink-pcm');
      processor.port.onmessage = (event) => { if (epoch === generation) encode(new Float32Array(event.data)); };
      const silence = context.createGain(); silence.gain.value = 0;
      context.createMediaStreamSource(media).connect(processor); processor.connect(silence).connect(context.destination);
      peer = new RTCPeerConnection({ iceServers: [] });
      channel = peer.createDataChannel('pcm', { ordered: false, maxRetransmits: 0 }); channel.binaryType = 'arraybuffer';
      channel.onmessage = (event) => {
        if (epoch !== generation || typeof event.data !== 'string') return;
        let value; try { value = JSON.parse(event.data); } catch { return; }
        if (value.error) { stop(value.error === 'full' ? 'full' : 'connection'); return; }
        if (Number.isInteger(value.session) && value.session > 0 && value.session <= 2147483647) {
          session = value.session; status = 'live'; render(); awake();
        }
      };
      channel.onopen = () => { interval = setInterval(() => { if (channel.readyState === 'open') channel.send(JSON.stringify({ type: 'ping' })); }, 1000); };
      channel.onclose = () => { if (epoch === generation) stop('connection'); };
      peer.onconnectionstatechange = () => { if (epoch === generation && peer.connectionState === 'failed') stop('connection'); };
      await peer.setLocalDescription(await peer.createOffer()); await gather(peer);
      if (epoch !== generation) return;
      identity.created = true;
      const answer = endpoint ? await localRequest(endpoint, '/connect', 'POST', { id: identity.id, secret: identity.secret, offer: peer.localDescription.sdp }) : await relayConnect(peer.localDescription.sdp);
      if (epoch !== generation) return;
      await peer.setRemoteDescription({ type: 'answer', sdp: answer.answer });
      const deadline = Date.now() + 15000;
      while (epoch === generation && status !== 'live' && Date.now() < deadline) await sleep(100);
      if (epoch === generation && status !== 'live') throw new Error('timeout');
    } catch (error) {
      if (epoch !== generation) return;
      const reason = ['NotAllowedError', 'SecurityError'].includes(error.name) ? 'permission' : error.name === 'NotFoundError' ? 'device' : ['full', 'offline', 'timeout', 'unsupported', 'localNetwork', 'relay', 'relayTimeout'].includes(error.message) ? error.message : 'connection';
      await stop(reason);
    }
  }
  async function relayConnect(offer) {
    const pairing = relay, request = { type: 'connect', id: identity.id, secret: identity.secret, z: KaraokeRelay.canCompress() ? 1 : 0 };
    let reply;
    try { reply = await pairing.request({ ...request, offer }); }
    catch (error) {
      if (error.message !== 'size') throw error;
      // Still too large after compression: drop ICE-TCP candidates (the host uses UDP).
      const udpOnly = offer.split('\r\n').filter(line => !/^a=candidate:\S+ \d+ tcp /i.test(line)).join('\r\n');
      reply = await pairing.request({ ...request, offer: udpOnly }).catch(error => { throw new Error(error.message === 'size' ? 'connection' : error.message); });
    }
    pairing.close(); // the reply topic is only needed for this one answer
    if (reply.type === 'error') throw new Error(['full', 'offline'].includes(reply.error) ? reply.error : 'connection');
    if (reply.type !== 'answer' || typeof reply.answer !== 'string') throw new Error('connection');
    return reply;
  }
  $('start').addEventListener('click', start); $('stop').addEventListener('click', () => stop());
  $('mute').addEventListener('click', () => { muted = !muted; render(); });
  $('gain').addEventListener('input', (event) => { gain = Number(event.target.value) / 100; $('gain-value').textContent = event.target.value + '%'; });
  $('language').addEventListener('change', (event) => { language = messages[event.target.value] ? event.target.value : 'en'; try { localStorage.setItem('karaokelink.webLanguage', language); } catch {} render(); });
  document.addEventListener('visibilitychange', awake); window.addEventListener('pagehide', () => stop());
  const prefixed = (version) => (/^\d/.test(version) ? 'v' : '') + version;
  const versionLabel = () => prefixed(build.version);
  async function bundled(path) { const response = await fetch(path, { cache: 'no-store' }); if (!response.ok) throw new Error(path); return response.text(); }
  function renderInfo() {
    $('about-version').textContent = versionLabel() + (build.commit ? ' (' + build.commit + ')' : '');
    const body = $('changelog-body'); body.replaceChildren();
    const releases = (changelog || []).filter(release => release.sections.some(section => section.items.length));
    if (!releases.length) { const note = document.createElement('p'); note.textContent = t(changelog ? 'changelogMissing' : 'changelogLoading'); body.append(note); return; }
    for (const release of releases) {
      const section = document.createElement('section'), heading = document.createElement('h3');
      heading.textContent = release.unreleased ? t('latest').replace('{version}', versionLabel()) : prefixed(release.version) +(release.title ? ' — ' + release.title : '');
      section.append(heading);
      for (const part of WebMicChangelog.localize(release, language)) {
        if (!part.items.length) continue;
        if (part.heading) { const title = document.createElement('h4'); title.textContent = part.heading; section.append(title); }
        const list = document.createElement('ul');
        for (const item of part.items) { const entry = document.createElement('li'); entry.textContent = item; list.append(entry); }
        section.append(list);
      }
      body.append(section);
    }
  }
  function loadChangelog() {
    changelogRequest ||= bundled('changelog.md').then(text => WebMicChangelog.parse(text)).catch(() => []).then(value => { changelog = value; render(); });
  }
  bundled('version.json').then(text => {
    const value = JSON.parse(text);
    if (typeof value.version === 'string' && /^[\w.+-]{1,40}$/.test(value.version)) build = { version: value.version, commit: typeof value.commit === 'string' && /^[0-9a-f]{7,12}$/.test(value.commit) ? value.commit : '' };
    render();
  }).catch(() => {});
  document.querySelectorAll('[data-dialog]').forEach(button => button.addEventListener('click', () => {
    const dialog = $(button.dataset.dialog); if (dialog.id === 'changelog-dialog') loadChangelog();
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
  }));
  document.querySelectorAll('dialog').forEach(dialog => {
    const close = () => { if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open'); };
    dialog.querySelector('[data-close]').addEventListener('click', close);
    dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  });
  render();
})();
