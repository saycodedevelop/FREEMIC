import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const source = fs.readFileSync(new URL('../public/pcm-worklet.js', import.meta.url), 'utf8');
for (const rate of [44100, 48000, 96000]) {
  test('resample ' + rate + ' Hz into mono 240-sample 48 kHz frames without local feedback', () => {
    const frames = []; let Processor;
    vm.runInNewContext(source, { sampleRate: rate, Float32Array, AudioWorkletProcessor: class { constructor() { this.port = { postMessage: frame => frames.push(new Float32Array(frame)) }; } }, registerProcessor: (_, value) => { Processor = value; } });
    const processor = new Processor();
    for (let offset = 0; offset < rate; offset += 128) {
      const size = Math.min(128, rate - offset), output = new Float32Array(size).fill(1);
      assert.equal(processor.process([[new Float32Array(size).fill(.2), new Float32Array(size).fill(.6)]], [[output]]), true);
      assert.ok(output.every(value => value === 0), 'capture must not monitor through the phone speaker');
    }
    const samples = frames.flatMap(frame => [...frame]);
    assert.ok(samples.length >= 47760 && samples.length <= 48000, String(samples.length));
    assert.ok(frames.every(frame => frame.length === 240));
    assert.ok(samples.every(value => Math.abs(value - .4) < .00001), 'channels are averaged before resampling');
  });
}
