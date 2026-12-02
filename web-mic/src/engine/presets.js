// Sound presets for this page's channel (0.8.1): one tap asks the PC for bass, treble, reverb
// and echo together. The same table is in the PC app (desktop/frontend/src/presets.ts) and the
// Android app (presentation/SoundPresets.kt); keep them equal. "My sound" stays in this browser.
export const PRESETS = Object.freeze([
  { id: 'natural', sound: { bass: 0, treble: 0, reverb: 0, echo: 0 } },
  { id: 'warm', sound: { bass: 3, treble: -2, reverb: 0.15, echo: 0 } },
  { id: 'bright', sound: { bass: -2, treble: 4, reverb: 0.1, echo: 0 } },
  { id: 'room', sound: { bass: 0, treble: 1, reverb: 0.3, echo: 0 } },
  { id: 'hall', sound: { bass: 1, treble: 2, reverb: 0.55, echo: 0.1 } },
  { id: 'karaoke', sound: { bass: 2, treble: 3, reverb: 0.25, echo: 0.35 } },
]);
const KEY = 'karaokelink.myPreset';
const clamp = (value, min, max) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : null);

/** As the sliders hold the values (whole dB, whole percent), so presets compare exactly. */
export function normalized(sound) {
  return {
    bass: Math.round(sound.bass),
    treble: Math.round(sound.treble),
    reverb: Math.round(sound.reverb * 100) / 100,
    echo: Math.round(sound.echo * 100) / 100,
  };
}
export function sameSound(a, b) {
  const x = normalized(a), y = normalized(b);
  return x.bass === y.bass && x.treble === y.treble && x.reverb === y.reverb && x.echo === y.echo;
}
/** "My sound" saved in this browser, or null (none, damaged, or storage unavailable). */
export function loadMyPreset(storage = globalThis.localStorage) {
  try {
    const value = JSON.parse(storage?.getItem(KEY) ?? 'null');
    if (!value || typeof value !== 'object') return null;
    const bass = clamp(value.bass, -12, 12), treble = clamp(value.treble, -12, 12);
    const reverb = clamp(value.reverb, 0, 1), echo = clamp(value.echo, 0, 1);
    if (bass === null || treble === null || reverb === null || echo === null) return null;
    return normalized({ bass, treble, reverb, echo });
  } catch {
    return null;
  }
}
export function saveMyPreset(sound, storage = globalThis.localStorage) {
  const value = normalized(sound);
  try { storage?.setItem(KEY, JSON.stringify(value)); } catch { /* storage may be unavailable */ }
  return value;
}
