import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
fs.rmSync(path.join(root, 'dist'), { recursive: true, force: true });
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
for (const file of fs.readdirSync(path.join(root, 'public'))) fs.copyFileSync(path.join(root, 'public', file), path.join(root, 'dist', file));
fs.writeFileSync(path.join(root, 'dist/.nojekyll'), '');
console.log('Built static GitHub Pages microphone');
