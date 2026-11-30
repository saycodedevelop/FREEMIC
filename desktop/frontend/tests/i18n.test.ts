import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { errorKeys, languages, messages, resolveLanguage, translate, translateError, type MessageKey } from '@/i18n';

const placeholders = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? sources(full) : /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}
const src = path.resolve(__dirname, '../src');

describe('i18n', () => {
  test('all five locales have every key, non-empty, with the same placeholders', () => {
    const english = messages.en;
    expect(Object.keys(messages).sort()).toEqual([...languages].sort());
    for (const language of languages) {
      const values = messages[language];
      expect(Object.keys(values).sort(), language).toEqual(Object.keys(english).sort());
      for (const [key, value] of Object.entries(values)) {
        expect(value.trim(), `${language}/${key}`).not.toBe('');
        expect(placeholders(value), `${language}/${key}`).toEqual(placeholders(english[key as MessageKey]));
      }
    }
  });

  test('every message key quoted in the dashboard source exists in every language', () => {
    const known = new Set(Object.keys(messages.en));
    const used = new Set<string>();
    for (const file of sources(src)) {
      if (file.endsWith('i18n.ts')) continue;
      const text = fs.readFileSync(file, 'utf8');
      for (const [, key] of text.matchAll(/\bt\('(\w+)'/g)) used.add(key);
      // Keys chosen by expressions, e.g. t(running ? 'statusLive' : 'statusOff').
      for (const [, key] of text.matchAll(/'([a-z]+[A-Z]\w*)'/g)) if (known.has(key)) used.add(key);
    }
    expect(used.size).toBeGreaterThan(60);
    for (const language of languages) for (const key of used) expect(messages[language], `${language}/${key}`).toHaveProperty(key);
    for (const key of Object.values(errorKeys)) expect(messages.en).toHaveProperty(key);
  });

  test('language resolution follows the system tag with an English fallback', () => {
    expect(resolveLanguage('system', 'vi-VN')).toBe('vi');
    expect(resolveLanguage('system', 'zh-TW')).toBe('zh-CN');
    expect(resolveLanguage('system', 'th-TH')).toBe('th');
    expect(resolveLanguage('system', 'fr-FR')).toBe('en');
    expect(resolveLanguage('id', 'th')).toBe('id');
  });

  test('roles and channel kinds use the docs/MIXER.md terminology', () => {
    const terms = {
      th: ['เครื่องหลัก', 'เครื่องส่งเสียง', 'ไมค์', 'เพลง/เครื่องดนตรี'],
      en: ['Main device', 'Sender', 'Microphone', 'Music & instruments'],
      'zh-CN': ['主设备', '发送设备', '麦克风', '音乐/乐器'],
      vi: ['Máy chính', 'Máy gửi âm thanh', 'Micrô', 'Nhạc/nhạc cụ'],
      id: ['Perangkat utama', 'Pengirim suara', 'Mikrofon', 'Musik/instrumen'],
    } as const;
    for (const language of languages) {
      const [main, sender, mic, music] = terms[language];
      const values = messages[language];
      expect(values.kindMic, language).toBe(mic);
      expect(values.kindMusic, language).toBe(music);
      expect(values.hostTitle.toLowerCase(), language).toContain(main.toLowerCase());
      expect(values.manualRoles.toLowerCase(), language).toContain(main.toLowerCase());
      expect(values.manualRoles.toLowerCase(), language).toContain(sender.toLowerCase());
      expect(values.manualStep3, language).toContain(music);
      expect(values.manualStep3, language).toMatch(/Android 10/);
      expect(values.aboutDeveloper, language).toContain('saycode development');
    }
  });

  test('manual, about and changelog strings keep their facts in every language', () => {
    for (const language of languages) {
      const values = messages[language];
      expect(values.manualStep5, language).toMatch(/40100/);
      expect(values.manualStep5, language).toMatch(/40103/);
      expect(values.manualStep6, language).toMatch(/8/);
      expect(values.manualStep6, language).toMatch(/200%/);
      expect(values.outputHint, language).toMatch(/Windows/);
      expect(values.webRelayOffline.trim()).not.toBe('');
      expect(values.manualStep4, language).not.toMatch(/iPhone.*(not supported|ไม่รองรับ)/);
      expect(translate(language, 'changelogLatest', { version: '9.9.9' })).toContain('v9.9.9');
      for (const removed of ['musicTitle', 'musicHint', 'musicUrl', 'openMusic', 'minimizeNow', 'webDevice', 'androidDevice']) expect(values, `${language}/${removed}`).not.toHaveProperty(removed);
    }
  });

  test('0.6 channel settings: error codes, manual steps and the channel-name limit in every language', () => {
    for (const language of languages) {
      const values = messages[language];
      expect(translateError(language, 'NOT_STEREO|'), language).toBe(values.errorNotStereo);
      expect(translateError(language, 'CHANNEL_EMPTY|'), language).toBe(values.errorChannelEmpty);
      expect(translateError(language, 'LATENCY_BUSY|'), language).toBe(values.errorLatencyBusy);
      // The manual names the controls exactly as the dialog labels them.
      for (const key of ['vocalRemoval', 'channelReset', 'forgetDevice'] as const) expect(values.manualStep8, `${language}/${key}`).toContain(values[key]);
      expect(values.manualStep9, language).toContain(values.latencyMeasure);
      expect(values.manualStep9, language).toMatch(/3/);
      expect(values.channelNameHelp, language).toMatch(/32/);
      expect(values.latencyMeasuring, language).toMatch(/3/);
      expect(values.rememberedHelp, language).toMatch(/64/);
      for (const key of ['latencyNotDetected', 'latencyChannelGone', 'latencyTimeout', 'latencyUnknown'] as const) expect(new Set(languages.map((l) => messages[l][key])).size, key).toBe(languages.length);
    }
  });

  test('backend error codes map to translated messages with their detail', () => {
    expect(translateError('en', 'LINK_FAILED|denied')).toBe(translate('en', 'errorLink', { detail: 'denied' }));
    expect(translateError('vi', 'OUTPUT_MISSING|USB')).toBe(translate('vi', 'errorOutputMissing', { detail: 'USB' }));
    expect(translateError('th', 'HOST_STOPPED|')).toBe(messages.th.errorHostStopped);
    expect(translateError('en', 'WEB_UNAVAILABLE|x')).toBe(messages.en.webUnavailable);
    expect(translateError('en', 'Slot must be between 1 and 8')).toBe('Operation failed: Slot must be between 1 and 8');
    expect(translateError('zh-CN', 'UNKNOWN|x')).toBe(translate('zh-CN', 'errorGeneric', { detail: 'x' }));
  });
});
