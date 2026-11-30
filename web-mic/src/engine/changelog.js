// Parses the repository CHANGELOG.md into plain-text structures. Output is only ever rendered
// as React text children (never as HTML).
export const WebMicChangelog = (() => {
  const LANGUAGE = /^\[([A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})?)\]\s*/;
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
        const version = clean(bracket ? bracket[1] : head);
        release = { version, unreleased: /^unreleased$/i.test(version), title: clean((bracket ? bracket[2] : '').replace(/^[-—–:\s]+/, '')), sections: [] };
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
  return { clean, parse, localize };
})();
