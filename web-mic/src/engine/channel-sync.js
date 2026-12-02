// Shared channel settings with the PC (docs/PROTOCOL.md "STATE / SET"). The PC is the authority
// and does all the processing: this page sends its microphone as it is and only asks for
// changes. Pings carry "set": {"id": n, ...the keys asked for and not confirmed yet}; id counts
// the page's requests (0 = none: it only announces that it takes part). The PC answers with
// "state": {"v", "ack", "muted", "gain", "bass", "treble", "reverb", "echo"} in a pong when there is
// something new; "ack" is the last request it applied. Older PCs never send "state": the page
// then hides the controls. Older pages never send "set": the PC keeps local controls only.
// "echo" (0.8) is optional: a 0.7 PC leaves it out and the page hides that one control.
export const DEFAULTS = Object.freeze({ muted: false, gain: 1, bass: 0, treble: 0, reverb: 0 });
const RANGES = { gain: [0, 2, 100], bass: [-12, 12, 10], treble: [-12, 12, 10], reverb: [0, 1, 100] };
const OPTIONAL = { echo: [0, 1, 100] };
const ALL = { ...RANGES, ...OPTIONAL };
const MAX = 2147483647;
/** At most 10 requests per second while a slider moves (plus the final value). */
export const MIN_GAP_MS = 100;

const clean = (key, value) => {
  const [min, max, scale] = ALL[key];
  return Math.round(Math.min(max, Math.max(min, value)) * scale) / scale;
};
/** A valid "state" object from a pong, or null. */
export function parseState(value) {
  if (!value || typeof value !== 'object' || typeof value.muted !== 'boolean') return null;
  const counter = (n) => Number.isInteger(n) && n >= 0 && n <= MAX;
  if (!counter(value.v) || !counter(value.ack)) return null;
  const state = { muted: value.muted };
  for (const [key, [min, max]] of Object.entries(RANGES)) {
    const n = value[key];
    if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) return null;
    state[key] = clean(key, n);
  }
  for (const [key, [min, max]] of Object.entries(OPTIONAL)) {
    if (!(key in value)) continue;
    const n = value[key];
    if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) return null;
    state[key] = clean(key, n);
  }
  return { version: value.v, ack: value.ack, state };
}

/** @param {() => number} now monotonic milliseconds */
export function createChannelSync(now = () => performance.now()) {
  let supported = false, host = { ...DEFAULTS }, pending = {}, id = 0, version = -1, sentId = -1, sentAt = -Infinity;
  const shown = () => ({ ...host, ...pending });
  return {
    /** The PC sent its state: it takes the requests (else the controls stay hidden). */
    supported: () => supported,
    /** What the page shows: the PC's state with the page's unconfirmed requests on top. */
    state: shown,
    /** The user changed something: { muted?, gain?, bass?, treble?, reverb?, echo? }. */
    request(changes) {
      const next = {};
      for (const [key, value] of Object.entries(changes)) {
        if (key === 'muted' && typeof value === 'boolean') next.muted = value;
        else if (key in ALL && Number.isFinite(value)) next[key] = clean(key, value);
      }
      if (!Object.keys(next).length) return;
      id = Math.min(MAX, id + 1);
      pending = { ...pending, ...next };
    },
    /** Milliseconds until a new request may go out (0: now; null: nothing new to send). */
    wait() { return id === sentId ? null : Math.max(0, MIN_GAP_MS - (now() - sentAt)); },
    /** The "set" for a ping, or null when there is nothing to ask (confirmed and known). */
    set() {
      if (supported && !Object.keys(pending).length && id === sentId) return null;
      sentId = id; sentAt = now();
      return { id, ...pending };
    },
    /** A pong's "state"; returns true when what the page shows changed. Older (reordered)
     *  states are ignored; requests not confirmed yet stay on screen. */
    pong(value) {
      const message = parseState(value);
      if (!message || message.version < version) return false;
      const before = JSON.stringify(shown());
      version = message.version; supported = true; host = message.state;
      if (message.ack >= id) pending = {};
      return JSON.stringify(shown()) !== before;
    },
    reset() { supported = false; host = { ...DEFAULTS }; pending = {}; id = 0; version = -1; sentId = -1; sentAt = -Infinity; },
  };
}
