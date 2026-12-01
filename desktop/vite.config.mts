import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Build time of the running version in the version history (__BUILD_TIME__): KARAOKELINK_BUILD_TIME,
// else the commit time of HEAD, so every build of one commit shows the same time; '' without git.
function buildTime(): string {
  let value = process.env.KARAOKELINK_BUILD_TIME || '';
  if (!value) {
    try { value = execFileSync('git', ['log', '-1', '--format=%cI'], { cwd: __dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { value = ''; }
  }
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/.test(value) ? value : '';
}

// The dashboard is served offline from the Tauri asset protocol under a strict CSP:
// no inline scripts, no remote assets, everything bundled into dist/.
export default defineConfig({
  root: path.resolve(__dirname, 'frontend'),
  base: './',
  publicDir: path.resolve(__dirname, 'frontend/public'),
  plugins: [react(), tailwindcss()],
  define: { __BUILD_TIME__: JSON.stringify(buildTime()) },
  resolve: { alias: { '@': path.resolve(__dirname, 'frontend/src') } },
  clearScreen: false,
  server: { port: 1420, strictPort: true, host: '127.0.0.1' },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
    target: 'chrome110',
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
  },
  test: {
    root: __dirname,
    include: ['frontend/tests/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: ['frontend/tests/setup.ts'],
    // Several UI tests wait for real debounce and poll intervals; 5 s is too tight on busy machines/CI.
    testTimeout: 20000,
  },
});
