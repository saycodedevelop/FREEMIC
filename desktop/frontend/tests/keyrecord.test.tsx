import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { App } from '@/App';
import { formatKey } from '@/components/ChannelSettings';
import { bufferMode } from '@/tauri';
import { messages, translate } from '@/i18n';
import { channels, recording } from '@/tauri';
import { formatElapsed } from '@/useDashboard';
import { installHost, namedPeers, type HostOptions } from './host';

const POLL = 2000;
// Clicks and polls are slow on a busy CI machine.
vi.setConfig({ testTimeout: 20000 });
const byId = (id: string) => document.getElementById(id) as HTMLElement;
const strip = (slot: number) => byId(`channel-${slot}`);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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

describe('key change (0.7)', () => {
  test('channels() clamps the key to whole semitones and keeps it only for Android music channels', () => {
    const list = channels({
      running: true,
      peers: [
        { slot: 1, kind: 'music', transport: 'android', pitch: 9 },
        { slot: 2, kind: 'music', transport: 'android', pitch: -2.4 },
        { slot: 3, kind: 'music', pitch: Number.NaN },
        { slot: 4, kind: 'mic', transport: 'android', pitch: 3 },
        { slot: 5, kind: 'music', transport: 'browser', pitch: 2 },
        { slot: 6, kind: 'music', transport: 'android', pitch: '4' as unknown as number },
        { slot: 7, kind: 'music', transport: 'android', pitch: -6 },
      ],
    });
    expect(list.map((channel) => channel.pitch)).toEqual([6, -2, 0, 0, 0, 0, -6]);
    expect([formatKey(0), formatKey(2), formatKey(-3)]).toEqual(['0', '+2', '−3']);
  });

  test('the stepper sends one debounced command, shows the badge and goes back to the original key', async () => {
    const { host, user } = await boot();
    const dialog = await openSettings(user, 2);
    expect(within(dialog).getByText(messages.en.channelKey)).toBeInTheDocument();
    expect(within(dialog).getByText(messages.en.keyHelp)).toBeInTheDocument();
    expect(byId('channel-key-value')).toHaveTextContent('0');
    expect(byId('channel-key-reset')).toBeNull();
    expect(strip(2).querySelector('[data-slot=channel-key]')).toBeNull();
    const up = within(dialog).getByRole('button', { name: messages.en.keyUp });
    // Quick clicks within the debounce interval become one command.
    for (let i = 0; i < 3; i++) fireEvent.click(up);
    expect(byId('channel-key-value')).toHaveTextContent('+3');
    await waitFor(() => expect(host.commands('set_channel_pitch')).toHaveLength(1));
    await sleep(150);
    expect(host.commands('set_channel_pitch')).toEqual([{ command: 'set_channel_pitch', args: { slot: 2, semitones: 3 } }]);
    const badge = strip(2).querySelector('[data-slot=channel-key]') as HTMLElement;
    expect(badge).toHaveTextContent('♯+3');
    expect(badge).toHaveAttribute('title', 'Key +3');
    await user.click(byId('channel-key-reset'));
    await waitFor(() => expect(host.commands('set_channel_pitch')).toHaveLength(2));
    expect(host.commands('set_channel_pitch')[1].args).toEqual({ slot: 2, semitones: 0 });
    expect(byId('channel-key-value')).toHaveTextContent('0');
    expect(strip(2).querySelector('[data-slot=channel-key]')).toBeNull();
    expect(byId('channel-key-reset')).toBeNull();
  });

  test('the key is clamped to −6..+6 and the buttons stop at the ends', async () => {
    const { host, user } = await boot('th', { peers: namedPeers().map((peer) => (peer.slot === 3 ? { ...peer, pitch: -5 } : peer)) });
    const dialog = await openSettings(user, 3);
    expect(byId('channel-key-value')).toHaveTextContent('−5');
    expect(strip(3).querySelector('[data-slot=channel-key]')).toHaveTextContent('♭−5');
    expect(strip(3).querySelector('[data-slot=channel-key]')).toHaveAttribute('title', translate('th', 'keyCard', { value: '−5' }));
    const down = within(dialog).getByRole('button', { name: messages.th.keyDown });
    fireEvent.click(down);
    expect(byId('channel-key-value')).toHaveTextContent('−6');
    expect(down).toBeDisabled();
    await waitFor(() => expect(host.commands('set_channel_pitch')).toEqual([{ command: 'set_channel_pitch', args: { slot: 3, semitones: -6 } }]));
    const up = within(dialog).getByRole('button', { name: messages.th.keyUp });
    for (let i = 0; i < 14; i++) if (!up.hasAttribute('disabled')) fireEvent.click(up);
    expect(byId('channel-key-value')).toHaveTextContent('+6');
    expect(up).toBeDisabled();
    await waitFor(() => expect(host.commands('set_channel_pitch').at(-1)!.args).toEqual({ slot: 3, semitones: 6 }));
    expect(host.commands('set_channel_pitch').every((call) => Math.abs(call.args!.semitones as number) <= 6)).toBe(true);
  });

  test('NOT_MUSIC rolls the key back and shows a translated message', async () => {
    const { host, user } = await boot('de');
    await openSettings(user, 2);
    host.control.rejectPitch = 'NOT_MUSIC|';
    fireEvent.click(byId('channel-key-up'));
    expect(byId('channel-key-value')).toHaveTextContent('+1');
    await waitFor(() => expect(byId('channel-settings-message')).toHaveTextContent(messages.de.errorNotMusic));
    expect(byId('channel-settings-message')).toHaveAttribute('data-state', 'error');
    expect(byId('channel-key-value')).toHaveTextContent('0');
    expect(strip(2).querySelector('[data-slot=channel-key]')).toBeNull();
  });

  test('microphones and browser channels have no key control', async () => {
    const peers = [...namedPeers(), { slot: 5, kind: 'music', transport: 'browser', address: '', level: 0.2, bufferMs: 40, gain: 1, muted: false, pitch: 3 }];
    const { user } = await boot('en', { peers });
    for (const slot of [1, 4, 5]) {
      await openSettings(user, slot);
      expect(byId('channel-key-up'), `slot ${slot}`).toBeNull();
      expect(screen.queryByText(messages.en.keyHelp)).toBeNull();
      expect(strip(slot).querySelector('[data-slot=channel-key]')).toBeNull();
      await user.click(byId('channel-settings-close'));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  });

  test('remembered devices show the key only when it is not 0', async () => {
    const { user } = await boot('en', {
      remembered: [
        { deviceId: 'b2c3d4e5f6a1', name: 'Karaoke tablet', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false, pitch: -3 },
        { deviceId: 'a1b2c3d4e5f6', name: 'Galaxy A54', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false, pitch: 0 },
        { deviceId: 'c3d4e5f6a1b2', name: 'Old file', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false },
      ],
    });
    await user.click(byId('settings-open'));
    await waitFor(() => expect(byId('remembered-open')).not.toBeNull());
    await user.click(byId('remembered-open'));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog.querySelectorAll('[data-device]')).toHaveLength(3));
    expect(dialog.querySelector('[data-device=b2c3d4e5f6a1]')).toHaveTextContent('· Key −3');
    expect(dialog.querySelector('[data-device=a1b2c3d4e5f6]')).not.toHaveTextContent('Key');
    expect(dialog.querySelector('[data-device=c3d4e5f6a1b2]')).not.toHaveTextContent('Key');
  });
});

describe('buffer mode', () => {
  test('channels() and bufferMode() read unknown or missing modes as auto', () => {
    const list = channels({
      running: true,
      peers: [
        { slot: 1, kind: 'mic', bufferMode: 'stable' },
        { slot: 2, kind: 'music', bufferMode: 'low' },
        { slot: 3, kind: 'music' },
        { slot: 4, kind: 'mic', bufferMode: 'turbo' },
      ],
    });
    expect(list.map((channel) => channel.bufferMode)).toEqual(['stable', 'low', 'auto', 'auto']);
    expect([bufferMode(undefined), bufferMode(2), bufferMode('auto')]).toEqual(['auto', 'auto', 'auto']);
  });

  test('the segmented control sends set_channel_buffer, shows the hint and the strip follows', async () => {
    const { host, user } = await boot('en');
    await openSettings(user, 1, 'device');
    const group = screen.getByRole('radiogroup', { name: messages.en.bufferTitle });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((radio) => radio.textContent)).toEqual([messages.en.bufferAuto, messages.en.bufferLow, messages.en.bufferStable]);
    expect(byId('channel-buffer-auto')).toHaveAttribute('aria-checked', 'true');
    expect(byId('channel-buffer-help')).toHaveTextContent(messages.en.bufferAutoHelp);
    await user.click(byId('channel-buffer-stable'));
    expect(byId('channel-buffer-stable')).toHaveAttribute('aria-checked', 'true');
    expect(byId('channel-buffer-help')).toHaveTextContent(messages.en.bufferStableHelp);
    expect(host.commands('set_channel_buffer')).toEqual([{ command: 'set_channel_buffer', args: { slot: 1, mode: 'stable' } }]);
    // The next poll shows the larger reserve on the strip, with the mode in its tooltip.
    await waitFor(() => expect(strip(1).querySelector('[data-slot=channel-buffer]')).toHaveTextContent('≈80 ms'), { timeout: POLL + 2000 });
    const badge = strip(1).querySelector('[data-slot=channel-buffer]') as HTMLElement;
    expect(badge).toHaveAttribute('data-mode', 'stable');
    expect(badge.title).toContain(translate('en', 'bufferCard', { mode: messages.en.bufferStable }));
    // Arrow keys move the choice; clicking the current one sends nothing.
    byId('channel-buffer-stable').focus();
    await user.keyboard('{ArrowLeft}');
    expect(host.commands('set_channel_buffer').at(-1)!.args).toEqual({ slot: 1, mode: 'low' });
    expect(document.activeElement).toBe(byId('channel-buffer-low'));
    expect(byId('channel-buffer-help')).toHaveTextContent(messages.en.bufferLowHelp);
    const sent = host.commands('set_channel_buffer').length;
    await user.click(byId('channel-buffer-low'));
    expect(host.commands('set_channel_buffer')).toHaveLength(sent);
    // Reset channel: back to auto.
    await user.click(byId('channel-reset'));
    await waitFor(() => expect(byId('channel-buffer-auto')).toHaveAttribute('aria-checked', 'true'));
  });

  test('a rejected mode rolls back with the error; music and browser channels have the control too', async () => {
    const { host, user } = await boot('th');
    await openSettings(user, 2, 'device');
    expect(byId('channel-buffer-auto')).toHaveTextContent('อัตโนมัติ');
    expect(byId('channel-buffer-low')).toHaveTextContent('หน่วงต่ำ');
    expect(byId('channel-buffer-stable')).toHaveTextContent('เสถียร');
    host.control.rejectBuffer = 'HOST_STOPPED|';
    await user.click(byId('channel-buffer-low'));
    await waitFor(() => expect(byId('channel-settings-message')).toHaveAttribute('data-state', 'error'));
    await waitFor(() => expect(byId('channel-buffer-auto')).toHaveAttribute('aria-checked', 'true'));
    await user.click(byId('channel-settings-close'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await openSettings(user, 4, 'device');
    expect(byId('channel-buffer')).not.toBeNull();
  });

  test('remembered devices mention only non-auto buffer modes, per kind', async () => {
    const { user } = await boot('en', {
      remembered: [
        { deviceId: 'b2c3d4e5f6a1', name: 'Karaoke tablet', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false, pitch: -3, bufferModeMusic: 'low' },
        { deviceId: 'a1b2c3d4e5f6', name: 'Galaxy A54', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false, bufferModeMic: 'auto', bufferModeMusic: 'turbo' },
        { deviceId: 'c3d4e5f6a1b2', name: 'Far phone', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: true, bufferModeMic: 'stable', bufferModeMusic: 'stable' },
      ],
    });
    await user.click(byId('settings-open'));
    await waitFor(() => expect(byId('remembered-open')).not.toBeNull());
    await user.click(byId('remembered-open'));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog.querySelectorAll('[data-device]')).toHaveLength(3));
    expect(dialog.querySelector('[data-device=b2c3d4e5f6a1]')).toHaveTextContent('· Key −3 · Buffer: Low latency (Music & instruments)');
    expect(dialog.querySelector('[data-device=a1b2c3d4e5f6]')).not.toHaveTextContent('Buffer');
    expect(dialog.querySelector('[data-device=c3d4e5f6a1b2]')).toHaveTextContent('· Buffer: Stable (Microphone) · Buffer: Stable (Music & instruments) · Vocal removal');
  });
});

describe('recording (0.7)', () => {
  test('elapsed time is mm:ss, h:mm:ss from one hour; malformed status reads as idle', () => {
    expect([0, 9, 83, 599, 3599, 3600, 3725, 36000].map(formatElapsed)).toEqual(['00:00', '00:09', '01:23', '09:59', '59:59', '1:00:00', '1:02:05', '10:00:00']);
    expect(recording({ running: true })).toEqual({ state: 'idle', file: '', seconds: 0, error: '' });
    expect(recording({ running: true, recording: { state: 'weird', file: 5 as unknown as string, seconds: -3, error: null } })).toMatchObject({ state: 'idle', file: '', seconds: 0 });
  });

  test('Record → elapsed time → Stop → Saved <file> → Open folder', async () => {
    const { host, user } = await boot();
    const record = byId('record');
    expect(record).toHaveTextContent(messages.en.recordStart);
    expect(record).toBeEnabled();
    expect(byId('recording-notice')).toBeNull();
    await user.click(record);
    expect(host.commands('start_recording')).toHaveLength(1);
    await waitFor(() => expect(byId('record-elapsed')).toHaveTextContent('00:00'));
    expect(byId('record')).toBeNull();
    expect(byId('record-stop')).toHaveTextContent(messages.en.recordStop);
    host.state.recording!.seconds = 83;
    await waitFor(() => expect(byId('record-elapsed')).toHaveTextContent('01:23'), { timeout: POLL });
    expect(byId('record-elapsed')).toHaveAttribute('aria-label', 'Recording 01:23');
    host.state.recording!.seconds = 3725;
    await waitFor(() => expect(byId('record-elapsed')).toHaveTextContent('1:02:05'), { timeout: POLL });
    await user.click(byId('record-stop'));
    expect(host.commands('stop_recording')).toHaveLength(1);
    await waitFor(() => expect(byId('recording-notice')).toHaveAttribute('data-kind', 'saved'));
    expect(byId('recording-notice-text')).toHaveTextContent('Saved KaraokeLink-20261201-210507.m4a');
    expect(byId('record')).toBeEnabled();
    await user.click(byId('recording-open-folder'));
    expect(host.commands('open_recordings_folder')).toHaveLength(1);
    // The notice stays after more polls and closes on request.
    await sleep(800);
    expect(byId('recording-notice')).not.toBeNull();
    await user.click(byId('recording-notice-close'));
    expect(byId('recording-notice')).toBeNull();
  });

  test('start errors are translated: DISK_FULL, RECORDING_FAILED and HOST_STOPPED', async () => {
    const { host, user } = await boot('th');
    host.control.recordError = 'DISK_FULL|';
    await user.click(byId('record'));
    await waitFor(() => expect(byId('recording-notice')).toHaveAttribute('data-kind', 'error'));
    expect(byId('recording-notice-text')).toHaveTextContent(messages.th.errorDiskFull);
    expect(byId('recording-open-folder')).toBeNull();
    expect(byId('record')).toBeInTheDocument();
    host.control.recordError = 'RECORDING_FAILED|MFStartup 0x80004005 Unspecified error';
    await user.click(byId('record'));
    await waitFor(() => expect(byId('recording-notice-text')).toHaveTextContent(translate('th', 'errorRecordingFailed', { detail: 'MFStartup 0x80004005 Unspecified error' })));
    host.control.recordError = 'HOST_STOPPED|';
    await user.click(byId('record'));
    await waitFor(() => expect(byId('recording-notice-text')).toHaveTextContent(messages.th.errorHostStopped));
  });

  test('a take that ends with an error keeps its file and offers Open folder; folder errors are shown', async () => {
    const { host, user } = await boot('ru');
    await user.click(byId('record'));
    await waitFor(() => expect(byId('record-stop')).toBeInTheDocument());
    host.state.recording = { state: 'error', file: 'KaraokeLink-20261201-210507.m4a', seconds: 40, error: 'DISK_FULL|' };
    await waitFor(() => expect(byId('recording-notice')).toHaveAttribute('data-kind', 'error'), { timeout: POLL });
    const notice = byId('recording-notice');
    expect(notice).toHaveTextContent(messages.ru.errorDiskFull);
    expect(notice).toHaveTextContent(translate('ru', 'recordSaved', { file: 'KaraokeLink-20261201-210507.m4a' }));
    expect(byId('record')).toBeEnabled();
    host.control.openFolderError = 'LINK_FAILED|explorer.exe missing';
    await user.click(byId('recording-open-folder'));
    await waitFor(() => expect(byId('recording-notice-text')).toHaveTextContent(translate('ru', 'errorLink', { detail: 'explorer.exe missing' })));
    expect(byId('recording-open-folder')).toBeInTheDocument();
  });

  test('Record is disabled while receiving is off; stopping the host saves the take', async () => {
    const { host, user } = await boot();
    await user.click(byId('record'));
    await waitFor(() => expect(byId('record-stop')).toBeInTheDocument());
    host.state.recording!.seconds = 12;
    await user.click(byId('host-switch'));
    await waitFor(() => expect(byId('host-switch')).toHaveAttribute('aria-checked', 'false'));
    await waitFor(() => expect(byId('recording-notice')).toHaveAttribute('data-kind', 'saved'));
    expect(byId('record')).toBeDisabled();
    expect(byId('record')).toHaveAttribute('title', messages.en.errorHostStopped);
    await user.click(byId('record'));
    expect(host.commands('start_recording')).toHaveLength(1);
  });

  test('a running take after a reload is shown without announcing earlier takes', async () => {
    const { host } = await boot('en', { status: { recording: { state: 'recording', file: 'KaraokeLink-20261201-200000.m4a', seconds: 4000, error: null } } });
    await waitFor(() => expect(byId('record-elapsed')).toHaveTextContent('1:06:40'));
    expect(byId('recording-notice')).toBeNull();
    host.state.recording = { state: 'idle', file: 'KaraokeLink-20261201-200000.m4a', seconds: 4001, error: null };
    await waitFor(() => expect(byId('recording-notice-text')).toHaveTextContent('Saved KaraokeLink-20261201-200000.m4a'), { timeout: POLL });
  });

  test('an idle status with an old take after launch shows no notice', async () => {
    await boot('en', { status: { recording: { state: 'idle', file: 'KaraokeLink-20261130-200000.m4a', seconds: 30, error: null } } });
    await sleep(900);
    expect(byId('recording-notice')).toBeNull();
    expect(byId('record')).toBeEnabled();
  });
});
