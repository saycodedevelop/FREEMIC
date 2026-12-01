import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { CSP, LEGAL_CSP } from './csp.mjs';
import { LEGAL_PAGES, renderLegal } from './scripts/legal.mjs';

const page = (filename: string) => path.basename(filename, '.html');

// The strict CSP only goes into the production pages: the dev server needs inline styles/HMR.
// The privacy and terms pages get LEGAL_CSP (no network access at all).
const csp = (): Plugin => ({
  name: 'karaokelink-csp',
  apply: 'build',
  transformIndexHtml: { order: 'post', handler: (html, context) => html.replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n    <meta http-equiv="Content-Security-Policy" content="' + (Object.hasOwn(LEGAL_PAGES, page(context.filename)) ? LEGAL_CSP : CSP) + '">') },
});

// privacy.html / terms.html: the text comes from docs/PRIVACY.md and docs/TERMS.md (scripts/legal.mjs).
const legal = (): Plugin => ({
  name: 'karaokelink-legal',
  transformIndexHtml: { order: 'pre', handler: (html, context) => html.replace(/<!-- legal:(privacy|terms) -->/, (_, name: string) => {
    if (page(context.filename) !== name) throw new Error(context.filename + ' has the ' + name + ' placeholder');
    return renderLegal(name);
  }) },
});

export default defineConfig({
  // Relative asset URLs: the same build works at /FREEMIC/ on GitHub Pages and at / locally.
  base: './',
  plugins: [react(), tailwindcss(), legal(), csp()],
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
    // The microphone plus the static Privacy Policy and Terms of Use pages.
    rolldownOptions: { input: Object.fromEntries(['index', 'privacy', 'terms'].map(name => [name, fileURLToPath(new URL('./' + name + '.html', import.meta.url))])) },
  },
});
