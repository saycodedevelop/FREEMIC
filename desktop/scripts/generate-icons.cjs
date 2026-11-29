// Android's launcher vector is the source of truth for both desktop icons and UI branding.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const desktop = path.resolve(__dirname, '..');
const source = path.resolve(desktop, '../app/src/main/res/drawable/ic_launcher.xml');
const xml = fs.readFileSync(source, 'utf8');
const width = xml.match(/android:viewportWidth="([\d.]+)"/)[1];
const height = xml.match(/android:viewportHeight="([\d.]+)"/)[1];
const attributes = {
  pathData: 'd', fillColor: 'fill', strokeColor: 'stroke', strokeWidth: 'stroke-width',
  strokeLineCap: 'stroke-linecap', strokeLineJoin: 'stroke-linejoin',
  fillAlpha: 'fill-opacity', strokeAlpha: 'stroke-opacity',
};
const paths = [...xml.matchAll(/<path\b[^>]*>/g)].map(([tag]) => {
  const attrs = [...tag.matchAll(/android:(\w+)="([^"]*)"/g)].map(([, name, value]) => {
    if (!attributes[name]) throw new Error(`Unsupported Android vector attribute: ${name}`);
    return `${attributes[name]}="${value === '@android:color/transparent' ? 'none' : value}"`;
  });
  return `  <path ${attrs.join(' ')} />`;
});
if (!paths.length) throw new Error('Android launcher contains no vector paths');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n${paths.join('\n')}\n</svg>\n`;
const icons = path.join(desktop, 'src-tauri/icons');
fs.mkdirSync(icons, { recursive: true });
fs.writeFileSync(path.join(icons, 'icon.svg'), svg);
fs.writeFileSync(path.join(desktop, 'ui/icon.svg'), svg);
const generated = path.resolve(desktop, '../.desktop-tools/desktop-icons');
fs.mkdirSync(generated, { recursive: true });
const cli = path.join(desktop, 'node_modules/@tauri-apps/cli/tauri.js');
const result = spawnSync(process.execPath, [cli, 'icon', path.join(icons, 'icon.svg'), '--output', generated], { stdio: 'inherit' });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
fs.copyFileSync(path.join(generated, 'icon.ico'), path.join(icons, 'icon.ico'));
fs.copyFileSync(path.join(generated, '128x128@2x.png'), path.join(icons, 'icon.png'));
console.log('Desktop icons generated from Android ic_launcher.xml');
