// localStorage may be unavailable (privacy settings); every access falls back silently.
export function load(key: string, fallback: string): string {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
export function save(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* Storage may be unavailable. */ }
}
export function remove(key: string): void {
  try { localStorage.removeItem(key); } catch { /* Storage may be unavailable. */ }
}
export const keys = {
  language: 'karaokelink.language',
  output: 'karaokelink.output',
  lowLatency: 'karaokelink.lowLatency',
  /** Audio transport "auto" | "low" | "save" and music quality "standard" | "high" (0.8.3). */
  transport: 'karaokelink.transport',
  musicQuality: 'karaokelink.musicQuality',
  /** The first-run setup guide was finished or skipped (0.8.1). */
  setupDone: 'karaokelink.setupDone',
} as const;
/** Settings of older versions that no longer exist: "Close / minimize to system tray" (0.4–0.7.6;
 *  the title bar now has separate Minimize, Hide to tray and Close buttons). Removed at startup. */
export const retiredKeys = ['karaokelink.tray'] as const;
