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
const LANGUAGES = ['th', 'en', 'zh-CN', 'vi', 'id', 'ru', 'ja', 'ko', 'es', 'pt-BR', 'fr', 'de', 'hi'];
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
  for (const language of ['ru', 'ja', 'ko', 'es', 'pt-BR', 'fr', 'de', 'hi']) assert.deepEqual(localize(latest, language), localize(latest, 'en'), language);
  assert.equal(localize(latest, 'th')[0].items.length, 2);
  assert.deepEqual(localize(older, 'en'), older.sections);
});

test('parses the repository CHANGELOG with every web language for the latest release', () => {
  const releases = parse(read('../../CHANGELOG.md'));
  assert.ok(releases.length > 1);
  assert.equal(releases[0].unreleased, true);
  for (const language of LANGUAGES) {
    const [part] = localize(releases[0], language);
    assert.equal(part.language, CHANGELOG_LANGUAGES.includes(language) ? language : 'en', language);
    assert.ok(part.items.length > 0);
    assert.ok(part.items.every(item => !/\]\(|`/.test(item)), language);
  }
  assert.deepEqual(parse(''), []);
  assert.deepEqual(parse('not a changelog'), []);
});

test('every message key exists and is non-empty in all 13 languages', () => {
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
