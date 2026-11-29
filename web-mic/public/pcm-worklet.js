class KaraokePcm extends AudioWorkletProcessor {
  constructor() { super(); this.previous = 0; this.index = 0; this.next = 0; this.ratio = sampleRate / 48000; this.frame = new Float32Array(240); this.used = 0; }
  emit(sample) {
    this.frame[this.used++] = sample;
    if (this.used === 240) { this.port.postMessage(this.frame.buffer, [this.frame.buffer]); this.frame = new Float32Array(240); this.used = 0; }
  }
  process(inputs, outputs) {
    for (const channel of outputs[0] || []) channel.fill(0);
    const channels = inputs[0]; if (!channels?.length || !channels[0]?.length) return true;
    for (let position = 0; position < channels[0].length; position++) {
      let current = 0; for (const channel of channels) current += channel[position] / channels.length;
      if (this.index === 0) this.previous = current;
      while (this.next <= this.index) {
        const fraction = Math.max(0, Math.min(1, this.next - (this.index - 1)));
        this.emit(this.previous + (current - this.previous) * fraction);
        this.next += this.ratio;
      }
      this.previous = current; this.index++;
    }
    return true;
  }
}
registerProcessor('karaokelink-pcm', KaraokePcm);
