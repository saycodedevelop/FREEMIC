// Audio transport (0.8.3): Auto / Lowest latency / Save Wi-Fi and music quality in Desktop
// settings, remembered and sent at startup; channels that arrive as Opus are marked.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { App } from '@/App';
import { languages, messages } from '@/i18n';
import { channels, musicQuality, transportMode } from '@/tauri';
import { installHost, namedPeers, type HostOptions } from './host';

const byId = (id: string) => document.getElementById(id) as HTMLElement;
const strip = (slot: number) => byId(`channel-${slot}`);

async function boot(saved: Record<string, string> = {}, options: HostOptions = {}) {
  localStorage.setItem('karaokelink.language', 'en');
  for (const [key, value] of Object.entries(saved)) localStorage.setItem(key, value);
  const user = userEvent.setup();
  const host = installHost(options);
  render(<App />);
  await waitFor(() => expect(byId('host-switch')).not.toHaveAttribute('aria-busy'));
  return { host, user };
}

describe('audio transport', () => {
  test('Auto and Standard by default, sent at startup; a choice is applied and remembered', async () => {
    const { host, user } = await boot();
    await waitFor(() => expect(host.commands('set_transport')).toEqual([{ command: 'set_transport', args: { mode: 'auto', quality: 'standard' } }]));
    await user.click(byId('settings-open'));
    const dialog = await screen.findByRole('dialog', { name: messages.en.settingsTitle });
    const group = within(dialog).getByRole('radiogroup', { name: messages.en.transportTitle });
    expect(within(group).getAllByRole('radio').map((radio) => radio.textContent)).toEqual([messages.en.transportAuto, messages.en.transportLow, messages.en.transportSave]);
    expect(byId('transport-auto')).toHaveAttribute('aria-checked', 'true');
    expect(byId('transport-help')).toHaveTextContent(messages.en.transportAutoHelp);
    await user.click(byId('transport-save'));
    expect(byId('transport-help')).toHaveTextContent(messages.en.transportSaveHelp);
    expect(host.commands('set_transport').at(-1)!.args).toEqual({ mode: 'save', quality: 'standard' });
    await user.click(byId('quality-high'));
    expect(host.commands('set_transport').at(-1)!.args).toEqual({ mode: 'save', quality: 'high' });
    expect(localStorage.getItem('karaokelink.transport')).toBe('save');
    expect(localStorage.getItem('karaokelink.musicQuality')).toBe('high');
  });

  test('a remembered choice is sent at startup; damaged values read as the defaults', async () => {
    const { host } = await boot({ 'karaokelink.transport': 'low', 'karaokelink.musicQuality': 'high' });
    await waitFor(() => expect(host.commands('set_transport').at(0)!.args).toEqual({ mode: 'low', quality: 'high' }));
    expect([transportMode('turbo'), transportMode(undefined), transportMode('save')]).toEqual(['auto', 'auto', 'save']);
    expect([musicQuality('ultra'), musicQuality('high')]).toEqual(['standard', 'high']);
  });

  test('channels that arrive as Opus are marked', async () => {
    const peers = namedPeers();
    peers[0].codec = 'opus';
    peers[1].codec = 'pcm';
    await boot({}, { peers });
    await waitFor(() => expect(strip(1).querySelector('[data-slot=channel-opus]')).toHaveTextContent(messages.en.codecOpus));
    expect(strip(1).querySelector('[data-slot=channel-opus]')).toHaveAttribute('title', messages.en.codecOpusTitle);
    expect(strip(2).querySelector('[data-slot=channel-opus]')).toBeNull();
    expect(channels({ running: true, peers: [{ slot: 1, kind: 'mic', codec: 'opus' }, { slot: 2, kind: 'mic' }] }).map((c) => c.opus)).toEqual([true, false]);
  });

  test('Android channels whose audio arrives unencrypted are marked (0.9.1)', async () => {
    const peers = namedPeers();
    peers[0].codec = 'pcm'; peers[0].encrypted = false; // an older app
    peers[1].codec = 'opus'; peers[1].encrypted = true; // 0.9.1: encrypted
    peers[2].encrypted = false; // no audio yet: nothing to say
    peers[3].codec = 'pcm'; // web microphone: WebRTC is always encrypted
    await boot({}, { peers });
    await waitFor(() => expect(strip(1).querySelector('[data-slot=channel-plain]')).toHaveTextContent(messages.en.notEncrypted));
    expect(strip(1).querySelector('[data-slot=channel-plain]')).toHaveAttribute('title', `${messages.en.notEncrypted}\n${messages.en.notEncryptedHelp}`);
    for (const slot of [2, 3, 4]) expect(strip(slot).querySelector('[data-slot=channel-plain]')).toBeNull();
    expect(channels({ running: true, peers: [
      { slot: 1, kind: 'mic', codec: 'pcm' }, { slot: 2, kind: 'mic', codec: 'pcm', encrypted: true },
      { slot: 3, kind: 'mic', transport: 'browser', codec: 'pcm' }, { slot: 4, kind: 'mic', codec: '' },
    ] }).map((c) => c.plainAudio)).toEqual([true, false, false, false]);
  });

  test('every language has the transport strings', () => {
    const keys = ['transportTitle', 'transportAuto', 'transportLow', 'transportSave', 'transportAutoHelp', 'transportLowHelp', 'transportSaveHelp',
      'qualityTitle', 'qualityStandard', 'qualityHigh', 'qualityHelp', 'codecOpus', 'codecOpusTitle', 'notEncrypted', 'notEncryptedHelp'] as const;
    for (const language of languages) for (const key of keys) expect(messages[language][key].trim(), `${language}/${key}`).not.toBe('');
  });
});
