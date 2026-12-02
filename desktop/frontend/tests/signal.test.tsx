// Signal light (0.8.4): each channel's dropouts in the last 10 s as a green, yellow or red dot,
// with what to do about a poor signal in its tooltip.
import { render, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { App } from '@/App';
import { languages, messages } from '@/i18n';
import { channels } from '@/tauri';
import { installHost, namedPeers } from './host';

const byId = (id: string) => document.getElementById(id) as HTMLElement;
const light = (slot: number) => byId(`channel-${slot}`).querySelector('[data-slot=channel-signal]') as HTMLElement;

describe('signal light', () => {
  test('every connected channel shows its signal; a poor one says what to do', async () => {
    localStorage.setItem('karaokelink.language', 'en');
    const peers = namedPeers();
    peers[1].signal = 'fair';
    peers[2].signal = 'poor';
    installHost({ peers });
    render(<App />);
    await waitFor(() => expect(light(3)).toHaveAttribute('data-signal', 'poor'));
    expect(light(1)).toHaveAttribute('data-signal', 'good');
    expect(light(1)).toHaveAccessibleName(messages.en.signalGood);
    expect(light(2)).toHaveAttribute('data-signal', 'fair');
    expect(light(2)).toHaveAttribute('title', messages.en.signalFair);
    expect(light(3)).toHaveAccessibleName(messages.en.signalPoor);
    expect(light(3).className).toContain('bg-danger');
    // Empty slots have no light.
    const empty = Array.from(document.querySelectorAll('[data-slot=channel][data-state=empty]'));
    expect(empty.length).toBeGreaterThan(0);
    for (const strip of empty) expect(strip.querySelector('[data-slot=channel-signal]')).toBeNull();
  });

  test('a missing or unknown value reads as good', () => {
    const list = channels({ running: true, peers: [{ slot: 1, kind: 'mic' }, { slot: 2, kind: 'mic', signal: 'poor' }, { slot: 3, kind: 'mic', signal: 'great' }] });
    expect(list.map((c) => c.signal)).toEqual(['good', 'poor', 'good']);
  });

  test('every language has the signal strings', () => {
    for (const language of languages) for (const key of ['signalGood', 'signalFair', 'signalPoor'] as const)
      expect(messages[language][key].trim(), `${language}/${key}`).not.toBe('');
  });
});
