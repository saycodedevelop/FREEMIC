import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// The dashboard is served offline from the Tauri asset protocol under a strict CSP:
// no inline scripts, no remote assets, everything bundled into dist/.
export default defineConfig({
  root: path.resolve(__dirname, 'frontend'),
  base: './',
  publicDir: path.resolve(__dirname, 'frontend/public'),
  plugins: [react(), tailwindcss()],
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
