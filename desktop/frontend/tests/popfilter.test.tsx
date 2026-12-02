import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { App } from '@/App';
import { languages, messages, translateError } from '@/i18n';
import { channels } from '@/tauri';
import { installHost, namedPeers, type HostOptions } from './host';

// Clicks and polls are slow on a busy CI machine.
vi.setConfig({ testTimeout: 20000 });
const byId = (id: string) => document.getElementById(id) as HTMLElement;
const strip = (slot: number) => byId(`channel-${slot}`);

async function boot(language = 'en', options: HostOptions = {}) {
  localStorage.setItem('karaokelink.language', language);
  const user = userEvent.setup();
  const host = installHost({ peers: namedPeers(), ...options });
  render(<App />);
  await waitFor(() => expect(host.commands('host_status').length).toBeGreaterThan(0));
  await waitFor(() => expect(byId('host-switch')).not.toHaveAttribute('aria-busy'));
  return { host, user };
}

/** Opens a channel's settings; [tab]: Sound (default), Helpers or Device. */
async function openSettings(user: ReturnType<typeof userEvent.setup>, slot: number, tab?: 'helpers' | 'device') {
  await user.click(strip(slot).querySelector('[data-slot=channel-settings]') as HTMLElement);
  const dialog = await screen.findByRole('dialog');
  if (tab) await showTab(user, tab);
  return dialog;
}
async function showTab(user: ReturnType<typeof userEvent.setup>, tab: 'sound' | 'helpers' | 'device') {
  await user.click(byId(`channel-tab-${tab}`));
  await waitFor(() => expect(byId(`channel-tab-${tab}`)).toHaveAttribute('data-state', 'active'));
}
async function closeSettings(user: ReturnType<typeof userEvent.setup>) {
  await user.click(byId('channel-settings-close'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}

describe('pop & wind filter', () => {
  test('channels() reads it as on for microphones unless the PC says off, never for music', () => {
    const list = channels({
      running: true,
      peers: [
        { slot: 1, kind: 'mic', transport: 'android' },
        { slot: 2, kind: 'mic', transport: 'android', popFilter: false },
        { slot: 3, kind: 'mic', transport: 'browser', popFilter: true },
        { slot: 4, kind: 'music', transport: 'android', popFilter: true },
      ],
    });
    expect(list.map((channel) => channel.popFilter)).toEqual([true, false, true, false]);
  });

  test('every language has the switch, its hint, the remembered note and the NOT_MIC error', () => {
    for (const language of languages) {
      for (const key of ['popFilter', 'popFilterHelp', 'popFilterOff', 'errorNotMic', 'manualStep14'] as const) {
        expect(messages[language][key].trim(), `${language}/${key}`).not.toBe('');
      }
      expect(translateError(language, 'NOT_MIC|'), language).toBe(messages[language].errorNotMic);
    }
    expect(messages.th.popFilter).toBe('กันลม/เสียงป๊อป');
    expect(messages.en.popFilter).toBe('Pop & wind filter');
  });

  test('microphones (Android and web) get the switch, on by default; toggling sends set_channel_pop_filter', async () => {
    const { host, user } = await boot();
    await openSettings(user, 1, 'helpers');
    const toggle = byId('channel-pop-filter');
    expect(screen.getByText(messages.en.popFilter)).toBeInTheDocument();
    expect(byId('channel-pop-filter-help')).toHaveTextContent(messages.en.popFilterHelp);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(host.commands('set_channel_pop_filter')).toEqual([{ command: 'set_channel_pop_filter', args: { slot: 1, enabled: false } }]);
    expect(host.state.peers!.find((peer) => peer.slot === 1)!.popFilter).toBe(false);
    // Reset channel (Device tab) turns it back on.
    await showTab(user, 'device');
    await user.click(byId('channel-reset'));
    await showTab(user, 'helpers');
    await waitFor(() => expect(byId('channel-pop-filter')).toHaveAttribute('aria-checked', 'true'));
    await closeSettings(user);
    await openSettings(user, 4, 'helpers'); // web microphone
    expect(byId('channel-pop-filter')).toHaveAttribute('aria-checked', 'true');
  });

  test('music channels have no switch', async () => {
    const { user } = await boot();
    // Stereo music: Helpers holds vocal removal only.
    await openSettings(user, 2, 'helpers');
    expect(byId('channel-vocal-removal')).not.toBeNull();
    expect(byId('channel-pop-filter')).toBeNull();
    expect(screen.queryByText(messages.en.popFilter)).toBeNull();
    await closeSettings(user);
    // Mono music: Helpers holds "Lower under voices" only.
    await openSettings(user, 3, 'helpers');
    expect(byId('channel-duck')).not.toBeNull();
    expect(byId('channel-vocal-removal')).toBeNull();
    expect(byId('channel-pop-filter')).toBeNull();
  });

  test('a rejected change rolls back with the localized error', async () => {
    const { host, user } = await boot('th');
    await openSettings(user, 1, 'helpers');
    expect(screen.getByText('กันลม/เสียงป๊อป')).toBeInTheDocument();
    // The channel became music on the PC meanwhile: NOT_MIC.
    host.state.peers!.find((peer) => peer.slot === 1)!.kind = 'music';
    await user.click(byId('channel-pop-filter'));
    await waitFor(() => expect(byId('channel-settings-message')).toHaveAttribute('data-state', 'error'));
    expect(byId('channel-settings-message')).toHaveTextContent(messages.th.errorNotMic);
  });

  test('remembered devices mention the filter only when it is off', async () => {
    const { user } = await boot('en', {
      remembered: [
        { deviceId: 'a1b2c3d4e5f6', name: 'Galaxy A54', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false, popFilter: false },
        { deviceId: 'b2c3d4e5f6a1', name: 'Karaoke tablet', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false, popFilter: true },
        { deviceId: 'c3d4e5f6a1b2', name: 'Old file', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false },
      ],
    });
    await user.click(byId('settings-open'));
    await waitFor(() => expect(byId('remembered-open')).not.toBeNull());
    await user.click(byId('remembered-open'));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog.querySelectorAll('[data-device]')).toHaveLength(3));
    expect(dialog.querySelector('[data-device=a1b2c3d4e5f6]')).toHaveTextContent(`· ${messages.en.popFilterOff}`);
    expect(dialog.querySelector('[data-device=b2c3d4e5f6a1]')).not.toHaveTextContent(messages.en.popFilterOff);
    expect(dialog.querySelector('[data-device=c3d4e5f6a1b2]')).not.toHaveTextContent(messages.en.popFilterOff);
  });
});
