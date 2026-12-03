// Parses the repository CHANGELOG.md into plain-text structures. Output is only ever rendered
// as React text children (never as HTML). Release headings carry their publish time:
// `## [0.7.8] - 2026-12-02 02:02:20 +07:00`, a range `## [0.5.x] - <start> – <end>` for aggregated
// sections, optionally followed by a suffix (`— Preview`).
import { intlLocale } from './locale.js';

export const WebMicChangelog = (() => {
  const LANGUAGE = /^\[([A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})?)\]\s*/;
  const TIMESTAMP = String.raw`(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)\s*(Z|[+-]\d{2}:?\d{2})`;
  const DATED = new RegExp(String.raw`^\s*[-–—:]?\s*${TIMESTAMP}(?:\s*[–—-]\s*${TIMESTAMP})?(.*)$`);
  const SINGLE = new RegExp(String.raw`^\s*${TIMESTAMP}\s*$`);
  function iso(date, time, zone) {
    const value = date + 'T' + time + (/^[+-]\d{4}$/.test(zone) ? zone.slice(0, 3) + ':' + zone.slice(3) : zone);
    return Number.isNaN(Date.parse(value)) ? null : value;
  }
  /** `2026-12-02 02:02:20 +07:00` (or ISO with T/Z) as ISO 8601, or null. */
  function timestamp(text) {
    const match = SINGLE.exec(String(text ?? ''));
    return match ? iso(match[1], match[2], match[3]) : null;
  }
  // "- <time> [– <end>] [suffix]" after the version; anything else stays the title as written.
  function dated(rest) {
    const match = DATED.exec(rest);
    if (match) {
      const start = iso(match[1], match[2], match[3]), end = match[4] ? iso(match[4], match[5], match[6]) : null;
      if (start && (!match[4] || end)) return { times: end ? [start, end] : [start], rest: match[7] };
    }
    return { times: [], rest };
  }
  /** Date and time in the UI language and the viewer's time zone (or timeZone); a range reads "start – end".
   *  Western digits in every language (Arabic: ar-u-nu-latn, not ٠-٩). */
  function formatTimes(times, language, timeZone) {
    let format;
    try { format = new Intl.DateTimeFormat(intlLocale(language), { dateStyle: 'medium', timeStyle: 'medium', timeZone }); }
    catch { format = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'medium', timeZone }); }
    return times.map(time => format.format(new Date(time))).join(' – ');
  }
  function clean(text) {
    return String(text)
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/`+/g, '')
      .replace(/(\*\*|__)(.+?)\1/g, '$2')
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function parse(markdown) {
    const releases = []; let release = null, section = null;
    for (const raw of String(markdown || '').replace(/\r\n?/g, '\n').split('\n')) {
      const line = raw.trimEnd();
      let match;
      if ((match = /^##\s+(?!#)(.*)$/.exec(line))) {
        const head = match[1].trim(), bracket = /^\[([^\]]+)\]\s*(.*)$/.exec(head);
        const version = clean(bracket ? bracket[1] : head), { times, rest } = dated(bracket ? bracket[2] : '');
        release = { version, unreleased: /^unreleased$/i.test(version), title: clean(rest.replace(/^[-—–:\s]+/, '')), times, sections: [] };
        releases.push(release); section = null;
      } else if (!release) {
        continue;
      } else if ((match = /^###\s+(.*)$/.exec(line))) {
        const head = match[1].trim(), lang = LANGUAGE.exec(head);
        section = { heading: clean(lang ? head.slice(lang[0].length) : head), language: lang ? lang[1] : null, items: [] };
        release.sections.push(section);
      } else if ((match = /^\s*[-*+]\s+(.*)$/.exec(line))) {
        if (!section) { section = { heading: '', language: null, items: [] }; release.sections.push(section); }
        const text = clean(match[1]); if (text) section.items.push(text);
      } else if (line.trim() && section && section.items.length && /^\s{2,}\S/.test(line)) {
        section.items[section.items.length - 1] += ' ' + clean(line);
      } else if (line.trim() && !/^#/.test(line.trim())) {
        if (!section) { section = { heading: '', language: null, items: [] }; release.sections.push(section); }
        const text = clean(line); if (text) section.items.push(text);
      }
    }
    return releases;
  }
  // Releases with [lang] subsections show only the matching language (fallback en, then first); others show as-is.
  function localize(release, language) {
    const tagged = release.sections.filter(section => section.language);
    if (!tagged.length) return release.sections;
    const pick = tagged.find(section => section.language === language) || tagged.find(section => section.language === 'en') || tagged[0];
    return [{ heading: '', language: pick.language, items: pick.items }];
  }
  return { clean, parse, localize, timestamp, formatTimes };
})();
