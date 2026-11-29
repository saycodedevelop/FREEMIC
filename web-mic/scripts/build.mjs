import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const assets = {};
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
for (const name of fs.readdirSync(path.join(root, 'public'))) {
  if (types[path.extname(name)]) assets['/' + name] = { type: types[path.extname(name)], body: fs.readFileSync(path.join(root, 'public', name), 'utf8') };
}
if (!assets['/index.html'] || !assets['/mic.js'] || !assets['/pcm-worklet.js']) throw new Error('Microphone assets missing');
let source = fs.readFileSync(path.join(root, 'worker/index.js'), 'utf8');
source = source.replace('/* ASSET_MAP */ {}', JSON.stringify(assets));
fs.mkdirSync(path.join(root, 'dist/server'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/server/index.js'), source);
console.log('Built HTTPS microphone worker and assets');
