// Signal light (0.8.4): each channel's dropouts in the last 10 s as a green, yellow or red dot, with
// (0.8.5) the main cause, what to do and the counts of the last 10 s in its tooltip.
import { render, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { App } from '@/App';
import { languages, messages, translate } from '@/i18n';
import { channels } from '@/tauri';
import { installHost, namedPeers } from './host';

const byId = (id: string) => document.getElementById(id) as HTMLElement;
const light = (slot: number) => byId(`channel-${slot}`).querySelector('[data-slot=channel-signal]') as HTMLElement;
const stats = (dropouts: number, lost: number, recovered: number, late: number, paused: number) =>
  translate('en', 'signalStats', { dropouts, lost, recovered, late, paused });

describe('signal light', () => {
  test('every connected channel shows its signal; the tooltip says why and what to do', async () => {
    localStorage.setItem('karaokelink.language', 'en');
    const peers = namedPeers();
    peers[1].signal = 'fair';
    peers[1].signalCause = 'wifi-late';
    peers[1].link = { dropouts: 14, lost: 2, recovered: 2, late: 30, paused: 0, rssi: -61 };
    peers[2].signal = 'poor';
    peers[3].signal = 'poor';
    peers[3].signalCause = 'weak-wifi';
    peers[3].link = { dropouts: 80, rssi: -82 };
    installHost({ peers });
    render(<App />);
    await waitFor(() => expect(light(3)).toHaveAttribute('data-signal', 'poor'));
    expect(light(1)).toHaveAttribute('data-signal', 'good');
    expect(light(1)).toHaveAccessibleName(messages.en.signalGood);
    expect(light(1)).toHaveAttribute('title', `${messages.en.signalGood}\n${stats(0, 0, 0, 0, 0)}`);
    // Yellow: why (packets held up) and what to do, then the counts.
    const fair = `${messages.en.signalFair} ${messages.en.signalCauseWifiLate}`;
    expect(light(2)).toHaveAttribute('data-signal', 'fair');
    expect(light(2)).toHaveAccessibleName(fair);
    expect(light(2)).toHaveAttribute('title', `${fair}\n${stats(14, 2, 2, 30, 0)}`);
    // Red without a known cause: the general advice.
    expect(light(3)).toHaveAccessibleName(messages.en.signalPoor);
    expect(light(3).className).toContain('bg-danger');
    // Red with the phone's weak Wi-Fi, with its signal.
    expect(light(4)).toHaveAccessibleName(`${messages.en.signalPoorShort} ${translate('en', 'signalCauseWeakWifi', { rssi: -82 })}`);
    expect(light(4).getAttribute('aria-label')).toContain('-82 dBm');
    // Empty slots have no light.
    const empty = Array.from(document.querySelectorAll('[data-slot=channel][data-state=empty]'));
    expect(empty.length).toBeGreaterThan(0);
    for (const strip of empty) expect(strip.querySelector('[data-slot=channel-signal]')).toBeNull();
  });

  test('missing or unknown values read as good, no cause and zero counts', () => {
    const list = channels({ running: true, peers: [
      { slot: 1, kind: 'mic' },
      { slot: 2, kind: 'mic', signal: 'poor', signalCause: 'phone', link: { dropouts: 70, paused: 40, rssi: -127 } },
      { slot: 3, kind: 'mic', signal: 'great', signalCause: 'phone' },
      { slot: 4, kind: 'mic', signal: 'fair', signalCause: 'aliens', link: { dropouts: -3, lost: Number.NaN, rssi: -66.4 } },
    ] });
    expect(list.map((c) => c.signal)).toEqual(['good', 'poor', 'good', 'fair']);
    expect(list.map((c) => c.signalCause)).toEqual(['', 'phone', '', '']);
    expect(list[0].link).toEqual({ dropouts: 0, lost: 0, recovered: 0, late: 0, paused: 0, rssi: null });
    expect(list[1].link).toEqual({ dropouts: 70, lost: 0, recovered: 0, late: 0, paused: 40, rssi: null });
    expect(list[3].link).toEqual({ dropouts: 0, lost: 0, recovered: 0, late: 0, paused: 0, rssi: -66 });
  });

  test('every language has the signal strings', () => {
    const keys = ['signalGood', 'signalFair', 'signalPoor', 'signalPoorShort', 'signalCauseWifiLost', 'signalCauseWifiLate',
      'signalCausePhone', 'signalCauseWeakWifi', 'signalStats'] as const;
    for (const language of languages) for (const key of keys) expect(messages[language][key].trim(), `${language}/${key}`).not.toBe('');
    for (const language of languages) {
      expect(messages[language].signalCauseWeakWifi, language).toContain('{rssi}');
      for (const name of ['{dropouts}', '{lost}', '{recovered}', '{late}', '{paused}']) expect(messages[language].signalStats, `${language} ${name}`).toContain(name);
    }
  });
});
