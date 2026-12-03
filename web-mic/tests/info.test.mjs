import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { WebMicChangelog as changelog } from '../src/engine/changelog.js';
import { messages } from '../src/engine/messages.js';
const read = (file) => fs.readFileSync(new URL(file, import.meta.url), 'utf8');
const plain = (value) => JSON.parse(JSON.stringify(value));
const parse = (text) => plain(changelog.parse(text)), localize = (release, language) => plain(changelog.localize(release, language)), clean = changelog.clean;
// The changelog keeps five languages; the other UI languages read its English section.
const CHANGELOG_LANGUAGES = ['th', 'en', 'zh-CN', 'vi', 'id'];
const LANGUAGES = ['th', 'en', 'zh-CN', 'vi', 'id', 'ru', 'ja', 'ko', 'es', 'pt-BR', 'fr', 'de', 'hi', 'ar'];
const SAMPLE = `# Changelog

## [Unreleased]

### [th] ไทย

- รองรับไมค์ 8 เครื่อง
- ดู [README](README.md) และ \`npm test\`

### [en] English

- Support **8** microphones, see [docs](https://example.com/a_(b))
- Second line
  continues here

### [zh-CN] 简体中文

- 支持 8 个麦克风

## [0.3.1]

### เก็บรายละเอียด

- ปรับโทนสี

### การทดสอบ

- เพิ่มการทดสอบ

## [0.1.0] — Preview

- เปิดเพลงในแอป
`;

test('parses releases, language subsections and free headings', () => {
  const releases = parse(SAMPLE);
  assert.deepEqual(releases.map(r => [r.version, r.unreleased, r.title]), [['Unreleased', true, ''], ['0.3.1', false, ''], ['0.1.0', false, 'Preview']]);
  assert.deepEqual(releases[0].sections.map(s => s.language), ['th', 'en', 'zh-CN']);
  assert.deepEqual(releases[1].sections.map(s => [s.heading, s.language, s.items]), [['เก็บรายละเอียด', null, ['ปรับโทนสี']], ['การทดสอบ', null, ['เพิ่มการทดสอบ']]]);
  assert.deepEqual(releases[2].sections, [{ heading: '', language: null, items: ['เปิดเพลงในแอป'] }]);
});

test('strips markdown links, backticks and emphasis and joins wrapped bullets', () => {
  const [latest] = parse(SAMPLE);
  assert.deepEqual(latest.sections[0].items, ['รองรับไมค์ 8 เครื่อง', 'ดู README และ npm test']);
  assert.equal(latest.sections[1].items[0].startsWith('Support 8 microphones, see docs'), true);
  assert.equal(latest.sections[1].items[1], 'Second line continues here');
  assert.equal(clean('<img src=x onerror=alert(1)>`a` [b](c)'), 'a b');
});

test('localizes the unreleased release with English fallback and keeps Thai-only releases as-is', () => {
  const [latest, older] = parse(SAMPLE);
  assert.deepEqual(localize(latest, 'zh-CN'), [{ heading: '', language: 'zh-CN', items: ['支持 8 个麦克风'] }]);
  assert.equal(localize(latest, 'vi')[0].language, 'en');
  for (const language of ['ru', 'ja', 'ko', 'es', 'pt-BR', 'fr', 'de', 'hi', 'ar']) assert.deepEqual(localize(latest, language), localize(latest, 'en'), language);
  assert.equal(localize(latest, 'th')[0].items.length, 2);
  assert.deepEqual(localize(older, 'en'), older.sections);
});

test('release headings give the publish time (or range) and keep suffixes, in file order', () => {
  const releases = parse(['## [Unreleased]', '- Next', '## [0.7.8] - 2026-12-02 02:02:20 +07:00', '- Feedback',
    '## [0.5.x] - 2026-11-30 20:24:55 +07:00 – 2026-11-30 23:41:15 +07:00', '- Range',
    '## [0.1.0] - 2026-11-21 23:14:42 +07:00 — Preview', '- First', '## [0.0.9] — Preview', '- Undated', ''].join('\n'));
  assert.deepEqual(releases.map(r => [r.version, r.title, r.times]), [
    ['Unreleased', '', []],
    ['0.7.8', '', ['2026-12-02T02:02:20+07:00']],
    ['0.5.x', '', ['2026-11-30T20:24:55+07:00', '2026-11-30T23:41:15+07:00']],
    ['0.1.0', 'Preview', ['2026-11-21T23:14:42+07:00']],
    ['0.0.9', 'Preview', []],
  ]);
  assert.equal(changelog.timestamp('2026-12-02 02:02:20 +0700'), '2026-12-02T02:02:20+07:00');
  assert.equal(changelog.timestamp('2026-12-01T19:02:20Z'), '2026-12-01T19:02:20Z');
  assert.equal(changelog.timestamp(''), null);
  assert.equal(changelog.timestamp('<script>'), null);
});

test('release times show date and time in the UI language, converted to the local time zone', () => {
  const normalize = (text) => text.replace(/[  ]/g, ' ');
  assert.equal(normalize(changelog.formatTimes(['2026-12-02T02:02:20+07:00'], 'en', 'Asia/Bangkok')), 'Dec 2, 2026, 2:02:20 AM');
  assert.equal(normalize(changelog.formatTimes(['2026-12-02T02:02:20+07:00'], 'en', 'UTC')), 'Dec 1, 2026, 7:02:20 PM');
  assert.equal(changelog.formatTimes(['2026-12-02T02:02:20+07:00'], 'th', 'Asia/Bangkok'), '2 ธ.ค. 2569 02:02:20');
  assert.equal(changelog.formatTimes(['2026-11-30T20:24:55+07:00', '2026-11-30T23:41:15+07:00'], 'th', 'Asia/Bangkok'), '30 พ.ย. 2569 20:24:55 – 30 พ.ย. 2569 23:41:15');
  assert.equal(changelog.formatTimes(['2026-12-02T02:02:20+07:00'], 'en'), new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'medium' }).format(new Date('2026-12-01T19:02:20Z')));
  for (const language of LANGUAGES) assert.match(changelog.formatTimes(['2026-12-02T02:02:20+07:00'], language, 'Asia/Bangkok'), /02[:.]20/, language);
  // Arabic: Western digits (ar-u-nu-latn), also for a regional tag whose default is ٠-٩, and the right time.
  for (const language of ['ar', 'ar-SA', 'ar-EG']) {
    const shown = changelog.formatTimes(['2026-12-02T02:02:20+07:00'], language, 'Asia/Bangkok');
    assert.doesNotMatch(shown, /[٠-٩۰-۹]/, language + ': ' + shown);
    assert.match(shown, /2026/, language + ': ' + shown); assert.match(shown, /\b2:02:20\b/, language + ': ' + shown);
  }
  assert.match(changelog.formatTimes(['2026-12-02T02:02:20+07:00'], 'ar', 'UTC'), /2026.*7:02:20/, 'converted to the time zone');
});

test('parses the repository CHANGELOG with every web language for the latest release', () => {
  const releases = parse(read('../../CHANGELOG.md'));
  assert.ok(releases.length > 1);
  assert.equal(releases[0].unreleased, true);
  for (const release of releases.slice(1)) assert.ok(release.times.length > 0, release.version + ' has its release time');
  for (const language of LANGUAGES) {
    const [part] = localize(releases[0], language);
    assert.equal(part.language, CHANGELOG_LANGUAGES.includes(language) ? language : 'en', language);
    assert.ok(part.items.length > 0);
    assert.ok(part.items.every(item => !/\]\(|`/.test(item)), language);
  }
  assert.deepEqual(parse(''), []);
  assert.deepEqual(parse('not a changelog'), []);
});

test('every message key exists and is non-empty in all 14 languages', () => {
  assert.deepEqual(Object.keys(messages).sort(), [...LANGUAGES].sort());
  const keys = new Set(LANGUAGES.flatMap(language => Object.keys(messages[language])));
  for (const language of LANGUAGES) for (const key of keys) assert.ok(typeof messages[language][key] === 'string' && messages[language][key].trim(), language + '.' + key);
  for (const language of LANGUAGES) {
    assert.ok(messages[language].latest.includes('{version}'), language + '.latest');
    assert.match(messages[language].full, /8/, language + '.full');
    assert.doesNotMatch(messages[language].full, /two|สอง|两|hai|dua/i, language + '.full');
    for (const [key, value] of Object.entries(messages[language])) assert.deepEqual(value.match(/\{\w+\}/g) || [], messages.en[key].match(/\{\w+\}/g) || [], language + '.' + key + ' placeholders');
    assert.match(messages[language].developer, /saycode development/, language + '.developer');
    assert.match(messages[language].aboutTitle, /KaraokeLink/, language + '.aboutTitle names the app');
    if (language !== 'en') assert.notEqual(messages[language].aboutTitle, messages.en.aboutTitle, language + '.aboutTitle is translated');
    for (const key of ['support', 'supportHint']) assert.ok(typeof messages[language][key] === 'string' && messages[language][key].trim(), language + '.' + key);
    assert.doesNotMatch(messages[language].supportHint, /ko-?fi/i, language + '.supportHint does not name Ko-fi');
  }
});


test('the About sheet links to the support page in a new tab without referrer or opener', () => {
  const sheet = read('../src/components/InfoSheets.tsx');
  assert.match(sheet, /const SUPPORT = 'https:\/\/github\.com\/saycodedevelop\/FREEMIC\/blob\/main\/docs\/SUPPORT\.md';/);
  assert.match(sheet, /<a id="about-support" href=\{SUPPORT\} target="_blank" rel="noopener noreferrer"/);
  assert.match(sheet, /\{t\('developer'\)\}[\s\S]*id="about-support"/, 'support link sits under the developer credit');
});
