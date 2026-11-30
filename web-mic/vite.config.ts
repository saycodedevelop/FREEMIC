import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { CSP } from './csp.mjs';

// The strict CSP only goes into the production page: the dev server needs inline styles/HMR.
const csp = (): Plugin => ({
  name: 'karaokelink-csp',
  apply: 'build',
  transformIndexHtml: { order: 'post', handler: (html) => html.replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n    <meta http-equiv="Content-Security-Policy" content="' + CSP + '">') },
});

export default defineConfig({
  // Relative asset URLs: the same build works at /FREEMIC/ on GitHub Pages and at / locally.
  base: './',
  plugins: [react(), tailwindcss(), csp()],
  resolve: {
    alias: [
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
      // CSP: replaces the only dependency that injects an inline <style> element.
      { find: /^react-remove-scroll-bar$/, replacement: fileURLToPath(new URL('./src/lib/remove-scroll-bar.ts', import.meta.url)) },
    ],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // No inline modulepreload polyfill or data: URLs for assets.
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
    target: ['chrome111', 'safari16.4', 'firefox115', 'edge111'],
  },
});
