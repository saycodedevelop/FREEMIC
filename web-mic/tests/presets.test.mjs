// Sound presets of the web microphone (0.8.1): the same table as the PC and Android apps, and
// "My sound" kept in the browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadMyPreset, normalized, PRESETS, sameSound, saveMyPreset } from '../src/engine/presets.js';
import { messages } from '../src/engine/messages.js';

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), map };
}

test('the table equals the PC and Android ones', () => {
  const pc = readFileSync(new URL('../../desktop/frontend/src/presets.ts', import.meta.url), 'utf8');
  const android = readFileSync(new URL('../../app/src/main/java/com/karaokelink/presentation/SoundPresets.kt', import.meta.url), 'utf8');
  for (const { id, sound: { bass, treble, reverb, echo } } of PRESETS) {
    assert.ok(pc.includes(`{ id: '${id}', sound: { bass: ${bass}, treble: ${treble}, reverb: ${reverb}, echo: ${echo} } }`), 'PC ' + id);
    const f = (n) => `${n}f`;
    assert.ok(android.includes(`("${id}", R.string.preset_${id}, SoundPreset(${f(bass)}, ${f(treble)}, ${f(reverb)}, ${f(echo)}))`), 'Android ' + id);
  }
});

test('presets compare as the sliders hold them; My sound is saved, damaged values read as none', () => {
  assert.ok(sameSound({ bass: 2.4, treble: 3, reverb: 0.251, echo: 0.35 }, PRESETS[5].sound));
  assert.ok(!sameSound(PRESETS[0].sound, PRESETS[1].sound));
  const storage = memoryStorage();
  assert.equal(loadMyPreset(storage), null);
  assert.deepEqual(saveMyPreset({ bass: 1.6, treble: -20, reverb: 0.333, echo: 0.2 }, storage), { bass: 2, treble: -20, reverb: 0.33, echo: 0.2 });
  storage.map.set('karaokelink.myPreset', JSON.stringify({ bass: 40, treble: -3, reverb: 2, echo: 0.1 }));
  assert.deepEqual(loadMyPreset(storage), { bass: 12, treble: -3, reverb: 1, echo: 0.1 });
  for (const bad of ['{', '5', JSON.stringify({ bass: 'x', treble: 0, reverb: 0, echo: 0 }), JSON.stringify({ bass: 0, treble: 0, reverb: 0 })]) {
    storage.map.set('karaokelink.myPreset', bad);
    assert.equal(loadMyPreset(storage), null, bad);
  }
  assert.deepEqual(normalized({ bass: -0.4, treble: 0.6, reverb: 0.005, echo: 1 }), { bass: -0, treble: 1, reverb: 0.01, echo: 1 });
});

test('every language has the preset labels', () => {
  for (const [language, table] of Object.entries(messages))
    for (const key of ['presetsTitle', 'presetNatural', 'presetWarm', 'presetBright', 'presetRoom', 'presetHall', 'presetKaraoke', 'presetMine', 'presetSave', 'presetSaved'])
      assert.ok(table[key]?.trim(), language + '.' + key);
});
