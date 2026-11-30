import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const read = (file) => fs.readFileSync(new URL(file, import.meta.url), 'utf8');
const context = { Float32Array, Int16Array, Int32Array, Uint8Array, Math, Array, Error, Number };
context.globalThis = context;
vm.runInNewContext(read('../public/pcm-blocks.js'), context);
const Blocks = context.KaraokePcmBlocks;

// Minimal stand-in for WebCodecs AudioData as Chromium's MediaStreamTrackProcessor delivers it.
function audioData({ rate, channels, frames, timestamp, format = 'f32-planar', value = (c) => (c ? .6 : .2), convert = true }) {
  const planar = format.endsWith('-planar'), base = format.replace('-planar', '');
  const Type = { f32: Float32Array, s16: Int16Array }[base], scale = base === 's16' ? 32768 : 1;
  const native = planar ? Array.from({ length: channels }, (_, c) => new Type(frames).fill(value(c) * scale))
    : [Type.from({ length: frames * channels }, (_, i) => value(i % channels) * scale)];
  return {
    sampleRate: rate, numberOfChannels: channels, numberOfFrames: frames, timestamp, format, closed: false,
    copyTo(destination, options) {
      if (options.format && options.format !== format) {
        if (!convert || options.format !== 'f32-planar') throw new Error('NotSupportedError');
        for (let i = 0; i < frames; i++) destination[i] = (planar ? native[options.planeIndex][i] : native[0][i * channels + options.planeIndex]) / scale;
        return;
      }
      destination.set(planar ? native[options.planeIndex] : native[0]);
    },
  };
}
function capture(rate, channels, options = {}) {
  const blocks = [], times = [], converter = new Blocks((block, time) => { blocks.push(block); times.push(time); });
  const frames = Math.round(rate / 100); // Chromium delivers 10 ms buffers
  for (let start = 0; start < rate; start += frames) converter.pushAudioData(audioData({ rate, channels, frames, timestamp: 5e6 + start / rate * 1e6, ...options }));
  return { blocks, times };
}

for (const rate of [16000, 44100, 48000, 96000]) {
  for (const channels of [1, 2]) {
    test(`direct path: ${rate} Hz ${channels} ch AudioData becomes mono 48 kHz 240-frame blocks`, () => {
      const { blocks, times } = capture(rate, channels);
      const samples = blocks.flatMap(block => [...block]);
      assert.ok(blocks.every(block => block.length === 240));
      assert.ok(samples.length >= 47760 && samples.length <= 48000, String(samples.length));
      const expected = channels === 2 ? .4 : .2;
      assert.ok(samples.every(value => Math.abs(value - expected) < 1e-5), 'channels are averaged');
      // Each block carries the capture time of its first sample: 5 ms apart from 5 s onwards.
      assert.ok(Math.abs(times[0] - 5e6) < 1e6 / rate + 1);
      for (let i = 1; i < times.length; i++) assert.ok(Math.abs(times[i] - times[i - 1] - 5000) < 1e6 / rate + 1, `block ${i}: ${times[i] - times[i - 1]}`);
    });
  }
}

test('direct path matches the AudioWorklet resampler sample for sample', () => {
  const worklet = []; let Processor;
  vm.runInNewContext(read('../public/pcm-worklet.js'), { sampleRate: 44100, Float32Array, Math, AudioWorkletProcessor: class { constructor() { this.port = { postMessage: frame => worklet.push(...new Float32Array(frame)) }; } }, registerProcessor: (_, value) => { Processor = value; } });
  const processor = new Processor(), direct = [], converter = new Blocks(block => direct.push(...block));
  const signal = Float32Array.from({ length: 44100 }, (_, i) => Math.sin(i / 7) * .5);
  for (let offset = 0; offset < signal.length; offset += 128) processor.process([[signal.subarray(offset, offset + 128)]], [[new Float32Array(128)]]);
  for (let offset = 0; offset < signal.length; offset += 441) converter.push([signal.subarray(offset, offset + 441)], 44100, offset / 44100 * 1e6);
  assert.equal(direct.length, worklet.length);
  assert.ok(direct.every((value, i) => Math.abs(value - worklet[i]) < 1e-6));
});

test('engines that cannot convert in copyTo are read in their native format', () => {
  for (const format of ['f32', 's16', 's16-planar']) {
    const { blocks } = capture(48000, 2, { format, convert: false });
    assert.equal(blocks.length, 200, format);
    assert.ok(blocks.every(block => block.every(value => Math.abs(value - .4) < 1e-3)), format);
  }
});

test('a sample-rate change restarts the resampler instead of drifting', () => {
  const blocks = [], converter = new Blocks(block => blocks.push(block));
  for (let i = 0; i < 100; i++) converter.pushAudioData(audioData({ rate: 44100, channels: 1, frames: 441, timestamp: i * 1e4 }));
  for (let i = 0; i < 100; i++) converter.pushAudioData(audioData({ rate: 48000, channels: 1, frames: 480, timestamp: 1e6 + i * 1e4 }));
  const count = blocks.length;
  assert.ok(count >= 398 && count <= 400, String(count));
  converter.push([new Float32Array(0)], 48000); converter.push([new Float32Array(10)], 0);
  assert.equal(blocks.length, count, 'empty or invalid input is ignored');
});

test('the capture worker only loads same-origin scripts and the page falls back to the worklet', () => {
  const worker = read('../public/capture-worker.js'), mic = read('../src/engine/mic-engine.js');
  assert.match(worker, /importScripts\('pcm-blocks\.js'\)/);
  assert.match(mic, /new Worker\('capture-worker\.js'\)/);
  assert.match(mic, /MediaStreamTrackProcessor/);
  assert.match(mic, /addModule\('pcm-worklet\.js'\)/);
  assert.match(mic, /worker\?\.terminate\(\)/, 'stop() ends the capture worker');
});

const { messages, LANGUAGES } = await import('../src/engine/messages.js');
test('diagnostics labels exist in every language', () => {
  assert.equal(LANGUAGES.length, 13);
  for (const [language] of LANGUAGES) {
    for (const key of ['diagnostics', 'diagPath', 'diagInput', 'diagTrack', 'diagContext', 'diagAge', 'diagRtt', 'diagQueue']) {
      assert.ok(typeof messages[language][key] === 'string' && messages[language][key].trim(), language + '.' + key);
    }
  }
  const panel = read('../src/components/Diagnostics.tsx');
  assert.match(panel, /<CollapsibleTrigger id="diagnostics-trigger"/);
  assert.match(panel, /<dl id="diagnostics-body"/);
  assert.match(panel, /setInterval\(\(\) => setRows\(engine\.getDiagnostics\(\)\), 1000\)/, 'read once a second while open');
});
