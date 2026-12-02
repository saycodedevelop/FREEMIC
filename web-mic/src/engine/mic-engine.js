// KaraokeLink web microphone engine: LAN pairing (with the encrypted relay fallback), capture,
// KLA1 packetizing over a WebRTC data channel, mute/gain, level meter, wake lock and
// diagnostics. Framework-agnostic: it never touches the DOM. The UI subscribes to coarse state
// changes (status/problem/active/muted, a handful per session) and registers a meter sink that
// is called at most once per animation frame; the per-packet path (200/s) does no UI work.
// Status: ready/scan/appQr -> connecting -> live; rejoin (kicked by the PC, counting down);
// reconnecting (0.8.5: the live link dropped, pairing again by itself); stopped/offline.
import { KaraokeRelay } from './relay.js';
import { helloMessage, micName, setMicName } from './identity.js';
import { createMeasure } from './measure.js';
import { createChannelSync } from './channel-sync.js';
import { createCountdown, parseKick } from './rejoin.js';
import { createLinkWatch, createRetryWindow, RETRY_MS } from './reconnect.js';

export const ERROR_KEYS = ['full', 'offline', 'timeout', 'unsupported', 'localNetwork', 'relay', 'relayTimeout'];

/**
 * @param {{ hosts: string[], port: number, key: string, valid: boolean, app?: boolean }} room
 */
export function createMicEngine(room) {
  const { hosts, port, key } = room;
  const validRoom = room.valid;
  let endpoint = '';
  // A camera that opened an Android main device's QR here gets told to use the app instead.
  let status = validRoom ? 'ready' : room.app ? 'appQr' : 'scan';
  let problem = '';
  let generation = 0, active = false, muted = false, session = 0, sequence = 0, timestamp = 0, helloSession = 0;
  // link: counts WebRTC links within one microphone run (generation), so a link dropped after a
  // kick never touches the next one; the capture keeps running across links.
  let link = 0, rejoinTimer = 0;
  // The PC disconnected this microphone: seconds until it lets this browser in again.
  const countdown = createCountdown();
  // 0.8.5: the live link's pongs and state, and the 2-minute retry window after it dropped.
  const watch = createLinkWatch();
  const retry = createRetryWindow();
  let media, context, processor, worker, peer, channel, interval, abort, wake, identity, relay;
  // Diagnostics (shown on demand): the capture path and per-second transport/capture timings.
  // encode() only updates these counters; the UI reads a snapshot once a second while open.
  let diag = {};
  const resetDiag = () => { diag = { path: '', settings: null, format: null, rtt: NaN, rttMin: NaN, ageSum: 0, ageCount: 0, ageMax: 0, queueMax: 0, window: null }; };
  resetDiag();
  const listeners = new Set();
  let snapshot = null;
  function emit() { snapshot = null; for (const listener of listeners) listener(); }
  function getState() {
    return snapshot ||= { status, problem, active, muted, mutedByHost: muted && mutedByHost, channel: channelMix(), validRoom, path: diag.path, name: micName(), measuring, rejoinIn: status === 'rejoin' ? countdown.remaining() : null };
  }
  // This channel's settings on the PC (see channel-sync.js): the PC applies them; the page only
  // asks (in its pings) and shows what the PC reports. null while the PC does not share them.
  const sync = createChannelSync();
  let mutedByHost = false, pingTimer = 0;
  function channelMix() {
    if (!sync.supported()) return null;
    const { gain, bass, treble, reverb, echo } = /** @type {Record<string, number>} */ (sync.state());
    // echo: null when the PC has none (before 0.8): the page hides that control.
    return { gain, bass, treble, reverb, echo: typeof echo === 'number' ? echo : null };
  }
  function ping() {
    clearTimeout(pingTimer); pingTimer = 0;
    try {
      if (channel?.readyState !== 'open') return;
      const set = session ? sync.set() : null;
      channel.send(JSON.stringify({ type: 'ping', t: performance.now(), ...(set ? { set } : {}) }));
    } catch {}
  }
  // A new request goes out at once, or after the 100 ms limit (slider drags).
  function pingSoon() {
    const wait = sync.wait();
    if (wait === null || pingTimer) return;
    if (wait === 0) ping(); else pingTimer = setTimeout(ping, wait);
  }
  // Level meter: gain is cached and the meter sink runs at most once per animation frame.
  let levelPeak = 0, levelFrame = 0, meter = null;
  // The PC is measuring this channel's latency: plain microphone (see measure.js).
  const measure = createMeasure();
  function drawLevel() { levelFrame = 0; meter?.(muted ? 0 : Math.min(levelPeak, 1)); levelPeak = 0; }
  function showLevel(peak) {
    levelPeak = Math.max(levelPeak, peak);
    if (!levelFrame && globalThis.requestAnimationFrame) levelFrame = requestAnimationFrame(drawLevel);
  }
  function clearLevel() { if (levelFrame) cancelAnimationFrame(levelFrame); levelFrame = 0; levelPeak = 0; meter?.(0); }

  const ms = (value, digits = 0) => Number.isFinite(value) ? value.toFixed(digits) + ' ms' : '—';
  /** Rows of [message key, value text] for the diagnostics panel. */
  function getDiagnostics() {
    const settings = diag.settings || {}, format = diag.format, last = diag.window || {};
    const rows = [
      ['diagPath', diag.path ? (diag.path === 'direct' ? 'direct (MediaStreamTrackProcessor)' : diag.path) : '—'],
      ['diagInput', format ? format.sampleRate + ' Hz · ' + format.channels + ' ch · ' + ms(format.frames / format.sampleRate * 1000, 1) : '—'],
      ['diagTrack', [Number.isFinite(settings.latency) ? 'latency ' + ms(settings.latency * 1000, 1) : '', settings.sampleRate ? settings.sampleRate + ' Hz' : ''].filter(Boolean).join(' · ') || '—'],
      ['diagRtt', Number.isFinite(diag.rtt) ? ms(diag.rtt, 1) + ' (min ' + ms(diag.rttMin, 1) + ')' : '—'],
      ['diagQueue', last.queue !== undefined && active ? ms(Math.ceil(last.queue / 504) * 5) : '—'],
    ];
    if (diag.path === 'direct') rows.splice(3, 0, ['diagAge', Number.isFinite(last.age) ? ms(last.age, 1) + ' (max ' + ms(last.ageMax, 1) + ')' : '—']);
    if (diag.path === 'AudioWorklet' && context) rows.splice(3, 0, ['diagContext', 'base ' + ms(context.baseLatency * 1000, 1) + ' · output ' + ms(context.outputLatency * 1000, 1)]);
    return rows;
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
  // Tells the main device who this is, once per session (it names the channel and restores
  // the settings it remembers for this browser; older hosts ignore it).
  function sendHello(force = false) {
    if (!session || channel?.readyState !== 'open' || (!force && helloSession === session)) return;
    helloSession = session;
    try { channel.send(helloMessage()); } catch {}
  }
  // Ends the current WebRTC link and its pairing (the PC frees the peer), keeping the capture.
  function dropLink(bye) {
    link++;
    const oldIdentity = identity; identity = null; session = 0; helloSession = 0;
    clearInterval(interval); interval = 0; abort?.abort();
    try { if (bye && channel?.readyState === 'open') channel.send(JSON.stringify({ type: 'bye' })); } catch {}
    channel?.close(); peer?.close(); channel = null; peer = null;
    // Tell the host before any await so it also goes out from pagehide.
    relay?.close(); relay = null;
    if (oldIdentity?.created && oldIdentity.endpoint) { localRequest(oldIdentity.endpoint, '/peers/' + oldIdentity.id, 'DELETE', null, null, oldIdentity.secret).catch(() => {}); }
    else if (oldIdentity?.created && oldIdentity.viaRelay) { KaraokeRelay.send(key, { type: 'bye', id: oldIdentity.id, secret: oldIdentity.secret }).catch(() => {}); }
    measure.reset(); measuring = false; sync.reset(); clearTimeout(pingTimer); pingTimer = 0;
  }
  function stopCountdown() { countdown.stop(); clearInterval(rejoinTimer); rejoinTimer = 0; }
  async function stop(reason = '') {
    generation++; active = false; stopCountdown(); retry.stop();
    dropLink(true);
    media?.getTracks().forEach((track) => track.stop()); processor?.disconnect();
    worker?.terminate(); worker = null;
    const oldContext = context; context = null; if (oldContext) { try { await oldContext.close(); } catch {} }
    if (wake) { try { await wake.release(); } catch {} wake = null; }
    mutedByHost = false;
    status = reason ? 'offline' : 'stopped'; problem = reason; muted = false; clearLevel(); emit();
  }
  // The PC disconnected this microphone ({"error":"kicked","seconds":N}): drop the link, keep the
  // microphone open, count down and pair again by itself (0: at once). Kicked again after
  // pairing (still blocked): the countdown simply starts over.
  function kicked(seconds) {
    const epoch = generation;
    dropLink(false);
    // A mute of the user's own carries over to the next session; one set by the PC does not.
    muted = muted && !mutedByHost; mutedByHost = false;
    status = 'rejoin'; problem = ''; countdown.start(seconds); clearInterval(rejoinTimer);
    let shown = countdown.remaining();
    const tick = () => {
      if (epoch !== generation || status !== 'rejoin') { stopCountdown(); return; }
      if (countdown.due()) { stopCountdown(); relink(epoch); return; }
      if (countdown.remaining() !== shown) { shown = countdown.remaining(); emit(); }
    };
    rejoinTimer = setInterval(tick, 250);
    emit(); tick();
  }
  async function relink(epoch) {
    status = 'connecting'; emit();
    try { await pair(epoch); if (epoch !== generation) return; await connectLink(epoch); }
    catch (error) { if (epoch === generation) await stop(reasonOf(error)); }
  }
  // The link to the PC dropped (0.8.5). While live: keep the microphone (and its mute) and pair
  // again by itself (reconnect). While reconnecting: that attempt's link died, the loop tries
  // again. Otherwise (a first connection): stop as before.
  function lost(epoch) {
    if (epoch !== generation || !active) return;
    if (status === 'live') {
      dropLink(false);
      status = 'reconnecting'; problem = ''; retry.start(); emit();
      reconnect(epoch);
    } else if (status === 'reconnecting') dropLink(false);
    else if (status !== 'rejoin') stop('connection');
  }
  // Pairs again every RETRY_MS until a new session is live, the PC disconnects this microphone
  // (kicked: its countdown takes over), Stop, or RECONNECT_MS run out.
  async function reconnect(epoch) {
    while (epoch === generation && status === 'reconnecting') {
      try { if (await pair(epoch) && epoch === generation && status === 'reconnecting') await connectLink(epoch); } catch {}
      if (epoch !== generation || status !== 'reconnecting') { if (status === 'live') retry.stop(); return; }
      dropLink(false);
      if (retry.expired()) { await stop('connection'); return; }
      await sleep(RETRY_MS);
    }
  }
  // Per-second snapshot of the counters encode() keeps, taken by the ping timer.
  function rollDiag() {
    const age = diag.ageCount > 0;
    diag.window = { age: age ? diag.ageSum / diag.ageCount : NaN, ageMax: age ? diag.ageMax : NaN, queue: diag.queueMax };
    diag.ageSum = 0; diag.ageCount = 0; diag.ageMax = 0; diag.queueMax = 0;
    // No pong for MEASURE_TIMEOUT_MS: the safety timeout ended the measurement.
    if (measuring !== measure.active()) { measuring = measure.active(); emit(); }
  }
  let measuring = false;
  // time: capture time of the block's first sample in microseconds on this page's
  // performance.now() timeline (from AudioData.timestamp), or undefined/NaN when unknown.
  function encode(samples, time) {
    let peak = 0;
    // The microphone as it is: volume, tone and reverb are applied on the PC.
    const gain = 1;
    for (const value of samples) peak = Math.max(peak, Math.abs(value * gain));
    showLevel(muted || status === 'rejoin' || status === 'reconnecting' ? 0 : peak);
    const seq = sequence++ >>> 0, clock = timestamp >>> 0; timestamp = (timestamp + 240) >>> 0;
    if (!session || channel?.readyState !== 'open') return;
    // Drop instead of queueing once 8 packets (40 ms) wait in the browser's send buffer, so a
    // stalled link cannot build up a lasting delay.
    const queued = channel.bufferedAmount; if (queued > diag.queueMax) diag.queueMax = queued;
    if (queued >= 4032) return;
    const bytes = new ArrayBuffer(504), view = new DataView(bytes);
    view.setUint32(0, 0x4b4c4131); view.setUint32(4, session); view.setUint32(8, seq); view.setUint32(12, clock);
    view.setUint32(16, 48000); view.setUint16(20, 240); view.setUint8(22, 1); view.setUint8(23, 1);
    for (let i = 0; i < 240; i++) { const sample = muted ? 0 : Math.max(-1, Math.min(1, samples[i] * gain)); view.setInt16(24 + i * 2, Math.round(sample * (sample < 0 ? 32768 : 32767))); }
    channel.send(bytes);
    if (time > 0) {
      const age = performance.now() - time / 1000;
      if (age > -5 && age < 2000) { diag.ageSum += age; diag.ageCount++; if (age > diag.ageMax) diag.ageMax = age; }
    }
  }
  // Chromium: read the track's AudioData as the capture thread delivers it, in a worker, so the
  // microphone never passes through an AudioContext (whose render clock follows the speaker and
  // adds output-sized buffering). Resolves once real audio arrives; rejects to use the worklet.
  // capture-worker.js, pcm-blocks.js and pcm-worklet.js are plain same-origin files next to
  // index.html (public/), resolved relative to the page so the /FREEMIC/ base path works.
  function startDirect(epoch) {
    const track = media.getAudioTracks()[0];
    const source = new window.MediaStreamTrackProcessor({ track });
    worker = new Worker('capture-worker.js');
    return new Promise((resolve, reject) => {
      let started = false;
      const fail = (error) => { if (!started) { started = true; clearTimeout(timer); reject(error); } };
      const timer = setTimeout(() => fail(new Error('direct')), 3000);
      worker.onerror = (event) => { event.preventDefault?.(); fail(new Error('direct')); };
      worker.onmessage = ({ data }) => {
        if (epoch !== generation) return;
        if (data.type === 'block') {
          if (!started) { started = true; clearTimeout(timer); resolve(); }
          encode(new Float32Array(data.block), data.time);
        } else if (data.type === 'format') diag.format = { sampleRate: data.sampleRate, channels: data.channels, frames: data.frames };
        else fail(new Error('direct')); // ended/failed after start: falls silent, like the worklet
      };
      worker.postMessage({ type: 'start', readable: source.readable, origin: performance.timeOrigin }, [source.readable]);
    });
  }
  async function startWorklet(epoch) {
    if (!context) createContext();
    await context.resume();
    if (!context.audioWorklet || !window.AudioWorkletNode) throw new Error('unsupported');
    await context.audioWorklet.addModule('pcm-worklet.js');
    if (epoch !== generation) return;
    processor = new AudioWorkletNode(context, 'karaokelink-pcm');
    processor.port.onmessage = (event) => { if (epoch === generation) encode(new Float32Array(event.data)); };
    const silence = context.createGain(); silence.gain.value = 0;
    context.createMediaStreamSource(media).connect(processor); processor.connect(silence).connect(context.destination);
    diag.format = { sampleRate: context.sampleRate, channels: media.getAudioTracks()[0]?.getSettings?.().channelCount || 1, frames: 128 };
  }
  function createContext() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    // 'interactive' asks for the smallest safe audio buffers (the default on most browsers,
    // explicit so none picks a larger 'balanced'/'playback' one).
    try { context = new Audio({ sampleRate: 48000, latencyHint: 'interactive' }); }
    catch { try { context = new Audio({ latencyHint: 'interactive' }); } catch { context = new Audio(); } }
  }
  async function gather(connection) {
    const deadline = Date.now() + 8000;
    while (connection.iceGatheringState !== 'complete') { if (!active || Date.now() > deadline) throw new Error('timeout'); await sleep(30); }
  }
  const reasonOf = (error) => ['NotAllowedError', 'SecurityError'].includes(error.name) ? 'permission' : error.name === 'NotFoundError' ? 'device' : ERROR_KEYS.includes(error.message) ? error.message : 'connection';
  // Finds the PC for a new pairing: direct LAN first (Chrome on Android). If the browser cannot
  // reach the host (Safari blocks https->http LAN requests as mixed content), pair through the
  // encrypted relay; audio still goes directly over the LAN with WebRTC either way. Returns false
  // when the run was stopped meanwhile.
  async function pair(epoch) {
    abort = new AbortController(); identity = { id: crypto.randomUUID(), secret: token(), created: false };
    try { endpoint = await findHost(); identity.endpoint = endpoint; }
    catch {
      if (epoch !== generation) return false;
      endpoint = ''; identity.endpoint = '';
      let pairing; try { pairing = await KaraokeRelay.session(key, identity.id); } catch { throw new Error('relay'); }
      if (epoch !== generation) { pairing.close(); return false; }
      relay = pairing; identity.viaRelay = true;
    }
    return epoch === generation;
  }
  async function start() {
    if (active || !validRoom) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { problem = 'https'; emit(); return; }
    active = true; muted = false; sync.reset(); mutedByHost = false; problem = ''; status = 'connecting'; emit();
    const epoch = ++generation;
    resetDiag();
    const direct = typeof window.MediaStreamTrackProcessor === 'function' && typeof Worker === 'function';
    try {
      // The worklet path (Safari/iPhone) needs its AudioContext created and resumed inside this
      // tap; the direct path never creates one. Capture stays open across later re-pairings
      // (after the PC disconnected this microphone), which need no tap.
      let resumed;
      if (!direct) { createContext(); resumed = context.resume(); }
      // The relay subscription is opened before capture so an unreachable relay never starts the mic.
      if (!await pair(epoch)) return;
      // latency/sampleRate are only preferences: ignored where unsupported, never a failure.
      const capture = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false, latency: { ideal: 0 }, sampleRate: { ideal: 48000 } }, video: false });
      if (epoch !== generation) { capture.getTracks().forEach((track) => track.stop()); return; }
      media = capture; await resumed;
      try { diag.settings = media.getAudioTracks()[0]?.getSettings?.() || null; } catch {}
      if (direct) {
        try { await startDirect(epoch); diag.path = 'direct'; }
        catch { worker?.terminate(); worker = null; }
      }
      if (epoch !== generation) return;
      if (!diag.path) {
        if (media.getAudioTracks()[0]?.readyState === 'ended') throw new Error('connection');
        await startWorklet(epoch); if (epoch !== generation) return; diag.path = 'AudioWorklet';
      }
      emit();
      await connectLink(epoch);
    } catch (error) {
      if (epoch !== generation) return;
      await stop(reasonOf(error));
    }
  }
  // One WebRTC link to the PC for the pairing found by pair(): offer, answer, the data channel and
  // its session. Returns quietly when the run stopped or the link was dropped (kicked) meanwhile.
  async function connectLink(epoch) {
    const current = ++link;
    const mine = () => epoch === generation && current === link;
    const connection = peer = new RTCPeerConnection({ iceServers: [] });
    const data = channel = connection.createDataChannel('pcm', { ordered: false, maxRetransmits: 0 }); data.binaryType = 'arraybuffer';
    watch.reset();
    data.onmessage = (event) => {
      if (!mine() || typeof event.data !== 'string') return;
      let value; try { value = JSON.parse(event.data); } catch { return; }
      // Newer hosts echo the ping time back; older ones never answer, which shows as "—".
      if (value.type === 'pong') {
        watch.pong();
        const rtt = performance.now() - value.t; if (rtt >= 0 && rtt < 10000) { diag.rtt = rtt; diag.rttMin = Math.min(rtt, diag.rttMin >= 0 ? diag.rttMin : Infinity); }
        // "measure": true while the PC measures this channel's latency (older hosts never send it).
        if (measure.pong(value)) { measuring = measure.active(); emit(); }
        // "state": what the PC applies to this channel (a mute set there is followed here).
        if (sync.pong(value.state)) {
          const shown = sync.state();
          if (shown.muted !== muted) { muted = shown.muted; mutedByHost = shown.muted; }
          emit();
        }
        return;
      }
      if (value.error) {
        // {"error":"kicked","seconds":N}: the PC disconnected this microphone (docs/PROTOCOL.md).
        const seconds = parseKick(value);
        if (seconds !== null) kicked(seconds); else stop(value.error === 'full' ? 'full' : 'connection');
        return;
      }
      if (Number.isInteger(value.session) && value.session > 0 && value.session <= 2147483647) {
        session = value.session; status = 'live';
        // A mute of the user's own carried over from before a re-pairing: ask the PC again.
        if (muted) sync.request({ muted: true });
        emit(); awake(); sendHello(); ping();
      }
    };
    // A live link that goes silent (no pong for 4 s) or stays "disconnected" is lost (0.8.5).
    data.onopen = () => { if (mine()) interval = setInterval(() => { rollDiag(); ping(); if (mine() && status === 'live' && watch.lost(connection.connectionState)) lost(epoch); }, 1000); };
    data.onclose = () => { if (mine()) lost(epoch); };
    connection.onconnectionstatechange = () => { if (mine() && connection.connectionState === 'failed') lost(epoch); };
    await connection.setLocalDescription(await connection.createOffer()); await gather(connection);
    if (!mine()) return;
    identity.created = true;
    const answer = endpoint ? await localRequest(endpoint, '/connect', 'POST', { id: identity.id, secret: identity.secret, offer: connection.localDescription.sdp }) : await relayConnect(connection.localDescription.sdp);
    if (!mine()) return;
    await connection.setRemoteDescription({ type: 'answer', sdp: answer.answer });
    const deadline = Date.now() + 15000;
    while (mine() && status !== 'live' && Date.now() < deadline) await sleep(100);
    if (mine() && status !== 'live') throw new Error('timeout');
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

  document.addEventListener('visibilitychange', awake);
  window.addEventListener('pagehide', () => stop());

  return {
    getState,
    getDiagnostics,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    start,
    stop: () => stop(),
    /** The page's mute button; the PC follows at once (an extra ping), whoever muted it. */
    toggleMute() { if (status !== 'live') return; muted = !muted; mutedByHost = false; sync.request({ muted }); emit(); pingSoon(); },
    /** Display name sent to the main device; blank restores the default. Returns the name. */
    setName(name) { const result = setMicName(name); sendHello(true); emit(); return result; },

    /** Ask the PC to change this channel: { gain 0..2, bass/treble -12..12 dB, reverb 0..1, echo 0..1 }. */
    setChannel(changes) { if (status !== 'live' || !sync.supported()) return; sync.request(changes); emit(); pingSoon(); },
    /** fn(level 0..1) is called at most once per animation frame; null detaches. */
    setMeter(fn) { meter = fn; meter?.(0); },
  };
}
