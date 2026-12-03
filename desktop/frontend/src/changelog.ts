// Parses the embedded CHANGELOG.md into plain-text entries. Rendering uses React text nodes
// only (never innerHTML), so markup in the changelog is displayed as text.
import { intlLocale } from './i18n';

// Release headings carry their publish time: `## [0.7.8] - 2026-12-02 02:02:20 +07:00`, a range
// `## [0.5.x] - <start> – <end>` for aggregated sections, optionally followed by a suffix (`— Preview`).

export interface ChangelogGroup { language?: string; heading: string; items: string[] }
/** times: ISO 8601 timestamps with offset, one per release or start and end of a range. */
export interface Release { version: string; suffix: string; times: string[]; groups: ChangelogGroup[] }
export interface Entry { latest: boolean; version: string; suffix: string; times: string[]; groups: { heading: string; items: string[] }[] }

const TIMESTAMP = String.raw`(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)\s*(Z|[+-]\d{2}:?\d{2})`;
const DATED = new RegExp(String.raw`^\s*[-–—:]?\s*${TIMESTAMP}(?:\s*[–—-]\s*${TIMESTAMP})?(.*)$`);

// Declared by vite.config.mts: the commit time of the build (ISO 8601), '' when unknown.
declare const __BUILD_TIME__: string | undefined;
export const BUILD_TIME = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : '';

function iso(date: string, time: string, zone: string): string | null {
  const value = `${date}T${time}${/^[+-]\d{4}$/.test(zone) ? `${zone.slice(0, 3)}:${zone.slice(3)}` : zone}`;
  return Number.isNaN(Date.parse(value)) ? null : value;
}

/** `2026-12-02 02:02:20 +07:00` (or ISO with `T`/`Z`) as ISO 8601, or null. */
export function timestamp(text: unknown): string | null {
  const match = new RegExp(String.raw`^\s*${TIMESTAMP}\s*$`).exec(String(text ?? ''));
  return match ? iso(match[1], match[2], match[3]) : null;
}

// "- <time> [– <end>] [suffix]" after the version; anything else stays the suffix as written.
function dated(rest: string): { times: string[]; suffix: string } {
  const match = DATED.exec(rest);
  if (match) {
    const start = iso(match[1], match[2], match[3]);
    const end = match[4] ? iso(match[4], match[5], match[6]) : null;
    if (start && (!match[4] || end)) return { times: end ? [start, end] : [start], suffix: match[7].trim() };
  }
  return { times: [], suffix: rest.trim() };
}

/** Date and time in the UI language (Western digits, also in Arabic) and the viewer's time zone (or
 *  timeZone); a range reads "start – end". */
export function formatTimes(times: string[], language: string, timeZone?: string): string {
  let format: Intl.DateTimeFormat;
  try { format = new Intl.DateTimeFormat(intlLocale(language), { dateStyle: 'medium', timeStyle: 'medium', timeZone }); }
  catch { format = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'medium', timeZone }); }
  return times.map((time) => format.format(new Date(time))).join(' – ');
}

export function clean(text: string): string {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`+/g, '')
    .replace(/\*\*|__/g, '')
    .trim();
}

export function parse(markdown: unknown): Release[] {
  const releases: Release[] = [];
  let release: Release | null = null;
  let group: ChangelogGroup | null = null;
  let item = false;
  for (const raw of String(markdown || '').split(/\r?\n/)) {
    const line = raw.trimEnd();
    const version = /^##\s+(.*)$/.exec(line);
    if (version && !line.startsWith('###')) {
      const match = /^\[([^\]]+)\]\s*(.*)$/.exec(version[1].trim());
      const { times, suffix } = dated(match ? match[2] : '');
      release = { version: clean(match ? match[1] : version[1]), suffix: clean(suffix), times, groups: [] };
      releases.push(release); group = null; item = false;
      continue;
    }
    if (!release) continue;
    const heading = /^###\s+(.*)$/.exec(line);
    if (heading) {
      const localized = /^\[([A-Za-z]{2,3}(?:-[A-Za-z]{2,4})?)\]\s*(.*)$/.exec(heading[1].trim());
      group = localized ? { language: localized[1], heading: clean(localized[2]), items: [] } : { heading: clean(heading[1]), items: [] };
      release.groups.push(group); item = false;
      continue;
    }
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    if (bullet) {
      if (!group) { group = { heading: '', items: [] }; release.groups.push(group); }
      group.items.push(clean(bullet[1])); item = true;
      continue;
    }
    if (!line.trim()) { item = false; continue; }
    if (item && group && /^\s+/.test(line)) group.items[group.items.length - 1] += ' ' + clean(line);
  }
  return releases;
}

// Unreleased notes describe the running build (shown with buildTime) and keep only the UI language
// (English fallback). Entries keep the file order: newest first.
export function entries(markdown: unknown, language: string, buildTime = ''): Entry[] {
  const result: Entry[] = [];
  for (const release of parse(markdown)) {
    let groups: { heading: string; items: string[]; language?: string }[] = release.groups;
    const latest = release.version.toLowerCase() === 'unreleased';
    const localized = groups.filter((value) => value.language);
    if (localized.length) {
      const pick = localized.find((value) => value.language === language)
        || localized.find((value) => value.language!.split('-')[0] === String(language).split('-')[0])
        || localized.find((value) => value.language === 'en')
        || localized[0];
      groups = [{ heading: '', items: pick.items }];
    }
    groups = groups.filter((value) => value.items.length);
    if (!groups.length) continue;
    result.push({
      latest,
      version: latest ? '' : release.version,
      suffix: latest ? '' : release.suffix,
      times: latest ? [timestamp(buildTime)].filter((time): time is string => !!time) : release.times,
      groups: groups.map(({ heading, items }) => ({ heading, items })),
    });
  }
  return result;
}
