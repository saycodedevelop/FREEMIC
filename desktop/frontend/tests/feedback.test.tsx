import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { App } from '@/App';
import { languages, messages, translateError } from '@/i18n';
import { autoLevel, channels } from '@/tauri';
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
const peer = (host: ReturnType<typeof installHost>, slot: number) => host.state.peers!.find((value) => value.slot === slot)!;

describe('feedback suppression and auto level', () => {
  test('channels() reads feedback on and auto level light for microphones by default, never for music', () => {
    const list = channels({
      running: true,
      peers: [
        { slot: 1, kind: 'mic', transport: 'android' },
        { slot: 2, kind: 'mic', transport: 'android', feedback: false, feedbackActive: 3, autoLevel: 'medium' },
        { slot: 3, kind: 'mic', transport: 'browser', feedback: true, feedbackActive: 99, autoLevel: 'loud' },
        { slot: 4, kind: 'music', transport: 'android', feedback: true, feedbackActive: 2, autoLevel: 'medium' },
        { slot: 5, kind: 'mic', transport: 'android', feedbackActive: Number.NaN, autoLevel: 'off' },
      ],
    });
    expect(list.map((channel) => channel.feedback)).toEqual([true, false, true, false, true]);
    // The notch count is clamped to 0..8; music always reports none.
    expect(list.map((channel) => channel.feedbackActive)).toEqual([0, 3, 8, 0, 0]);
    expect(list.map((channel) => channel.autoLevel)).toEqual(['light', 'medium', 'light', 'off', 'off']);
    expect([autoLevel(undefined), autoLevel('Medium'), autoLevel('medium'), autoLevel('off')]).toEqual(['light', 'light', 'medium', 'off']);
  });

  test('every language has the contract strings, the manual paragraphs and the summary format', () => {
    const keys = ['feedback', 'feedbackHelp', 'feedbackActive', 'autoLevel', 'autoLevelOff', 'autoLevelLight', 'autoLevelMedium', 'autoLevelHelp', 'settingCard', 'manualStep15', 'manualStep16'] as const;
    for (const language of languages) {
      for (const key of keys) expect(messages[language][key].trim(), `${language}/${key}`).not.toBe('');
      expect(messages[language].settingCard, language).toMatch(/\{name\}.*\{value\}/);
    }
    expect(messages.en.feedback).toBe('Feedback suppression');
    expect(messages.en.feedbackActive).toBe('Stopping feedback');
    expect(messages.th.feedback).toBe('กันเสียงหอน');
    expect(messages.th.feedbackActive).toBe('กำลังกันหอน');
    expect(messages.th.autoLevel).toBe('ปรับระดับเสียงอัตโนมัติ');
    expect([messages.de.autoLevelOff, messages.de.autoLevelLight, messages.de.autoLevelMedium]).toEqual(['Aus', 'Leicht', 'Mittel']);
    expect(messages.fr.feedbackHelp).toBe("Détecte le larsen d'un micro proche de l'enceinte et atténue seulement cette fréquence. Votre voix ne change pas.");
    expect(messages.hi.feedbackActive).toBe('फ़ीडबैक रोका जा रहा है');
  });

  test('microphones get the switch (on) and the segmented auto level (light); changes send the commands', async () => {
    const { host, user } = await boot();
    await openSettings(user, 1, 'helpers');
    const toggle = byId('channel-feedback');
    expect(screen.getByText(messages.en.feedback)).toBeInTheDocument();
    expect(byId('channel-feedback-help')).toHaveTextContent(messages.en.feedbackHelp);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    const group = byId('channel-autolevel');
    expect(group).toHaveAttribute('role', 'radiogroup');
    expect(within(group).getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['Off', 'Light', 'Medium']);
    expect(byId('channel-autolevel-light')).toHaveAttribute('aria-checked', 'true');
    expect(byId('channel-autolevel-help')).toHaveTextContent(messages.en.autoLevelHelp);

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(host.commands('set_channel_feedback')).toEqual([{ command: 'set_channel_feedback', args: { slot: 1, enabled: false } }]);
    expect(peer(host, 1).feedback).toBe(false);

    await user.click(byId('channel-autolevel-medium'));
    expect(byId('channel-autolevel-medium')).toHaveAttribute('aria-checked', 'true');
    expect(host.commands('set_channel_autolevel')).toEqual([{ command: 'set_channel_autolevel', args: { slot: 1, mode: 'medium' } }]);
    expect(peer(host, 1).autoLevel).toBe('medium');
    // Arrow keys move the choice like the buffer mode (and wrap around).
    byId('channel-autolevel-medium').focus();
    await user.keyboard('{ArrowRight}');
    expect(byId('channel-autolevel-off')).toHaveAttribute('aria-checked', 'true');
    expect(byId('channel-autolevel-off')).toHaveFocus();
    expect(host.commands('set_channel_autolevel').at(-1)!.args).toEqual({ slot: 1, mode: 'off' });
    // Choosing the current mode again sends nothing.
    await user.click(byId('channel-autolevel-off'));
    expect(host.commands('set_channel_autolevel')).toHaveLength(2);

    // Reset channel (Device tab): feedback suppression on, auto level light again.
    await showTab(user, 'device');
    await user.click(byId('channel-reset'));
    await showTab(user, 'helpers');
    await waitFor(() => expect(byId('channel-feedback')).toHaveAttribute('aria-checked', 'true'));
    await waitFor(() => expect(byId('channel-autolevel-light')).toHaveAttribute('aria-checked', 'true'));
    await closeSettings(user);
    await openSettings(user, 4, 'helpers'); // web microphone
    expect(byId('channel-feedback')).toHaveAttribute('aria-checked', 'true');
    expect(byId('channel-autolevel-light')).toHaveAttribute('aria-checked', 'true');
  });

  test('music channels have neither control', async () => {
    const { user } = await boot();
    for (const slot of [2, 3]) {
      await openSettings(user, slot);
      expect(byId('channel-feedback')).toBeNull();
      expect(byId('channel-autolevel')).toBeNull();
      expect(screen.queryByText(messages.en.feedback)).toBeNull();
      expect(screen.queryByText(messages.en.autoLevel)).toBeNull();
      await closeSettings(user);
    }
  });

  test('rejected changes roll back with the localized error', async () => {
    const { host, user } = await boot('th');
    await openSettings(user, 1, 'helpers');
    expect(screen.getByText(messages.th.feedback)).toBeInTheDocument();
    expect(screen.getByText(messages.th.autoLevel)).toBeInTheDocument();
    // The channel became music on the PC meanwhile: NOT_MIC.
    peer(host, 1).kind = 'music';
    await user.click(byId('channel-feedback'));
    await waitFor(() => expect(byId('channel-settings-message')).toHaveAttribute('data-state', 'error'));
    expect(byId('channel-settings-message')).toHaveTextContent(translateError('th', 'NOT_MIC|'));
    peer(host, 1).kind = 'mic';
    await waitFor(() => expect(byId('channel-feedback')).toHaveAttribute('aria-checked', 'true'));
    peer(host, 1).kind = 'music';
    await user.click(byId('channel-autolevel-medium'));
    await waitFor(() => expect(host.commands('set_channel_autolevel')).toHaveLength(1));
    peer(host, 1).kind = 'mic';
    await waitFor(() => expect(byId('channel-autolevel-light')).toHaveAttribute('aria-checked', 'true'));
    expect(peer(host, 1).autoLevel ?? 'light').toBe('light');
  });

  test('"Stopping feedback" shows on the card and in the settings while notches are in use', async () => {
    const peers = namedPeers();
    peers[0].feedbackActive = 2;
    const { host, user } = await boot('en', { peers });
    await waitFor(() => expect(strip(1).querySelector('[data-slot=channel-feedback]')).not.toBeNull());
    const badge = strip(1).querySelector('[data-slot=channel-feedback]') as HTMLElement;
    expect(badge).toHaveAttribute('title', messages.en.feedbackActive);
    expect(badge).toHaveTextContent(messages.en.feedbackActive);
    expect(strip(1)).toHaveAttribute('data-feedback', 'true');
    // Only that card; the web mic without notches and music cards show nothing.
    for (const slot of [2, 3, 4]) expect(strip(slot).querySelector('[data-slot=channel-feedback]'), `channel ${slot}`).toBeNull();
    await openSettings(user, 1);
    // The Helpers tab is marked from the other tabs too.
    expect(byId('channel-tab-helpers').querySelector('[data-slot=channel-tab-howl]')).not.toBeNull();
    expect(byId('channel-tab-sound').querySelector('[data-slot=channel-tab-howl]')).toBeNull();
    await showTab(user, 'helpers');
    expect(byId('channel-feedback-status')).toHaveTextContent(messages.en.feedbackActive);
    // Switched off here: the status goes away at once.
    await user.click(byId('channel-feedback'));
    await waitFor(() => expect(byId('channel-feedback-status')).toBeNull());
    expect(strip(1).querySelector('[data-slot=channel-feedback]')).toBeNull();
    await user.click(byId('channel-feedback'));
    // The notches released on the PC: the badge disappears with the next status.
    peer(host, 1).feedbackActive = 3;
    await waitFor(() => expect(byId('channel-feedback-status')).not.toBeNull());
    peer(host, 1).feedbackActive = 0;
    await waitFor(() => expect(strip(1).querySelector('[data-slot=channel-feedback]')).toBeNull());
    expect(byId('channel-feedback-status')).toBeNull();
  });

  test('no badge on a music channel (even if the PC reported notches) or on a muted microphone', async () => {
    const peers = namedPeers();
    peers[1].feedbackActive = 4;
    peers[1].feedback = true;
    peers[3].feedbackActive = 1;
    peers[3].muted = true;
    peers[0].feedbackActive = 1;
    await boot('en', { peers });
    await waitFor(() => expect(strip(1).querySelector('[data-slot=channel-feedback]')).not.toBeNull());
    expect(strip(2).querySelector('[data-slot=channel-feedback]')).toBeNull();
    // Muted: nothing of the channel reaches the speaker, so its releasing notches are not shown.
    expect(strip(4).querySelector('[data-slot=channel-feedback]')).toBeNull();
    expect(strip(4)).not.toHaveAttribute('data-feedback');
  });

  test('remembered devices mention them only when they differ from the defaults', async () => {
    const { user } = await boot('en', {
      remembered: [
        { deviceId: 'a1b2c3d4e5f6', name: 'Galaxy A54', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false, feedback: false, autoLevel: 'medium' },
        { deviceId: 'b2c3d4e5f6a1', name: 'Karaoke tablet', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false, feedback: true, autoLevel: 'light' },
        { deviceId: 'c3d4e5f6a1b2', name: 'Old file', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false },
        { deviceId: 'd4e5f6a1b2c3', name: 'Quiet room', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false, autoLevel: 'off' },
      ],
    });
    await user.click(byId('settings-open'));
    await waitFor(() => expect(byId('remembered-open')).not.toBeNull());
    await user.click(byId('remembered-open'));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog.querySelectorAll('[data-device]')).toHaveLength(4));
    const row = (id: string) => dialog.querySelector(`[data-device=${id}]`) as HTMLElement;
    expect(row('a1b2c3d4e5f6')).toHaveTextContent('· Feedback suppression: Off · Auto level: Medium');
    for (const id of ['b2c3d4e5f6a1', 'c3d4e5f6a1b2']) {
      expect(row(id)).not.toHaveTextContent(messages.en.feedback);
      expect(row(id)).not.toHaveTextContent(messages.en.autoLevel);
    }
    expect(row('d4e5f6a1b2c3')).toHaveTextContent('Auto level: Off');
    expect(row('d4e5f6a1b2c3')).not.toHaveTextContent(messages.en.feedback);
  });
});
