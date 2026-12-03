import { expect, test } from 'vitest';
import { BUILD_TIME, entries, formatTimes, parse, timestamp } from '@/changelog';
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

test('UI languages without changelog notes (ru, ja, ko, es, pt-BR, fr, de, hi, ar) get the English notes', () => {
  const sample = '## [Unreleased]\n### [th] ไทย\n- ไทย\n### [en] English\n- English note\n### [zh-CN] 简体中文\n- 中文\n## [0.5.0] 2026-01-01\n### Added\n- Older\n';
  const english = entries(sample, 'en');
  expect(english[0].groups[0].items).toEqual(['English note']);
  for (const language of ['ru', 'ja', 'ko', 'es', 'pt-BR', 'fr', 'de', 'hi', 'ar']) expect(entries(sample, language), language).toEqual(english);
});

test('parser strips markdown, joins continuation lines and falls back to English', () => {
  const sample = ['## [Unreleased]', '### [en] English', '- See [the docs](https://example.test) and `npm test`', '  continued line',
    '### [th] ไทย', '- ไทย', '', '## [0.1.0] — Preview', '- First', ''].join('\n');
  expect(entries(sample, 'fr')).toEqual([
    { latest: true, version: '', suffix: '', times: [], groups: [{ heading: '', items: ['See the docs and npm test continued line'] }] },
    { latest: false, version: '0.1.0', suffix: '— Preview', times: [], groups: [{ heading: '', items: ['First'] }] },
  ]);
  expect(entries(sample, 'th')[0].groups[0].items[0]).toBe('ไทย');
  expect(entries('', 'en')).toEqual([]);
  expect(entries('## [0.2.0]\n### Added\n- **Bold** <b>tag</b>\n### Empty\n', 'en')).toEqual([
    { latest: false, version: '0.2.0', suffix: '', times: [], groups: [{ heading: 'Added', items: ['Bold <b>tag</b>'] }] },
  ]);
});

test('release headings give the version, its publish time (or range) and the suffix, in file order', () => {
  const sample = ['## [Unreleased]', '### [en] English', '- Next', '### [th] ไทย', '- ถัดไป',
    '## [0.7.8] - 2026-12-02 02:02:20 +07:00', '### [en] English', '- Feedback',
    '## [0.5.x] - 2026-11-30 20:24:55 +07:00 – 2026-11-30 23:41:15 +07:00', '- Range',
    '## [0.1.0] - 2026-11-21 23:14:42 +07:00 — Preview', '- First', '## [0.0.9] 2026-01-01', '- Undated', ''].join('\n');
  const list = entries(sample, 'en', '2026-12-03T10:00:00+07:00');
  expect(list.map((entry) => [entry.latest, entry.version, entry.suffix, entry.times])).toEqual([
    [true, '', '', ['2026-12-03T10:00:00+07:00']],
    [false, '0.7.8', '', ['2026-12-02T02:02:20+07:00']],
    [false, '0.5.x', '', ['2026-11-30T20:24:55+07:00', '2026-11-30T23:41:15+07:00']],
    [false, '0.1.0', '— Preview', ['2026-11-21T23:14:42+07:00']],
    [false, '0.0.9', '2026-01-01', []],
  ]);
  expect(entries(sample, 'en')[0].times).toEqual([]);
  expect(entries(sample, 'en', 'not a time')[0].times).toEqual([]);
  expect(timestamp('2026-12-02 02:02:20 +0700')).toBe('2026-12-02T02:02:20+07:00');
  expect(timestamp('2026-12-01T19:02:20Z')).toBe('2026-12-01T19:02:20Z');
  expect(timestamp('')).toBeNull();
});

test('times are shown as date and time in the UI language and converted to the local time zone', () => {
  const normalize = (text: string) => text.replace(/[\u202f\u00a0]/g, ' '); // narrow and no-break spaces before AM/PM
  expect(normalize(formatTimes(['2026-12-02T02:02:20+07:00'], 'en', 'Asia/Bangkok'))).toBe('Dec 2, 2026, 2:02:20 AM');
  expect(normalize(formatTimes(['2026-12-02T02:02:20+07:00'], 'en', 'UTC'))).toBe('Dec 1, 2026, 7:02:20 PM');
  expect(formatTimes(['2026-12-02T02:02:20+07:00'], 'th', 'Asia/Bangkok')).toBe('2 ธ.ค. 2569 02:02:20');
  expect(formatTimes(['2026-11-30T20:24:55+07:00', '2026-11-30T23:41:15+07:00'], 'th', 'Asia/Bangkok')).toBe('30 พ.ย. 2569 20:24:55 – 30 พ.ย. 2569 23:41:15');
  expect(formatTimes(['2026-12-02T02:02:20+07:00'], 'de', 'Asia/Bangkok')).toBe('02.12.2026, 02:02:20');
  // Arabic: Arabic month names with Western digits (not ٠١٢…), as on the web microphone.
  const arabic = formatTimes(['2026-12-02T02:02:20+07:00'], 'ar', 'Asia/Bangkok');
  expect(arabic).toMatch(/2026/);
  expect(arabic).toMatch(/2:02:20/);
  expect(arabic).toMatch(/\p{Script=Arabic}/u);
  expect(arabic).not.toMatch(/(?![0-9])\p{Nd}/u);
  // Without a time zone: the viewer's own.
  expect(formatTimes(['2026-12-02T02:02:20+07:00'], 'en')).toBe(new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'medium' }).format(new Date('2026-12-01T19:02:20Z')));
});

test('the real CHANGELOG.md gives every release a time and the build time is the commit time', () => {
  const list = entries(realChangelog, 'en', BUILD_TIME);
  for (const entry of list.filter((value) => !value.latest)) expect(entry.times.length, entry.version).toBeGreaterThan(0);
  expect(BUILD_TIME === '' || timestamp(BUILD_TIME) === BUILD_TIME).toBe(true);
  if (BUILD_TIME && list[0].latest) expect(list[0].times).toEqual([BUILD_TIME]);
});
