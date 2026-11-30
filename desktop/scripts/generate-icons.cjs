// docs/brand/logo.svg (monochrome microphone, shadcn zinc) is the source of truth for the
// Windows icon set and the dashboard favicon. Generated intermediates stay in .desktop-tools.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const desktop = path.resolve(__dirname, '..');
const source = path.resolve(desktop, '../docs/brand/logo.svg');
const svg = fs.readFileSync(source, 'utf8');
if (!/<svg\b[^>]*viewBox="0 0 108 108"/.test(svg)) throw new Error('docs/brand/logo.svg must be a 108x108 SVG');
const icons = path.join(desktop, 'src-tauri/icons');
fs.mkdirSync(icons, { recursive: true });
fs.writeFileSync(path.join(icons, 'icon.svg'), svg);
fs.writeFileSync(path.join(desktop, 'frontend/public/favicon.svg'), svg);
const generated = path.resolve(desktop, '../.desktop-tools/desktop-icons');
fs.mkdirSync(generated, { recursive: true });
const cli = path.join(desktop, 'node_modules/@tauri-apps/cli/tauri.js');
const result = spawnSync(process.execPath, [cli, 'icon', path.join(icons, 'icon.svg'), '--output', generated], { stdio: 'inherit' });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
fs.copyFileSync(path.join(generated, 'icon.ico'), path.join(icons, 'icon.ico'));
fs.copyFileSync(path.join(generated, '128x128@2x.png'), path.join(icons, 'icon.png'));
console.log('Desktop icons generated from docs/brand/logo.svg');
