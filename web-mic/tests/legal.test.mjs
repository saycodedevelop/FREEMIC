// Privacy Policy and Terms of Use: docs/PRIVACY.md and docs/TERMS.md (14 languages, same
// structure), the Markdown -> HTML renderer (scripts/legal.mjs) and the built privacy.html /
// terms.html (strict no-network CSP, no inline code, every language, no remote resources).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { LANGUAGES, messages } from '../src/engine/messages.js';
import { LEGAL_PAGES, legalHref, parseLegal, renderLegal, renderPart } from '../scripts/legal.mjs';
import { LEGAL_CSP } from '../csp.mjs';
import { textDirection } from '../src/engine/locale.js';

const root = path.resolve(import.meta.dirname, '..');
const docs = path.join(root, '..', 'docs');
const CODES = LANGUAGES.map(([code]) => code);
const markdown = (page) => fs.readFileSync(path.join(docs, LEGAL_PAGES[page]), 'utf8');
const headings = (lines) => lines.filter(line => line.startsWith('#### ')).map(line => line.match(/^#### (\d+)\./)?.[1]);
const shape = (lines) => lines.filter(line => line.trim() && !line.startsWith('## ') && line !== '---').map(line => line.startsWith('#') ? line.match(/^#+ ?\d*/)[0] : line.startsWith('- **') ? '-b' : line.startsWith('- ') ? '-' : 'p');
// The privacy policy changed in 0.9.1 (encrypted audio from Android phones); the terms did not.
const EFFECTIVE = { privacy: '2026-12-04', terms: '2026-12-02' };

for (const page of Object.keys(LEGAL_PAGES)) {
  test(LEGAL_PAGES[page] + ' has every app language with the same structure, date and links', () => {
    const parts = parseLegal(markdown(page));
    assert.deepEqual(parts.map(part => part.code).sort(), [...CODES].sort());
    assert.deepEqual(parts.slice(0, 2).map(part => part.code), ['en', 'th'], 'English, then Thai');
    const english = parts.find(part => part.code === 'en');
    assert.deepEqual(headings(english.lines), ['1', '2', '3', '4', '5', '6', '7', '8']);
    const codeSpans = (lines) => lines.join('\n').match(/`[^`]+`/g)?.sort() ?? [];
    for (const part of parts) {
      assert.deepEqual(shape(part.lines), shape(english.lines), part.code + ': same headings, paragraphs and bullets as English');
      assert.ok(part.lines.some(line => /^\S/.test(line) && line.endsWith(EFFECTIVE[page])), part.code + ': effective date');
      assert.deepEqual(codeSpans(part.lines), codeSpans(english.lines), part.code + ': host names and paths unchanged');
      const html = renderPart(part.lines).html;
      for (const match of html.matchAll(/href="([^"]+)"/g)) assert.match(match[1], new RegExp('^(https://github\\.com/saycodedevelop/FREEMIC/|(privacy|terms)\\.html\\?lang=' + part.code.replace('-', '\\-') + '$)'), part.code);
    }
  });
}

test('the English privacy policy states what leaves the network and what is stored', () => {
  const text = parseLegal(markdown('privacy')).find(part => part.code === 'en').lines.join('\n');
  for (const claim of ['no accounts, no analytics, no ads and no tracking', 'nothing is sent to the developers', '`github.com`', '`api.github.com`', '`objects.githubusercontent.com`', '`ntfy.sh`', 'end-to-end encrypted', 'Mobile hotspot',
    '`Music/KaraokeLink`', 'random device ID', 'local storage', '**Camera (Android):**', 'never saved or sent', '**Notifications:**', '**Screen capture consent', '**Install apps:**', '#### 6. Children', 'Effective date: 2026-12-04',
    'app 0.9.1 or newer is encrypted on the network', 'encrypted by WebRTC', 'Control messages, and sound from older apps, are not encrypted']) assert.ok(text.includes(claim), claim);
  const terms = parseLegal(markdown('terms')).find(part => part.code === 'en').lines.join('\n');
  for (const claim of ['[MIT License](../LICENSE)', '"as is"', 'consent', 'lawful', 'ntfy.sh', 'saycode development', 'Effective date: 2026-12-02']) assert.ok(terms.includes(claim), claim);
});

test('the renderer escapes text and allows only known link targets', () => {
  const { title, html } = renderPart(['### A <b>&', '', 'x <script>alert(1)</script> **bold** `<i>`', '', '- [L](https://github.com/saycodedevelop/FREEMIC/issues)', '- [T](TERMS.md#th) and [P](PRIVACY.md)']);
  assert.equal(title, 'A <b>&');
  assert.ok(html.startsWith('<h1>A &lt;b&gt;&amp;</h1>'));
  assert.match(html, /<p>x &lt;script&gt;alert\(1\)&lt;\/script&gt; <strong>bold<\/strong> <code>&lt;i&gt;<\/code><\/p>/);
  assert.match(html, /<ul><li><a href="https:\/\/github\.com\/saycodedevelop\/FREEMIC\/issues">L<\/a><\/li><li><a href="terms\.html\?lang=th">T<\/a> and <a href="privacy\.html">P<\/a><\/li><\/ul>/);
  assert.equal(legalHref('../LICENSE'), 'https://github.com/saycodedevelop/FREEMIC/blob/main/LICENSE');
  assert.equal(legalHref('#pt-BR'), '?lang=pt-BR');
  for (const bad of ['javascript:alert(1)', 'http://example.com', '//evil.example', 'TERMS.md#xx', 'data:text/html,x', 'https://a.b/"onclick']) assert.throws(() => legalHref(bad), bad);
  assert.throws(() => renderPart(['### T', '<img src=x>']), /unsupported/);
  assert.throws(() => renderLegal('privacy', '<a id="en"></a>\n\n### Only English\n'), /missing/);
});

test('the apps label the policy links in every language', () => {
  for (const language of CODES) for (const key of ['privacyPolicy', 'termsOfUse']) assert.ok(messages[language][key]?.trim(), language + '.' + key);
  const sheet = fs.readFileSync(path.join(root, 'src/components/InfoSheets.tsx'), 'utf8');
  assert.match(sheet, /id="about-privacy" [^>]*href=\{'\.\/privacy\.html\?lang=' \+ language\} target="_blank" rel="noopener"/);
  assert.match(sheet, /id="about-terms" [^>]*href=\{'\.\/terms\.html\?lang=' \+ language\} target="_blank" rel="noopener"/);
  const workflow = fs.readFileSync(path.join(root, '..', '.github/workflows/web-mic.yml'), 'utf8');
  for (const file of ['docs/PRIVACY.md', 'docs/TERMS.md']) assert.ok(workflow.includes("- '" + file + "'"), 'Pages rebuild when ' + file + ' changes');
});

test('Arabic is shown right to left: html dir set by the page script, logical sides in the stylesheet', () => {
  const script = fs.readFileSync(path.join(root, 'src/legal/legal.ts'), 'utf8');
  assert.match(script, /document\.documentElement\.lang = language;[\s\S]*?document\.documentElement\.dir = shown\?\.dir === 'rtl' \? 'rtl' : 'ltr';/);
  // One script per page: the direction comes from the section, not from a shared module.
  assert.doesNotMatch(script, /^import (?!'\.\/legal\.css')/m);
  const css = fs.readFileSync(path.join(root, 'src/legal/legal.css'), 'utf8');
  assert.match(css, /ul \{ padding-inline-start: 22px; \}/);
  assert.match(css, /code \{[^}]*direction: ltr;\s*unicode-bidi: isolate;/, 'host names and paths stay left to right');
  for (const page of Object.keys(LEGAL_PAGES)) {
    const html = renderLegal(page);
    assert.equal((html.match(/ dir="rtl"/g) || []).length, 1, page + ': only the Arabic section');
    assert.match(html, /<section id="ar" data-lang="ar" lang="ar" dir="rtl">\n<h1>/, page);
  }
});

const dist = path.join(root, 'dist');
const built = fs.existsSync(path.join(dist, 'privacy.html'));
test('the built privacy.html and terms.html have the no-network CSP, external code only and all 14 languages', { skip: !built && 'run npm run build first' }, () => {
  assert.deepEqual(Object.fromEntries(LEGAL_CSP.split('; ').map(part => { const [name, ...values] = part.split(' '); return [name, values.join(' ')]; })), {
    'default-src': "'none'", 'script-src': "'self'", 'style-src': "'self'", 'font-src': "'self'", 'img-src': "'self'", 'base-uri': "'none'", 'form-action': "'none'",
  });
  for (const page of Object.keys(LEGAL_PAGES)) {
    const html = fs.readFileSync(path.join(dist, page + '.html'), 'utf8');
    assert.equal(html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1], LEGAL_CSP, page);
    assert.ok(html.indexOf('charset') < html.indexOf('Content-Security-Policy'));
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    assert.equal(scripts.length, 1, page);
    assert.match(scripts[0][1], /type="module"[^>]* src="\.\/assets\/legal-[\w-]+\.js"/); assert.equal(scripts[0][2].trim(), '');
    assert.match(html, /<link rel="stylesheet"[^>]* href="\.\/assets\/legal-[\w-]+\.css">/);
    assert.doesNotMatch(html, /\sstyle=|<style|\son\w+=|<img|<iframe|="\/(?!\/)/, page + ': no inline styles or handlers, no images, no absolute paths');
    // Only <a href> may point to another site; resources (src, <link href>) stay on this site.
    for (const match of html.matchAll(/<(\w+)\b[^>]*\b(?:src|href)="([^"]+)"/g)) if (match[1] !== 'a') assert.match(match[2], /^\.\//, page + ': ' + match[0]);
    // Every language in the switcher's order; Arabic right to left, even without JavaScript.
    assert.deepEqual([...html.matchAll(/<section id="([\w-]+)" data-lang="\1" lang="\1"(?: dir="(rtl)")?>/g)].map(match => [match[1], match[2] || 'ltr']), CODES.map(code => [code, textDirection(code)]), page);
    assert.match(html, /<section id="ar" data-lang="ar" lang="ar" dir="rtl">/, page);
    assert.deepEqual([...html.matchAll(/<a href="\?lang=([\w-]+)" hreflang="\1" lang="\1" data-lang="\1">([^<]+)<\/a>/g)].map(match => [match[1], match[2]]), LANGUAGES, page);
    assert.equal((html.match(/<h1>/g) || []).length, CODES.length);
  }
  const css = fs.readdirSync(path.join(dist, 'assets')).filter(name => /^legal-.*\.css$/.test(name)).map(name => fs.readFileSync(path.join(dist, 'assets', name), 'utf8')).join('\n');
  assert.match(css, /font-family:\s*"?Sarabun"?/);
  assert.match(css, /url\("?\.?\/?sarabun-thai-regular-[\w-]+\.woff2"?\)/, 'self-hosted Sarabun for Thai');
  assert.doesNotMatch(css, /https?:\/\//, 'no remote fonts or images');
});
