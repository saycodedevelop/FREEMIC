// Latency measurement requested by the PC (docs/PROTOCOL.md "MEASURE"): while the PC measures
// this channel it adds "measure": true to its pong replies (one per second). Meanwhile the page
// sends the plain microphone (gain 100 %, mute still applies) and shows a notice. A pong without
// the field ends it at once; a lost connection or a silent host ends it after TIMEOUT_MS.
export const MEASURE_TIMEOUT_MS = 20000;

/** @param {() => number} now monotonic milliseconds */
export function createMeasure(now = () => performance.now()) {
  let until = 0;
  return {
    /** A pong from the PC; returns whether the change flipped the state. */
    pong(value) {
      const before = this.active();
      until = value?.measure === true ? now() + MEASURE_TIMEOUT_MS : 0;
      return before !== this.active();
    },
    active() { return until > 0 && now() < until; },
    /** Gain to apply to the microphone: the user's, or 1 while measuring. */
    gain(user) { return this.active() ? 1 : user; },
    reset() { const before = this.active(); until = 0; return before; },
  };
}
