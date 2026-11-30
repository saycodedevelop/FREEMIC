// Turns captured audio of any rate/channel count into mono 48 kHz 240-frame (5 ms) blocks.
// Used by capture-worker.js on the direct MediaStreamTrackProcessor path (Chromium); the same
// linear-interpolation resampler as pcm-worklet.js, plus a capture time for every block.
globalThis.KaraokePcmBlocks = class KaraokePcmBlocks {
  constructor(onBlock) { this.onBlock = onBlock; this.rate = 0; this.planes = []; this.frame = new Float32Array(240); this.used = 0; this.time = 0; }
  reset(rate) { this.rate = rate; this.ratio = rate / 48000; this.previous = 0; this.index = 0; this.next = 0; this.used = 0; }
  // channels: Float32Array per channel (equal lengths); timestamp: capture time of the first
  // sample in microseconds (AudioData.timestamp), or NaN when unknown.
  push(channels, rate, timestamp = NaN) {
    const length = channels[0]?.length || 0; if (!length || !(rate > 0)) return;
    if (rate !== this.rate) this.reset(rate);
    const start = this.index, count = channels.length;
    for (let position = 0; position < length; position++) {
      let current = 0; for (let c = 0; c < count; c++) current += channels[c][position];
      current /= count;
      if (this.index === 0) this.previous = current;
      while (this.next <= this.index) {
        const fraction = Math.max(0, Math.min(1, this.next - (this.index - 1)));
        if (this.used === 0) this.time = timestamp + (this.next - start) / rate * 1e6;
        this.frame[this.used++] = this.previous + (current - this.previous) * fraction;
        if (this.used === 240) { const block = this.frame; this.frame = new Float32Array(240); this.used = 0; this.onBlock(block, this.time); }
        this.next += this.ratio;
      }
      this.previous = current; this.index++;
    }
  }
  plane(index, length) { if (!this.planes[index] || this.planes[index].length < length) this.planes[index] = new Float32Array(length); return this.planes[index].subarray(0, length); }
  // Copies a WebCodecs AudioData (any sample format) out as planar float and pushes it.
  pushAudioData(audio, timestamp = audio.timestamp) {
    const frames = audio.numberOfFrames, count = audio.numberOfChannels; if (!frames || !count) return;
    const channels = [];
    try {
      for (let c = 0; c < count; c++) { const plane = this.plane(c, frames); audio.copyTo(plane, { planeIndex: c, format: 'f32-planar' }); channels.push(plane); }
    } catch {
      // Older engines cannot convert in copyTo: read the native format instead.
      channels.length = 0;
      const format = audio.format, planar = format.endsWith('-planar'), base = format.replace('-planar', '');
      const Type = { f32: Float32Array, s16: Int16Array, s32: Int32Array, u8: Uint8Array }[base]; if (!Type) throw new Error('format ' + format);
      const scale = { f32: 1, s16: 1 / 32768, s32: 1 / 2147483648, u8: 1 / 128 }[base], offset = base === 'u8' ? 128 : 0;
      const read = (planeIndex, length) => { const raw = new Type(length); audio.copyTo(raw, { planeIndex }); return raw; };
      const raws = planar ? Array.from({ length: count }, (_, c) => read(c, frames)) : [read(0, frames * count)];
      for (let c = 0; c < count; c++) {
        const plane = this.plane(c, frames), raw = planar ? raws[c] : raws[0], step = planar ? 1 : count, first = planar ? 0 : c;
        for (let i = 0; i < frames; i++) plane[i] = (raw[first + i * step] - offset) * scale;
        channels.push(plane);
      }
    }
    this.push(channels, audio.sampleRate, timestamp);
  }
};
