import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Direction } from 'radix-ui';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App } from '@/App';
import { formatTimes } from '@/changelog';
import { Segmented } from '@/components/ChannelSettings';
import { intlLocale, languageDirection, languages, messages, translate, type MessageKey } from '@/i18n';
import { installHost, namedPeers } from './host';

// Arabic (0.9) is right to left: the document, the Radix parts (sliders, tabs, menus) and the
// keyboard arrows mirror; numbers with their units stay left to right and use Western digits.
const byId = (id: string) => document.getElementById(id) as HTMLElement;
const strip = (slot: number) => byId(`channel-${slot}`);
const [LRI, RLI, FSI, PDI] = [0x2066, 0x2067, 0x2068, 0x2069].map((code) => String.fromCodePoint(code));
const ISOLATES = new RegExp(`[${LRI}-${PDI}]`, 'g');
const ISOLATE = new RegExp(`[${LRI}-${PDI}]`);
const plain = (text: string) => text.replace(ISOLATES, '');
/** True when position `index` of `text` is inside a bidi isolate (LRI/RLI/FSI … PDI). */
function isolated(text: string, index: number) {
  let depth = 0;
  for (const char of text.slice(0, index)) {
    if (char === LRI || char === RLI || char === FSI) depth++;
    else if (char === PDI) depth = Math.max(0, depth - 1);
  }
  return depth > 0;
}
const placeholders = (value: string) => [...new Set([...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))];

afterEach(() => {
  document.documentElement.removeAttribute('dir');
  document.documentElement.lang = 'en';
});

async function boot(language: string) {
  localStorage.setItem('karaokelink.language', language);
  const user = userEvent.setup();
  const host = installHost({ peers: namedPeers() });
  render(<App />);
  await waitFor(() => expect(host.commands('host_status').length).toBeGreaterThan(0));
  await waitFor(() => expect(byId('host-switch')).not.toHaveAttribute('aria-busy'));
  await waitFor(() => expect(strip(1)).toHaveAttribute('data-state', 'connected'));
  return { host, user };
}

describe('direction and digits', () => {
  test('Arabic is the only right-to-left language', () => {
    for (const language of languages) expect(languageDirection(language), language).toBe(language === 'ar' ? 'rtl' : 'ltr');
    expect(languageDirection('ar-EG')).toBe('rtl');
    expect(languageDirection('system')).toBe('ltr');
  });

  test('Intl formats use Western digits in every language, Arabic included', () => {
    expect(intlLocale('ar')).toBe('ar-u-nu-latn');
    for (const language of languages) {
      if (language !== 'ar') expect(intlLocale(language), language).toBe(language);
      const locale = intlLocale(language);
      const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(1234.5);
      const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(2026, 11, 3, 21, 5, 7));
      const seconds = new Intl.NumberFormat(locale, { style: 'unit', unit: 'second', unitDisplay: 'narrow' }).format(23);
      for (const text of [number, time, seconds, formatTimes(['2026-12-02T02:02:20+07:00'], language, 'Asia/Bangkok')]) {
        expect(text, `${language}: ${text}`).not.toMatch(/(?![0-9])\p{Nd}/u);
      }
      expect(seconds, language).toMatch(/23/);
    }
  });
});

describe('values inside Arabic messages', () => {
  test('left-to-right languages get plain values, no bidi controls', () => {
    for (const language of languages.filter((value) => value !== 'ar')) {
      for (const [key, template] of Object.entries(messages[language])) {
        const params = Object.fromEntries(placeholders(template).map((name, index) => [name, `V${index}`]));
        const result = translate(language, key as MessageKey, params);
        expect(result, `${language}/${key}`).toBe(template.replace(/\{(\w+)\}/g, (_, name: string) => params[name]));
        expect(ISOLATE.test(result), `${language}/${key}`).toBe(false);
      }
    }
  });

  test('every value in an Arabic message is isolated, once, and the text is otherwise unchanged', () => {
    for (const [key, template] of Object.entries(messages.ar)) {
      const names = placeholders(template);
      if (!names.length) continue;
      const params = Object.fromEntries(names.map((name, index) => [name, `VALUE${index}X`]));
      const result = translate('ar', key as MessageKey, params);
      expect(plain(result), `ar/${key}`).toBe(plain(template).replace(/\{(\w+)\}/g, (_, name: string) => params[name]));
      for (const value of Object.values(params)) {
        const index = result.indexOf(value);
        expect(index, `ar/${key}/${value}`).toBeGreaterThanOrEqual(0);
        expect(isolated(result, index), `ar/${key}: ${value} isolated`).toBe(true);
        // Not wrapped twice where the translation already isolates the value with its unit.
        expect(result.slice(Math.max(0, index - 3), index), `ar/${key}: ${value} wrapped once`).not.toMatch(new RegExp(`[${LRI}${FSI}]{2}`));
      }
    }
  });

  test('numbers keep their sign, "v", ≈ and Latin unit in one left-to-right run', () => {
    const run = (text: string, value: string) => {
      const index = text.indexOf(value);
      expect(index, `${value} in ${JSON.stringify(text)}`).toBeGreaterThanOrEqual(0);
      expect(isolated(text, index), `${value} isolated`).toBe(true);
      // The run starts right after its own isolate initiator.
      expect([LRI, FSI], `${value} starts the isolate`).toContain(text[index - 1]);
    };
    run(translate('ar', 'micBuffer', { ms: 15 }), '≈15 ms');
    run(translate('ar', 'latencyCard', { ms: 84 }), '≈84 ms');
    run(translate('ar', 'rememberedSummary', { gain: 150, bass: '−3', treble: '+6', reverb: 60 }), '−3 dB');
    run(translate('ar', 'rememberedSummary', { gain: 150, bass: '−3', treble: '+6', reverb: 60 }), '150%');
    run(translate('ar', 'signalCauseWeakWifi', { rssi: -75 }), '-75 dBm');
    run(translate('ar', 'changelogLatest', { version: '0.9.0' }), 'v0.9.0');
    run(translate('ar', 'updateDownloading', { percent: 37 }), '37%');
    run(translate('ar', 'keyCard', { value: '−2' }), '−2');
    run(translate('ar', 'channel', { number: 3 }), '3');
    run(translate('ar', 'hotspotAddress', { address: '192.168.137.1' }), '192.168.137.1');
    // A Latin device name inside Arabic text keeps its own direction (first strong isolate).
    expect(translate('ar', 'disconnectDone', { name: 'Speakers (Realtek(R) Audio)' })).toContain(`${FSI}Speakers (Realtek(R) Audio)${PDI}`);
  });
});

describe('the dashboard right to left', () => {
  test('html dir is rtl in Arabic and ltr in every other language', async () => {
    await boot('ar');
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    for (const language of languages.filter((value) => value !== 'ar')) {
      fireEvent.change(byId('language'), { target: { value: language } });
      await waitFor(() => expect(document.documentElement.lang).toBe(language));
      expect(document.documentElement.dir, language).toBe('ltr');
    }
    fireEvent.change(byId('language'), { target: { value: 'ar' } });
    await waitFor(() => expect(document.documentElement.dir).toBe('rtl'));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(messages.ar.headline);
  });

  test('sliders run from the right: the range starts at the right edge and ← turns the volume up', async () => {
    const { host } = await boot('ar');
    const master = byId('master-gain');
    const root = master.closest('[data-slot=slider]') as HTMLElement;
    expect(root).toHaveAttribute('dir', 'rtl');
    const range = root.querySelector('[data-slot=slider-range]') as HTMLElement;
    expect(range.style.right).toBe('0%');
    expect(range.style.left).not.toBe('0%');
    fireEvent.keyDown(master, { key: 'ArrowLeft' });
    await waitFor(() => expect(host.commands('set_gain')).toEqual([{ command: 'set_gain', args: { gain: 1.01 } }]));
    fireEvent.keyDown(master, { key: 'ArrowRight' });
    await waitFor(() => expect(host.commands('set_gain').at(-1)!.args).toEqual({ gain: 1 }));
    // Channel sliders too.
    for (const slider of document.querySelectorAll('[data-slot=channel-gain]')) expect(slider).toHaveAttribute('dir', 'rtl');
  });

  test('channel settings tabs, the Disconnect menu and the channel context menu are right to left', async () => {
    const { user } = await boot('ar');
    fireEvent.contextMenu(strip(1), { clientX: 400, clientY: 40 });
    const menu = await screen.findByRole('menu');
    expect(menu).toHaveAttribute('dir', 'rtl');
    // Opens on the reading side of the pointer: to its left.
    expect(menu).toHaveAttribute('data-side', 'left');
    fireEvent.keyDown(menu, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await user.click(strip(1).querySelector('[data-slot=channel-settings]') as HTMLElement);
    const dialog = await screen.findByRole('dialog');
    expect(dialog.querySelector('[data-slot=channel-settings-tabs]')).toHaveAttribute('dir', 'rtl');
    await user.click(byId('channel-tab-device'));
    await waitFor(() => expect(byId('channel-tab-device')).toHaveAttribute('data-state', 'active'));
    await user.click(within(dialog).getByRole('button', { name: messages.ar.disconnect }));
    expect(await screen.findByRole('menu')).toHaveAttribute('dir', 'rtl');
  });

  test('segmented choices: ← is next and → is back right to left, the other way round left to right', () => {
    for (const dir of ['ltr', 'rtl'] as const) {
      const onChoose = vi.fn();
      const { unmount } = render(
        <Direction.Provider dir={dir}>
          <Segmented id="mode" labelledBy="mode-label" describedBy="mode-help" options={['auto', 'low', 'stable'] as const} value="low" label={(option) => option} onChoose={onChoose} />
        </Direction.Provider>,
      );
      fireEvent.keyDown(byId('mode-low'), { key: 'ArrowLeft' });
      fireEvent.keyDown(byId('mode-low'), { key: 'ArrowRight' });
      fireEvent.keyDown(byId('mode-low'), { key: 'ArrowDown' });
      expect(onChoose.mock.calls.map(([option]) => option), dir).toEqual(dir === 'rtl' ? ['stable', 'auto', 'stable'] : ['auto', 'stable', 'stable']);
      unmount();
    }
  });
});
