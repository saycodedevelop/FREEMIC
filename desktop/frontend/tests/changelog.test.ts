import { expect, test } from 'vitest';
import { entries, parse } from '@/changelog';
import { realChangelog } from './host';

test('the real CHANGELOG.md gives each UI language its unreleased notes and keeps older releases', () => {
  const source = realChangelog.replace(/\r?\n/g, '\r\n');
  for (const language of ['th', 'en', 'zh-CN', 'vi', 'id']) {
    const list = entries(source, language);
    expect(list[0].latest, language).toBe(true);
    const localized = parse(source)[0].groups.find((group) => group.language === language);
    expect(localized, language).toBeTruthy();
    expect(list[0].groups[0].items, language).toEqual(localized!.items);
    expect(list[0].groups[0].items.length, language).toBeGreaterThan(0);
    const older = list.find((entry) => entry.version === '0.3.1');
    expect(older && older.groups[0].heading && older.groups[0].items.length, language).toBeTruthy();
    for (const entry of list) for (const group of entry.groups) for (const item of group.items) expect(item, language).not.toMatch(/[`\r]|\]\(/);
  }
});

test('UI languages without changelog notes (ru, ja, ko, es, pt-BR, fr, de, hi) get the English notes', () => {
  const sample = '## [Unreleased]\n### [th] ไทย\n- ไทย\n### [en] English\n- English note\n### [zh-CN] 简体中文\n- 中文\n## [0.5.0] 2026-01-01\n### Added\n- Older\n';
  const english = entries(sample, 'en');
  expect(english[0].groups[0].items).toEqual(['English note']);
  for (const language of ['ru', 'ja', 'ko', 'es', 'pt-BR', 'fr', 'de', 'hi']) expect(entries(sample, language), language).toEqual(english);
});

test('parser strips markdown, joins continuation lines and falls back to English', () => {
  const sample = ['## [Unreleased]', '### [en] English', '- See [the docs](https://example.test) and `npm test`', '  continued line',
    '### [th] ไทย', '- ไทย', '', '## [0.1.0] — Preview', '- First', ''].join('\n');
  expect(entries(sample, 'fr')).toEqual([
    { latest: true, version: '', suffix: '', groups: [{ heading: '', items: ['See the docs and npm test continued line'] }] },
    { latest: false, version: '0.1.0', suffix: '— Preview', groups: [{ heading: '', items: ['First'] }] },
  ]);
  expect(entries(sample, 'th')[0].groups[0].items[0]).toBe('ไทย');
  expect(entries('', 'en')).toEqual([]);
  expect(entries('## [0.2.0]\n### Added\n- **Bold** <b>tag</b>\n### Empty\n', 'en')).toEqual([
    { latest: false, version: '0.2.0', suffix: '', groups: [{ heading: 'Added', items: ['Bold <b>tag</b>'] }] },
  ]);
});
