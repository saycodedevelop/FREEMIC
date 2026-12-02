// Sound presets for a microphone channel (0.8): one tap sets bass, treble, reverb and echo.
// The same table is in the Android app (presentation/SoundPresets.kt); keep them equal.
import { load, remove, save } from '@/storage';

export interface SoundPreset {
  /** dB, -12..12 (whole dB, like the sliders). */
  bass: number;
  treble: number;
  /** Sends, 0..1 (whole percent). */
  reverb: number;
  echo: number;
}
export type PresetId = 'natural' | 'warm' | 'bright' | 'room' | 'hall' | 'karaoke';
export const PRESETS: readonly { id: PresetId; sound: SoundPreset }[] = [
  { id: 'natural', sound: { bass: 0, treble: 0, reverb: 0, echo: 0 } },
  { id: 'warm', sound: { bass: 3, treble: -2, reverb: 0.15, echo: 0 } },
  { id: 'bright', sound: { bass: -2, treble: 4, reverb: 0.1, echo: 0 } },
  { id: 'room', sound: { bass: 0, treble: 1, reverb: 0.3, echo: 0 } },
  { id: 'hall', sound: { bass: 1, treble: 2, reverb: 0.55, echo: 0.1 } },
  { id: 'karaoke', sound: { bass: 2, treble: 3, reverb: 0.25, echo: 0.35 } },
];

const KEY = 'karaokelink.myPreset';
const clamp = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : null;

/** The values as the sliders hold them (whole dB and percent), so a preset compares exactly. */
export function normalized(sound: SoundPreset): SoundPreset {
  return {
    bass: Math.round(sound.bass),
    treble: Math.round(sound.treble),
    reverb: Math.round(sound.reverb * 100) / 100,
    echo: Math.round(sound.echo * 100) / 100,
  };
}
export function sameSound(a: SoundPreset, b: SoundPreset): boolean {
  const x = normalized(a), y = normalized(b);
  return x.bass === y.bass && x.treble === y.treble && x.reverb === y.reverb && x.echo === y.echo;
}
/** "My sound" saved on this PC, or null (none, or damaged). */
export function loadMyPreset(): SoundPreset | null {
  try {
    const value = JSON.parse(load(KEY, 'null')) as Record<string, unknown> | null;
    if (!value || typeof value !== 'object') return null;
    const bass = clamp(value.bass, -12, 12), treble = clamp(value.treble, -12, 12);
    const reverb = clamp(value.reverb, 0, 1), echo = clamp(value.echo, 0, 1);
    if (bass === null || treble === null || reverb === null || echo === null) return null;
    return normalized({ bass, treble, reverb, echo });
  } catch {
    remove(KEY);
    return null;
  }
}
export function saveMyPreset(sound: SoundPreset): SoundPreset {
  const value = normalized(sound);
  save(KEY, JSON.stringify(value));
  return value;
}
