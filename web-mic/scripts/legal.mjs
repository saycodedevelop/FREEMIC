// Builds the static Privacy Policy and Terms of Use pages (privacy.html, terms.html) from
// docs/PRIVACY.md and docs/TERMS.md, so the repository Markdown is the only source of the text.
// vite.config.ts replaces the `<!-- legal:privacy -->` / `<!-- legal:terms -->` placeholder in
// the page templates with renderLegal(). Each language is one `<a id="code"></a>` + `## Name`
// part of the Markdown; it becomes `<section data-lang="code">` (with dir="rtl" for Arabic), and
// src/legal/legal.ts shows the one picked from ?lang=, the web microphone's saved language or
// navigator.languages.
// Only the small Markdown subset the documents use is supported: `###` (page title), `####`,
// paragraphs, `- ` lists, **bold**, `code` and [links](...). Everything is HTML-escaped.
import fs from 'node:fs';
import path from 'node:path';
import { LANGUAGES } from '../src/engine/messages.js';
import { textDirection } from '../src/engine/locale.js';

export const LEGAL_PAGES = { privacy: 'PRIVACY.md', terms: 'TERMS.md' };
const DOCS = path.resolve(import.meta.dirname, '..', '..', 'docs');
const REPOSITORY = 'https://github.com/saycodedevelop/FREEMIC/blob/main/';
const CODES = LANGUAGES.map(([code]) => code);

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Markdown link target -> page URL: the other policy page, a language of this page or GitHub. */
export function legalHref(target) {
  if (/^https:\/\/[\w.-]+(\/[\w./%#?=&~-]*)?$/.test(target)) return target;
  const page = target.match(/^(PRIVACY|TERMS)\.md(?:#([\w-]+))?$/);
  if (page) return page[1].toLowerCase() + '.html' + (page[2] ? '?lang=' + checkCode(page[2]) : '');
  const anchor = target.match(/^#([\w-]+)$/);
  if (anchor) return '?lang=' + checkCode(anchor[1]);
  if (/^\.\.\/[\w.-]+$/.test(target)) return REPOSITORY + target.slice(3);
  throw new Error('unsupported link in legal document: ' + target);
}
function checkCode(code) {
  if (!CODES.includes(code)) throw new Error('unknown language in link: ' + code);
  return code;
}

function inline(text) {
  return text.split(/(`[^`]+`)/).map((part, index) => {
    if (index % 2) return '<code>' + escape(part.slice(1, -1)) + '</code>';
    let html = '', last = 0;
    for (const match of part.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)) {
      html += escape(part.slice(last, match.index)) + '<a href="' + escape(legalHref(match[2])) + '">' + escape(match[1]) + '</a>';
      last = match.index + match[0].length;
    }
    return (html + escape(part.slice(last))).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  }).join('');
}

/** Splits a legal document into its language parts: [{ code, lines }] in document order. */
export function parseLegal(markdown) {
  const parts = [];
  let current = null;
  for (const line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    const start = line.match(/^<a id="([\w-]+)"><\/a>$/);
    if (start) { parts.push(current = { code: checkCode(start[1]), lines: [] }); continue; }
    if (current) current.lines.push(line);
  }
  return parts;
}

/** HTML of one language part. Returns { title, html }. */
export function renderPart(lines) {
  const out = [];
  let title = '', paragraph = [], list = [];
  const flush = () => {
    if (paragraph.length) out.push('<p>' + inline(paragraph.join(' ')) + '</p>');
    if (list.length) out.push('<ul>' + list.map(item => '<li>' + inline(item) + '</li>').join('') + '</ul>');
    paragraph = []; list = [];
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line === '---' || /^## /.test(line)) { flush(); continue; } // language name: shown by the switcher
    let match;
    if ((match = line.match(/^### (.+)$/))) { flush(); title = match[1]; out.push('<h1>' + inline(title) + '</h1>'); }
    else if ((match = line.match(/^#### (.+)$/))) { flush(); out.push('<h2>' + inline(match[1]) + '</h2>'); }
    else if ((match = line.match(/^- (.+)$/))) { if (paragraph.length) flush(); list.push(match[1]); }
    else if (/^[#<>|]/.test(line)) throw new Error('unsupported Markdown in legal document: ' + line);
    else { if (list.length) flush(); paragraph.push(line); }
  }
  flush();
  if (!title) throw new Error('legal document part without a ### title');
  return { title, html: out.join('\n') };
}

/** Body of privacy.html / terms.html: language switcher, every language section and a footer. */
export function renderLegal(page, markdown = fs.readFileSync(path.join(DOCS, LEGAL_PAGES[page]), 'utf8')) {
  if (!Object.hasOwn(LEGAL_PAGES, page)) throw new Error('unknown legal page: ' + page);
  const parts = parseLegal(markdown);
  const byCode = new Map(parts.map(part => [part.code, part]));
  const missing = CODES.filter(code => !byCode.has(code));
  if (missing.length || parts.length !== CODES.length) throw new Error(LEGAL_PAGES[page] + ': languages missing or repeated: ' + missing.join(' '));
  const nav = LANGUAGES.map(([code, name]) => '<a href="?lang=' + code + '" hreflang="' + code + '" lang="' + code + '" data-lang="' + code + '">' + escape(name) + '</a>').join('\n');
  // Sections in the switcher's order; without JavaScript all of them are shown, one after another
  // (Arabic right to left even then).
  const sections = CODES.map(code => '<section id="' + code + '" data-lang="' + code + '" lang="' + code + '"' + (textDirection(code) === 'rtl' ? ' dir="rtl"' : '') + '>\n' + renderPart(byCode.get(code).lines).html + '\n</section>').join('\n');
  return '<header class="bar"><a class="brand" href="./">KaraokeLink</a>\n<nav class="languages" aria-label="Language">\n' + nav + '\n</nav></header>\n'
    + '<main>\n' + sections + '\n</main>\n'
    + '<footer><a href="https://github.com/saycodedevelop/FREEMIC">KaraokeLink</a> · saycode development</footer>';
}
