// Privacy Policy / Terms of Use pages (privacy.html, terms.html, built from docs/PRIVACY.md and
// docs/TERMS.md by scripts/legal.mjs). Every language is in the page; this shows one: ?lang=xx
// (the apps' links), else the language chosen in the web microphone on this site, else the first
// supported browser language (same rules as pickLanguage in src/engine/messages.js), else English.
// Arabic is shown right to left: html dir follows the section's dir, which scripts/legal.mjs
// writes from src/engine/locale.js (not imported here, so the page keeps one script). Reads nothing else and sends nothing: the page's
// CSP has no connect-src.
import './legal.css';

const STORAGE = 'karaokelink.webLanguage';
const sections = [...document.querySelectorAll<HTMLElement>('section[data-lang]')];
const codes = sections.map(section => section.dataset.lang || '');

function pick(preferred: readonly (string | null | undefined)[]): string | undefined {
  for (const tag of preferred) {
    const value = String(tag || '').toLowerCase(), base = value.split('-')[0];
    if (!value) continue;
    const match = codes.find(code => code.toLowerCase() === value) || codes.find(code => code.split('-')[0].toLowerCase() === base);
    if (match) return match;
  }
  return undefined;
}

function saved(): string | null {
  try { return localStorage.getItem(STORAGE); } catch { return null; }
}

function show(language: string) {
  for (const section of sections) section.hidden = section.dataset.lang !== language;
  document.documentElement.lang = language;
  const shown = sections.find(section => section.dataset.lang === language);
  document.documentElement.dir = shown?.dir === 'rtl' ? 'rtl' : 'ltr';
  const title = shown?.querySelector('h1')?.textContent;
  if (title) document.title = title;
  for (const link of document.querySelectorAll<HTMLAnchorElement>('nav a[data-lang]')) {
    if (link.dataset.lang === language) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  }
}

const asked = new URLSearchParams(location.search).get('lang');
const browser = navigator.languages?.length ? navigator.languages : [navigator.language];
show(pick([asked]) || pick([saved()]) || pick(browser) || 'en');

// The switcher changes the language in place and keeps it in the address for sharing.
document.querySelector('nav.languages')?.addEventListener('click', event => {
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[data-lang]');
  if (!link?.dataset.lang || event.defaultPrevented || (event as MouseEvent).button || (event as MouseEvent).ctrlKey || (event as MouseEvent).metaKey) return;
  event.preventDefault();
  show(link.dataset.lang);
  history.replaceState(null, '', '?lang=' + link.dataset.lang);
  scrollTo(0, 0);
});
