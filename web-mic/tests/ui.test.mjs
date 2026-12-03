// Static checks of the React UI sources and the production build (CSP, scripts, translations).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { messages, LANGUAGES, pickLanguage } from '../src/engine/messages.js';
import { RTL_LANGUAGES, intlLocale, textDirection } from '../src/engine/locale.js';
import { ERROR_KEYS } from '../src/engine/mic-engine.js';
import { CSP } from '../csp.mjs';

const root = path.resolve(import.meta.dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const sources = (dir) => fs.readdirSync(path.join(root, dir), { recursive: true }).filter(name => /\.(tsx?|jsx?)$/.test(name)).map(name => path.join(dir, name));
const ui = sources('src').map(file => [file, read(file)]);
const CODES = ['en', 'th', 'zh-CN', 'vi', 'id', 'ru', 'ja', 'ko', 'es', 'pt-BR', 'fr', 'de', 'hi', 'ar'];
const NATIVE = ['English', 'ไทย', '简体中文', 'Tiếng Việt', 'Bahasa Indonesia', 'Русский', '日本語', '한국어', 'Español', 'Português (Brasil)', 'Français', 'Deutsch', 'हिन्दी', 'العربية'];

// Keys the components pass to t() at runtime instead of as literals.
const DYNAMIC = {
  status: ['ready', 'scan', 'appQr', 'connecting', 'reconnecting', 'live', 'muted', 'stopped', 'offline'],
  problem: ['https', 'permission', 'device', 'connection', ...ERROR_KEYS],
  diagnostics: ['diagPath', 'diagInput', 'diagTrack', 'diagContext', 'diagAge', 'diagRtt', 'diagQueue'],
  manual: ['step1', 'step2', 'step3', 'step4', 'step5', 'step6'],
  changelog: ['changelogMissing', 'changelogLoading', 'latest'],
  mute: ['mute', 'unmute'],
  channel: ['gain', 'bass', 'treble', 'reverb', 'echo', 'channelHint', 'adjustOnMain'],
};

test('languages are the 14 supported ones in a fixed order with native names', () => {
  assert.deepEqual(LANGUAGES.map(([code]) => code), CODES);
  assert.deepEqual(LANGUAGES.map(([, name]) => name), NATIVE);
  assert.deepEqual(Object.keys(messages), CODES);
});

test('the browser language list picks the first supported language', () => {
  for (const [preferred, expected] of [
    [['de-DE', 'en'], 'de'], [['pt-PT'], 'pt-BR'], [['pt'], 'pt-BR'], [['pt-BR'], 'pt-BR'], [['zh-TW'], 'zh-CN'], [['zh-Hans-CN'], 'zh-CN'],
    [['ar-SA', 'fr-CA', 'en'], 'ar'], [['sw-KE', 'fr-CA', 'en'], 'fr'], [['hi-IN'], 'hi'], [['ja-JP'], 'ja'], [['ko-KR'], 'ko'], [['es-419'], 'es'], [['ru'], 'ru'], [['th-TH'], 'th'],
    [['ar'], 'ar'], [['ar-EG'], 'ar'], [['AR-ma', 'en'], 'ar'], [['he-IL', 'fa'], 'en'], [[], 'en'], [undefined, 'en'], [[''], 'en'], [['VI-vn'], 'vi'],
  ]) assert.equal(pickLanguage(preferred), expected, JSON.stringify(preferred));
  assert.match(read('src/i18n.tsx'), /pickLanguage\(navigator\.languages/);
  assert.match(read('src/i18n.tsx'), /document\.documentElement\.lang = language/);
});

test('Arabic is right to left with Western digits; every other language left to right', () => {
  assert.deepEqual(RTL_LANGUAGES, ['ar']);
  for (const code of CODES) assert.equal(textDirection(code), code === 'ar' ? 'rtl' : 'ltr', code);
  for (const tag of ['ar-SA', 'ar-EG', 'AR', 'ar-u-nu-arab']) assert.equal(textDirection(tag), 'rtl', tag);
  for (const tag of ['', null, undefined, 'xx', 'en-AR', 'arn']) assert.equal(textDirection(tag), 'ltr', String(tag));
  // Dates and numbers through Intl: 0-9 in every language, also where Arabic defaults to ٠-٩ (ar-SA).
  assert.equal(intlLocale('ar'), 'ar-u-nu-latn');
  assert.equal(intlLocale('pt-BR'), 'pt-BR-u-nu-latn');
  assert.equal(intlLocale('ar-SA-u-nu-arab'), 'ar-SA-u-nu-arab', 'an explicit extension is kept');
  for (const code of [...CODES, 'ar-SA', 'ar-EG']) {
    const text = new Intl.DateTimeFormat(intlLocale(code), { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC' }).format(new Date('2026-12-02T19:02:20Z')) + ' ' + new Intl.NumberFormat(intlLocale(code)).format(1234.5);
    assert.doesNotMatch(text, /[٠-٩۰-۹०-९๐-๙]/, code + ': ' + text);
    assert.match(text, /02[:.]20/, code + ': ' + text);
  }
  // The whole page mirrors: html dir before the first paint, Radix (the sliders) through its provider.
  const i18n = read('src/i18n.tsx');
  assert.match(i18n, /useLayoutEffect\(\(\) => \{\s*document\.documentElement\.lang = language;\s*document\.documentElement\.dir = dir;/);
  assert.match(i18n, /const dir: TextDirection = textDirection\(language\);/);
  assert.match(i18n, /<Direction\.Provider dir=\{dir\}>\{children\}<\/Direction\.Provider>/);
  assert.match(read('src/main.tsx'), /<I18nProvider>\s*<App engine=\{engine\} \/>\s*<\/I18nProvider>/);
  // The level meter grows from the start side; numbers, versions and values stay left to right.
  assert.match(read('src/index.css'), /\[dir="rtl"\] \.level-bar \{\s*transform-origin: right center;/);
  assert.match(read('src/App.tsx'), /withLtr\(t\('rejoin'\), 'seconds', /);
  assert.match(read('src/App.tsx'), /<output id=\{key \+ '-value'\} dir="ltr"/);
  assert.match(read('src/components/InfoSheets.tsx'), /withLtr\(t\('latest'\), 'version', /);
  assert.match(read('src/components/InfoSheets.tsx'), /<strong id="about-version" dir="ltr"/);
  assert.match(read('src/components/Diagnostics.tsx'), /<dd [^>]*><span dir="ltr">\{value\}<\/span><\/dd>/);
  assert.match(read('src/engine/changelog.js'), /new Intl\.DateTimeFormat\(intlLocale\(language\)/);
});

test('layout classes follow the reading direction: start/end instead of left/right', () => {
  // Tailwind utilities with a physical side in the components' string literals (ml-2, right-3,
  // text-left, border-l, rounded-r-md ...); the side sheets keep theirs (side="left" / "right").
  const physical = /(?<![\w-])(?:-?(?:m[lr]|p[lr]|left|right|scroll-[mp][lr])-[\w[\]./%()]+|(?:border-[lr]|rounded-[lr]|rounded-[tb][lr])(?:-[\w[\]./%()]+)?|text-(?:left|right)|origin-(?:left|right|top-left|top-right|bottom-left|bottom-right)|float-(?:left|right)|clear-(?:left|right))(?![\w-])/g;
  const found = [];
  for (const [file, code] of ui.filter(([file]) => /\.tsx?$/.test(file))) {
    const source = code.split('\n').filter(line => !/side === '(left|right)' &&/.test(line)).join('\n').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    for (const string of source.match(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g) || []) for (const match of string.matchAll(physical)) found.push(file + ': ' + match[0]);
  }
  assert.deepEqual(found, []);
  assert.doesNotMatch(read('src/legal/legal.css'), /(?:padding|margin|border)-(?:left|right)\s*:|text-align:\s*(?:left|right)/);
});

test('every key the components use is translated in all 14 languages', () => {
  const literal = new Set();
  for (const [, code] of ui) for (const match of code.matchAll(/\bt\(\s*'([A-Za-z0-9]+)'\s*\)/g)) literal.add(match[1]);
  for (const key of ['title', 'subtitle', 'start', 'stop', 'level', 'foreground', 'privacy', 'about', 'manual', 'changelog', 'aboutTitle', 'manualTitle', 'troubleTitle', 'changelogTitle', 'developer', 'manualRoles', 'roleSender', 'roleMic', 'brandTagline', 'language', 'close', 'version', 'nameLabel', 'nameEdit', 'nameSave', 'nameCancel', 'nameHint', 'manualName', 'manualMute', 'manualSound', 'mutedByHost', 'rejoin', 'rejoinHint', 'manualRejoin', 'reconnectHint', 'manualReconnect']) assert.ok(literal.has(key), 'component uses ' + key);
  const used = [...literal, ...Object.values(DYNAMIC).flat()];
  for (const language of CODES) for (const key of used) assert.ok(typeof messages[language][key] === 'string' && messages[language][key].trim(), language + '.' + key);
});

test('every engine error reason has a message', () => {
  const engine = read('src/engine/mic-engine.js');
  for (const match of engine.matchAll(/(?:stop|Error)\('([a-zA-Z]+)'\)/g)) {
    if (['direct'].includes(match[1])) continue; // internal: falls back to the worklet
    assert.ok(DYNAMIC.problem.includes(match[1]) || ['size'].includes(match[1]), 'unknown reason ' + match[1]);
  }
  for (const key of DYNAMIC.problem) for (const language of CODES) assert.ok(messages[language][key], language + '.' + key);
});

test('role names follow docs/MIXER.md in every language', () => {
  const doc = fs.readFileSync(path.join(root, '..', 'docs', 'MIXER.md'), 'utf8');
  const row = (name) => doc.match(new RegExp('^\\| ' + name + ' \\| (.+) \\|$', 'm'))[1].split(' | ');
  const columns = row('key'); // language codes in the table's own order
  assert.ok(CODES.every(code => columns.includes(code)), 'MIXER.md lists every web language: ' + columns.join(' '));
  for (const [key, name] of [['roleMain', 'main'], ['roleSender', 'sender'], ['roleMic', 'mic']]) {
    row(name).forEach((value, index) => assert.equal(messages[columns[index]][key], value, columns[index] + '.' + key));
  }
  for (const language of CODES) assert.ok(messages[language].manualRoles.toLowerCase().includes(messages[language].roleMain.toLowerCase()), language + ' manual names the main device');
  assert.ok(messages.th.manualRoles.includes('เครื่องหลัก') && messages.th.step1.includes('เครื่องหลัก'));
  for (const language of CODES) assert.match(messages[language].developer, /saycode development/);
});

test('UI renders text only: no HTML injection, no inline style attributes, safe external links', () => {
  for (const [file, code] of ui) {
    assert.doesNotMatch(code, /dangerouslySetInnerHTML|innerHTML|insertAdjacentHTML|document\.write/, file);
    assert.doesNotMatch(code, /\sstyle=\{/, file + ': style props would need style-src-attr');
    for (const match of code.matchAll(/<a [^>]*>/g)) assert.match(match[0], /target="_blank" rel="noopener( noreferrer)?"/, file);
  }
});

test('the CSP is strict and the dev entry has no inline code', () => {
  const directives = Object.fromEntries(CSP.split('; ').map(part => { const [name, ...values] = part.split(' '); return [name, values.join(' ')]; }));
  assert.deepEqual(directives, {
    'default-src': "'none'", 'script-src': "'self'", 'style-src': "'self'", 'font-src': "'self'", 'connect-src': "'self' http: https://ntfy.sh", 'img-src': "'self' data:",
    'worker-src': "'self'", 'media-src': "'self' blob:", 'manifest-src': "'self'", 'base-uri': "'none'", 'form-action': "'none'",
  });
  const html = read('index.html');
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/, 'no inline scripts');
  assert.doesNotMatch(html, /\sstyle=|<style/);
  assert.match(read('vite.config.ts'), /base: '\.\/'/, 'relative base for /FREEMIC/ and /');
  assert.match(read('vite.config.ts'), /find: \/\^react-remove-scroll-bar\$\//, 'CSP-safe scroll lock');
});

const dist = path.join(root, 'dist');
const built = fs.existsSync(path.join(dist, 'index.html'));
test('the production build has the CSP, external scripts only and every runtime file', { skip: !built && 'run npm run build first' }, () => {
  const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  assert.equal(html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1], CSP);
  assert.ok(html.indexOf('charset') < html.indexOf('Content-Security-Policy'));
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  assert.match(scripts[0][1], /type="module"/); assert.match(scripts[0][1], /src="\.\/assets\/[\w-]+\.js"/); assert.equal(scripts[0][2].trim(), '');
  assert.match(html, /<link rel="stylesheet"[^>]* href="\.\/assets\/[\w-]+\.css">/);
  assert.doesNotMatch(html, /\sstyle=|<style|="\/(?!\/)/, 'no inline styles and no absolute paths');
  for (const file of ['capture-worker.js', 'pcm-blocks.js', 'pcm-worklet.js', 'favicon.svg', 'version.json', 'changelog.md', '.nojekyll', 'privacy.html', 'terms.html']) assert.ok(fs.existsSync(path.join(dist, file)), file);
  const info = JSON.parse(fs.readFileSync(path.join(dist, 'version.json'), 'utf8'));
  assert.match(info.version, /^[\w.+-]{1,40}$/); assert.match(info.commit, /^([0-9a-f]{7})?$/);
  // Commit time of the build, shown with the running version in the version history.
  assert.match(info.time, /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2}))?$/);
  const bundle = fs.readdirSync(path.join(dist, 'assets')).filter(name => name.endsWith('.js')).map(name => fs.readFileSync(path.join(dist, 'assets', name), 'utf8')).join('\n');
  assert.ok(bundle.includes('"https://ntfy.sh"') || bundle.includes("'https://ntfy.sh'") || bundle.includes('`https://ntfy.sh`'));
  assert.doesNotMatch(bundle, /data-radix-select-viewport/, 'no Radix Select (it injects a <style>)');
  assert.ok(!/react-style-singleton|right-scroll-bar-position \{/.test(bundle), 'react-remove-scroll-bar replaced');
  assert.equal(fs.readFileSync(path.join(dist, 'favicon.svg'), 'utf8'), fs.readFileSync(path.join(root, '..', 'docs', 'brand', 'logo.svg'), 'utf8'));
});

test('Sarabun is self-hosted for Thai text: bundled woff2 with the Thai unicode-range, regular weight preloaded', () => {
  const css = read('src/index.css');
  const faces = [...css.matchAll(/@font-face \{([^}]+)\}/g)].map(match => match[1]);
  assert.equal(faces.length, 3);
  for (const [weight, name] of [[400, 'regular'], [500, 'medium'], [600, 'semibold']]) {
    const face = faces.find(body => body.includes('font-weight: ' + weight + ';'));
    assert.ok(face, 'weight ' + weight);
    for (const part of ['font-family: "Sarabun";', 'src: url("./fonts/sarabun/sarabun-thai-' + name + '.woff2") format("woff2");', 'unicode-range: U+0E00-0E7F;', 'font-display: swap;']) assert.ok(face.includes(part), weight + ': ' + part);
    assert.equal(fs.readFileSync(path.join(root, 'src/fonts/sarabun/sarabun-thai-' + name + '.woff2')).subarray(0, 4).toString('latin1'), 'wOF2');
  }
  assert.match(css, /--font-sans: "Sarabun", /);
  for (const file of ['OFL.txt', 'README.md']) assert.ok(fs.existsSync(path.join(root, 'src/fonts/sarabun', file)), file);
  assert.match(read('src/fonts/sarabun/OFL.txt'), /SIL OPEN FONT LICENSE Version 1\.1/);
  assert.doesNotMatch(css + read('index.html'), /fonts\.(googleapis|gstatic)\.com|https?:\/\/(?!www\.w3\.org)/, 'no remote fonts');
  if (!built) return;
  const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const preload = html.match(/<link rel="preload" href="\.\/assets\/(sarabun-thai-regular-[\w-]+\.woff2)" as="font" type="font\/woff2" crossorigin>/);
  assert.ok(preload, 'regular weight preloaded');
  const assets = fs.readdirSync(path.join(dist, 'assets'));
  assert.deepEqual(assets.filter(name => name.endsWith('.woff2')).map(name => name.match(/^(sarabun-thai-[a-z]+)-[\w-]+\.woff2$/)?.[1] ?? name).sort(), ['sarabun-thai-medium', 'sarabun-thai-regular', 'sarabun-thai-semibold']);
  const builtCss = assets.filter(name => name.endsWith('.css')).map(name => fs.readFileSync(path.join(dist, 'assets', name), 'utf8')).join('\n');
  assert.ok(builtCss.includes(preload[1]), 'the preload is the file the CSS uses');
});

test('the manual explains channel names and the PC sound tools in every language', () => {
  for (const language of CODES) {
    const { manualName, manualSound } = messages[language];
    assert.match(manualName, /32/, language + ': name limit');
    assert.match(manualName, /PC/, language);
    assert.match(manualSound, /5/, language + ': preparation time');
    assert.match(manualSound, /10/, language + ': test sound length');
    assert.ok(manualName.includes(messages[language].nameEdit), language + ': manual names the Change name button');
    assert.match(messages[language].nameHint, /32/, language);
  }
  const sheets = read('src/components/InfoSheets.tsx');
  assert.ok(sheets.indexOf("t('manualName')") > sheets.indexOf("t('manualLimit')"));
});

test('the name field limits input, saves through the engine and shows the current name', () => {
  const field = read('src/components/NameField.tsx');
  assert.match(field, /limitNameInput\(event\.target\.value\)/);
  assert.match(field, /engine\.setName\(/);
  assert.match(field, /isComposing/, 'Enter while composing (IME) does not save');
  assert.match(read('src/App.tsx'), /<NameField engine=\{engine\} name=\{state\.name\} \/>/);
});
