// Direct capture (Chromium): reads AudioData from the microphone track's
// MediaStreamTrackProcessor stream off the main thread, bypassing the AudioContext and its
// output-clocked render buffers, and posts mono 48 kHz 240-frame blocks to the page.
importScripts('pcm-blocks.js');
let reader = null, stopped = false;
self.onmessage = async ({ data }) => {
  if (data.type === 'stop') { stopped = true; try { await reader?.cancel(); } catch {} self.close(); return; }
  if (data.type !== 'start' || reader) return;
  const blocks = new KaraokePcmBlocks((block, time) => self.postMessage({ type: 'block', block, time }, [block.buffer]));
  try {
    reader = data.readable.getReader();
    // AudioData.timestamp is on the performance.now() timeline of whichever context created the
    // frame (this worker, or the page for frames queued before the transfer). The true age is
    // the smallest plausible one; blocks are re-stamped onto the page's timeline.
    const shift = Number.isFinite(data.origin) ? (performance.timeOrigin - data.origin) * 1000 : NaN;
    let first = true;
    while (!stopped) {
      const { value, done } = await reader.read(); if (done) break;
      try {
        if (first) { first = false; self.postMessage({ type: 'format', sampleRate: value.sampleRate, channels: value.numberOfChannels, frames: value.numberOfFrames, format: value.format }); }
        const now = performance.now() * 1000 + shift, ages = [now - shift - value.timestamp, now - value.timestamp].filter(age => age > -5000 && age < 2e6);
        blocks.pushAudioData(value, ages.length ? now - Math.min(...ages) : NaN);
      } finally { value.close(); }
    }
    if (!stopped) self.postMessage({ type: 'end' });
  } catch (error) { if (!stopped) self.postMessage({ type: 'error', message: String(error?.message || error) }); }
};
