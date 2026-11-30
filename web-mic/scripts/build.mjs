// Runs after `vite build` (npm run build): adds the files the page fetches at runtime next to
// index.html. Inputs: VERSION (release version, else "dev") and GITHUB_SHA (short commit).
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('dist/index.html missing: run `npm run build` (vite build first)'); process.exit(1); }
const changelog = path.join(root, '..', 'CHANGELOG.md');
if (fs.existsSync(changelog)) fs.copyFileSync(changelog, path.join(dist, 'changelog.md'));
else console.warn('CHANGELOG.md not found; version history will be unavailable');
const version = /^[\w.+-]{1,40}$/.test(process.env.VERSION || '') ? process.env.VERSION : 'dev';
const commit = /^[0-9a-f]{7,40}$/i.test(process.env.GITHUB_SHA || '') ? process.env.GITHUB_SHA.slice(0, 7).toLowerCase() : '';
fs.writeFileSync(path.join(dist, 'version.json'), JSON.stringify({ version, commit }) + '\n');
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
console.log('Built static GitHub Pages microphone ' + version + (commit ? ' (' + commit + ')' : ''));
