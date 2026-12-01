// Latency measurement requested by the PC (docs/PROTOCOL.md "MEASURE"): while the PC measures
// this channel it adds "measure": true to its pong replies (one per second). Meanwhile the page
// shows a notice (it always sends the plain microphone; volume and tone are applied on the PC,
// and mute still applies). A pong without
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
    reset() { const before = this.active(); until = 0; return before; },
  };
}
