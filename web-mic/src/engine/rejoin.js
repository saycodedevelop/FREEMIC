// The PC disconnected this microphone (docs/PROTOCOL.md "KICK and cooldowns"): instead of a pong
// it answers with {"error":"kicked","seconds":N}. N whole seconds (0..3600) until the PC lets this
// browser in again; 0 = at once. The page keeps its microphone open, shows the countdown and pairs
// again by itself when it reaches 0. Anything else in "error" stops the page as before.
export const MAX_REJOIN_SECONDS = 3600;

/** Seconds to wait from a data-channel message, or null when it is not a valid "kicked" error. */
export function parseKick(value) {
  if (!value || typeof value !== 'object' || value.error !== 'kicked') return null;
  const seconds = value.seconds;
  return Number.isInteger(seconds) && seconds >= 0 && seconds <= MAX_REJOIN_SECONDS ? seconds : null;
}

/** @param {() => number} now monotonic milliseconds */
export function createCountdown(now = () => performance.now()) {
  let until = 0, running = false;
  return {
    /** Starts (or restarts) the wait: [seconds] from now. */
    start(seconds) { until = now() + seconds * 1000; running = true; },
    /** Whole seconds left (rounded up), 0 once due; null when not waiting. */
    remaining() { return running ? Math.max(0, Math.ceil((until - now()) / 1000)) : null; },
    /** True once the wait is over (time to pair again). */
    due() { return running && now() >= until; },
    active() { return running; },
    stop() { running = false; until = 0; },
  };
}
