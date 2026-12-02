// The link to the PC dropped while live (0.8.5; Wi-Fi lost, out of range): the page keeps its
// microphone open, shows "Reconnecting" and pairs again by itself every RETRY_MS for up to
// RECONNECT_MS, like the Android app. The PC restores the channel's settings from the hello of the
// new session. A first connection that fails still stops as before.
export const RECONNECT_MS = 120_000;
export const RETRY_MS = 2000;
/** A live link with no pong for this long (once pongs were heard), or this long in the
 *  "disconnected" state, is lost. Pings go out every second. */
export const SILENT_MS = 4000;

/** Watches one live WebRTC link. @param {() => number} now monotonic milliseconds */
export function createLinkWatch(now = () => performance.now()) {
  let heard = false, lastPong = 0, disconnectedSince = null;
  return {
    /** A new link: nothing heard yet. */
    reset() { heard = false; lastPong = 0; disconnectedSince = null; },
    pong() { heard = true; lastPong = now(); },
    /** @param {string} state the RTCPeerConnection's connectionState @returns {boolean} the link is gone */
    lost(state) {
      const time = now();
      if (state === 'failed' || state === 'closed') return true;
      if (state === 'disconnected') {
        if (disconnectedSince === null) disconnectedSince = time;
        if (time - disconnectedSince >= SILENT_MS) return true;
      } else disconnectedSince = null;
      // Older PCs never answer pings: then only the connection state tells.
      return heard && time - lastPong >= SILENT_MS;
    },
  };
}

/** The retry window after a dropped link. @param {() => number} now monotonic milliseconds */
export function createRetryWindow(now = () => performance.now()) {
  let until = null;
  return {
    start() { until = now() + RECONNECT_MS; },
    active() { return until !== null; },
    /** True once RECONNECT_MS passed without a new session: give up. */
    expired() { return until !== null && now() >= until; },
    stop() { until = null; },
  };
}
