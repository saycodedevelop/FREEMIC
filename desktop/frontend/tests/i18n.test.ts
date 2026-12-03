import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { errorKeys, languageChoices, languageNames, languages, messages, resolveLanguage, translate, translateError, type MessageKey } from '@/i18n';

const placeholders = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? sources(full) : /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}
const src = path.resolve(__dirname, '../src');

describe('i18n', () => {
  test('all fourteen locales have every key, non-empty, with the same placeholders', () => {
    const english = messages.en;
    expect(languages).toHaveLength(14);
    // Picker order: System, English, Thai, then the other twelve (Arabic, 0.9, last).
    expect(languageChoices).toEqual(['system', 'en', 'th', 'zh-CN', 'vi', 'id', 'ru', 'ja', 'ko', 'es', 'pt-BR', 'fr', 'de', 'hi', 'ar']);
    expect(Object.keys(messages).sort()).toEqual([...languages].sort());
    for (const language of languages) expect(languageNames[language].trim(), language).not.toBe('');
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
    expect(resolveLanguage('system', 'fr-FR')).toBe('fr');
    expect(resolveLanguage('system', 'fr-CA')).toBe('fr');
    expect(resolveLanguage('system', 'pt-PT')).toBe('pt-BR');
    expect(resolveLanguage('system', 'pt-BR')).toBe('pt-BR');
    expect(resolveLanguage('system', 'pt')).toBe('pt-BR');
    expect(resolveLanguage('system', 'es-419')).toBe('es');
    expect(resolveLanguage('system', 'de-AT')).toBe('de');
    expect(resolveLanguage('system', 'ru-RU')).toBe('ru');
    expect(resolveLanguage('system', 'ja-JP')).toBe('ja');
    expect(resolveLanguage('system', 'ko-KR')).toBe('ko');
    expect(resolveLanguage('system', 'hi-IN')).toBe('hi');
    expect(resolveLanguage('system', 'ar-SA')).toBe('ar');
    expect(resolveLanguage('system', 'ar')).toBe('ar');
    expect(resolveLanguage('system', 'it-IT')).toBe('en');
    expect(resolveLanguage('pt-BR', 'th')).toBe('pt-BR');
    expect(resolveLanguage('id', 'th')).toBe('id');
  });

  test('roles and channel kinds use the docs/MIXER.md terminology', () => {
    const terms = {
      th: ['เครื่องหลัก', 'เครื่องส่งเสียง', 'ไมค์', 'เพลง/เครื่องดนตรี'],
      en: ['Main device', 'Sender', 'Microphone', 'Music & instruments'],
      'zh-CN': ['主设备', '发送设备', '麦克风', '音乐/乐器'],
      vi: ['Máy chính', 'Máy gửi âm thanh', 'Micrô', 'Nhạc/nhạc cụ'],
      id: ['Perangkat utama', 'Pengirim suara', 'Mikrofon', 'Musik/instrumen'],
      ru: ['Основное устройство', 'Передатчик', 'Микрофон', 'Музыка и инструменты'],
      ja: ['メインデバイス', '送信デバイス', 'マイク', '音楽・楽器'],
      ko: ['메인 기기', '송신 기기', '마이크', '음악·악기'],
      es: ['Dispositivo principal', 'Emisor', 'Micrófono', 'Música e instrumentos'],
      'pt-BR': ['Dispositivo principal', 'Transmissor', 'Microfone', 'Música e instrumentos'],
      fr: ['Appareil principal', 'Émetteur', 'Micro', 'Musique et instruments'],
      de: ['Hauptgerät', 'Sender', 'Mikrofon', 'Musik & Instrumente'],
      hi: ['मुख्य डिवाइस', 'भेजने वाला डिवाइस', 'माइक', 'संगीत और वाद्य'],
      ar: ['الجهاز الرئيسي', 'جهاز الإرسال', 'الميكروفون', 'الموسيقى والآلات'],
    } as const;
    for (const language of languages) {
      const [main, sender, mic, music] = terms[language];
      const values = messages[language];
      expect(values.kindMic, language).toBe(mic);
      expect(values.kindMusic, language).toBe(music);
      // The narrow mixer card may abbreviate it ("Музыка и инстр."), never rename it.
      expect(values.kindMusicCard === music || (values.kindMusicCard.endsWith('.') && music.startsWith(values.kindMusicCard.slice(0, -1))), language).toBe(true);
      expect(values.hostTitle.toLowerCase(), language).toContain(main.toLowerCase());
      expect(values.manualRoles.toLowerCase(), language).toContain(main.toLowerCase());
      expect(values.manualRoles.toLowerCase(), language).toContain(sender.toLowerCase());
      expect(values.manualStep3, language).toContain(music);
      expect(values.manualStep3, language).toMatch(/Android 10/);
      expect(values.aboutDeveloper, language).toContain('saycode development');
    }
  });

  test('new locales use the glossary shared with the Android app and the web microphone', () => {
    const glossary = {
      ru: ['Веб-микрофон', 'Канал', 'Убрать вокал', 'Измерить задержку', 'Низкие', 'Высокие', 'Реверберация', 'Режим низкой задержки'],
      ja: ['Webマイク', 'チャンネル', 'ボーカルを除去', '遅延を測定', '低音', '高音', 'リバーブ', '低遅延モード'],
      ko: ['웹 마이크', '채널', '보컬 제거', '지연 측정', '저음', '고음', '리버브', '저지연 모드'],
      es: ['Micrófono web', 'Canal', 'Quitar voz', 'Medir latencia', 'Graves', 'Agudos', 'Reverberación', 'Modo de baja latencia'],
      'pt-BR': ['Microfone web', 'Canal', 'Remover voz', 'Medir latência', 'Graves', 'Agudos', 'Reverb', 'Modo de baixa latência'],
      fr: ['Micro web', 'Canal', 'Supprimer la voix', 'Mesurer la latence', 'Graves', 'Aigus', 'Réverbération', 'Mode faible latence'],
      de: ['Web-Mikrofon', 'Kanal', 'Gesang entfernen', 'Latenz messen', 'Bass', 'Höhen', 'Hall', 'Niedrige Latenz'],
      hi: ['वेब माइक', 'चैनल', 'वोकल हटाएँ', 'लेटेंसी मापें', 'बेस', 'ट्रेबल', 'रिवर्ब', 'कम लेटेंसी मोड'],
      ar: ['ميكروفون الويب', 'القناة', 'إزالة الغناء', 'قياس التأخير', 'الجهير', 'الحادّ', 'الارتداد', 'وضع التأخير المنخفض'],
    } as const;
    for (const [language, [web, channel, vocals, latency, bass, treble, reverb, lowLatency]] of Object.entries(glossary)) {
      const values = messages[language as keyof typeof glossary];
      expect(values.linkWebMic, language).toBe(web);
      expect(values.channel, language).toContain(channel);
      expect(values.vocalRemoval, language).toBe(vocals);
      expect(values.latencyMeasure, language).toBe(latency);
      expect([values.channelBass, values.channelTreble, values.channelReverb], language).toEqual([bass, treble, reverb]);
      expect(values.lowLatency, language).toBe(lowLatency);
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
      expect(values.manualStep9, language).toMatch(/5/);
      expect(values.manualStep9, language).toMatch(/10/);
      expect(values.channelNameHelp, language).toMatch(/32/);
      expect(values.latencyMeasuring, language).not.toMatch(/3/);
      expect(values.latencyCountdown, language).toContain('{seconds}');
      expect(values.latencyConfidence, language).toContain('{percent}');
      expect(values.latencyHelp, language).toMatch(/5/);
      expect(values.rememberedHelp, language).toMatch(/64/);
      expect(values, language).not.toHaveProperty('latencyNotDetected');
      for (const key of ['latencyQuiet', 'latencyNoisy', 'latencySilent', 'latencyChannelGone', 'latencyTimeout', 'latencyUnknown', 'latencyPrepare', 'latencyKeepStill', 'latencyIncludes'] as const) expect(new Set(languages.map((l) => messages[l][key])).size, key).toBe(languages.length);
    }
  });

  test('0.7 key change and recording use the shared glossary, error codes and manual steps', () => {
    const glossary = {
      th: ['คีย์เพลง', 'อัดเสียง'], en: ['Key', 'Record'], 'zh-CN': ['音调', '录音'], vi: ['Tông', 'Ghi âm'], id: ['Kunci nada', 'Rekam'],
      ru: ['Тональность', 'Запись'], ja: ['キー', '録音'], ko: ['키', '녹음'], es: ['Tono', 'Grabar'], 'pt-BR': ['Tom', 'Gravar'],
      fr: ['Tonalité', 'Enregistrer'], de: ['Tonart', 'Aufnehmen'], hi: ['की (स्केल)', 'रिकॉर्ड करें'], ar: ['مفتاح الأغنية', 'تسجيل'],
    } as const;
    for (const language of languages) {
      const values = messages[language];
      const [key, record] = glossary[language];
      expect(values.channelKey, language).toBe(key);
      expect(values.recordStart, language).toBe(record);
      expect(values.keyHelp, language).toMatch(/6/);
      expect(translate(language, 'keyCard', { value: '+2' }), language).toContain('+2');
      expect(translate(language, 'recordSaved', { file: 'KaraokeLink-1.m4a' }), language).toContain('KaraokeLink-1.m4a');
      expect(translate(language, 'recordElapsed', { time: '01:23' }), language).toContain('01:23');
      expect(translateError(language, 'NOT_MUSIC|'), language).toBe(values.errorNotMusic);
      expect(translateError(language, 'DISK_FULL|'), language).toBe(values.errorDiskFull);
      expect(values.errorDiskFull, language).toMatch(/64/);
      expect(translateError(language, 'RECORDING_FAILED|MFStartup 0x80004005'), language).toContain('MFStartup 0x80004005');
      // The manual names the controls exactly as the dashboard labels them.
      expect(values.manualStep10, language).toContain(key);
      expect(values.manualStep10, language).toContain(values.keyReset);
      expect(values.manualStep10, language).toMatch(/6/);
      for (const name of ['recordStart', 'recordStop', 'recordOpenFolder'] as const) expect(values.manualStep11, `${language}/${name}`).toContain(values[name]);
      expect(values.manualStep11, language).toContain('Music\\KaraokeLink');
      expect(values.recordTitle, language).toContain('Music\\KaraokeLink');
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
