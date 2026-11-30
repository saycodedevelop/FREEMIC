// localStorage may be unavailable (privacy settings); every access falls back silently.
export function load(key: string, fallback: string): string {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
export function save(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* Storage may be unavailable. */ }
}
export const keys = {
  language: 'karaokelink.language',
  output: 'karaokelink.output',
  tray: 'karaokelink.tray',
  lowLatency: 'karaokelink.lowLatency',
} as const;
