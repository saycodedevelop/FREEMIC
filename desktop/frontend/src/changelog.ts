// Parses the embedded CHANGELOG.md into plain-text entries. Rendering uses React text nodes
// only (never innerHTML), so markup in the changelog is displayed as text.

export interface ChangelogGroup { language?: string; heading: string; items: string[] }
export interface Release { version: string; suffix: string; groups: ChangelogGroup[] }
export interface Entry { latest: boolean; version: string; suffix: string; groups: { heading: string; items: string[] }[] }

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
      release = { version: clean(match ? match[1] : version[1]), suffix: clean(match ? match[2] : ''), groups: [] };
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

// Unreleased notes describe the running build and keep only the UI language (English fallback).
export function entries(markdown: unknown, language: string): Entry[] {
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
      groups: groups.map(({ heading, items }) => ({ heading, items })),
    });
  }
  return result;
}
