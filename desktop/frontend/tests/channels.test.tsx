import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { App } from '@/App';
import { messages, translate, translateError } from '@/i18n';
import { channels } from '@/tauri';
import { installHost, namedPeers, type HostOptions } from './host';

const POLL = 1600;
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

describe('0.6 channel fields', () => {
  test('channels() normalizes names, device ids, EQ, reverb and vocal removal', () => {
    const list = channels({
      running: true,
      peers: [
        { slot: 1, kind: 'mic', name: '  Phone A ', customName: true, deviceId: ' 3eb1bd439947 ', bass: 30, treble: -30, reverb: 2, vocalRemoval: true },
        { slot: 2, kind: 'music', stereo: true, name: '', customName: true, bass: Number.NaN, treble: 3.5, reverb: -1, vocalRemoval: true },
        { slot: 3, kind: 'music', stereo: false, vocalRemoval: true },
        { slot: 4, kind: 'mic', name: 42 as unknown as string, deviceId: null as unknown as string, reverb: '0.5' as unknown as number },
      ],
    });
    expect(list[0]).toMatchObject({ name: 'Phone A', customName: true, deviceId: '3eb1bd439947', bass: 12, treble: -12, reverb: 1, vocalRemoval: false });
    expect(list[1]).toMatchObject({ name: '', customName: false, deviceId: '', bass: 0, treble: 3.5, reverb: 0, vocalRemoval: true, stereo: true });
    // Vocal removal is meaningless for mono channels.
    expect(list[2]).toMatchObject({ vocalRemoval: false, name: '', bass: 0, treble: 0, reverb: 0 });
    expect(list[3]).toMatchObject({ name: '', deviceId: '', reverb: 0 });
  });

  test('cards show the custom name, else the sender name, else "Channel N", and keep kind/transport/stereo', async () => {
    await boot('th');
    const name = (slot: number) => strip(slot).querySelector('[data-slot=channel-name]')!;
    expect(name(1)).toHaveTextContent('Galaxy A54');
    expect(name(1)).toHaveAttribute('title', `${translate('th', 'channel', { number: 1 })} · Galaxy A54`);
    expect(name(2)).toHaveTextContent('Karaoke tablet');
    expect(name(2)).toHaveAttribute('data-custom', 'true');
    expect(name(4)).toHaveTextContent(translate('th', 'channel', { number: 4 }));
    expect(strip(5)).toHaveTextContent(translate('th', 'channel', { number: 5 }));
    expect(strip(2).querySelector('[data-slot=channel-stereo]')).toHaveTextContent(messages.th.channelStereo);
    expect(strip(3).querySelector('[data-slot=channel-stereo]')).toBeNull();
    expect(strip(4).querySelector('[data-slot=channel-transport]')).toHaveTextContent(messages.th.transportBrowser);
    expect(within(strip(1)).getByText(messages.th.kindMic)).toBeInTheDocument();
    expect(within(strip(1)).getByText('≈15 ms')).toBeInTheDocument();
  });
});

describe('clip light', () => {
  test('a sender leaving and rejoining its slot renders cleanly (no React hook errors)', async () => {
    const errors: string[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => { errors.push(args.map(String).join(' ')); original(...args); };
    try {
      const { host } = await boot('en');
      const first = host.state.peers![0];
      host.state.peers = host.state.peers!.filter((peer) => peer.slot !== 1);
      await waitFor(() => expect(strip(1)).toHaveAttribute('data-state', 'empty'), { timeout: POLL });
      host.state.peers = [first, ...host.state.peers!];
      await waitFor(() => expect(strip(1)).toHaveAttribute('data-state', 'connected'), { timeout: POLL });
      expect(strip(1).querySelector('[data-slot=meter]')).not.toBeNull();
    } finally {
      console.error = original;
    }
    expect(errors.filter((text) => /hook|static flag/i.test(text))).toEqual([]);
  });
  test('a sender at full scale turns its meter red with "Too loud" until 2 s after the last clip', async () => {
    const peers = namedPeers();
    peers[0].level = 0.99;
    const { host } = await boot('en', { peers });
    const meter = () => strip(1).querySelector('[data-slot=meter]') as HTMLElement;
    await waitFor(() => expect(meter()).toHaveAttribute('data-clipping', 'true'));
    expect(meter()).toHaveAttribute('aria-label', messages.en.tooLoud);
    expect(strip(2).querySelector('[data-slot=meter]')).not.toHaveAttribute('data-clipping');
    host.state.peers![0].level = 0.3;
    await sleep(1000);
    expect(meter()).toHaveAttribute('data-clipping', 'true'); // held for 2 s after the last clip
    await waitFor(() => expect(meter()).not.toHaveAttribute('data-clipping'), { timeout: 4000 });
  });
});

describe('music ducking', () => {
  test('"Lower under voices" is a music switch; the card shows Lowered while the PC ducks', async () => {
    const { host, user } = await boot('en');
    await openSettings(user, 2, 'helpers');
    const toggle = byId('channel-duck');
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(byId('channel-duck-help')).toHaveTextContent(messages.en.duckHelp);
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(host.commands('set_channel_duck')).toEqual([{ command: 'set_channel_duck', args: { slot: 2, enabled: true } }]);
    // The PC reports ducking: the switch and the card say so.
    host.state.ducking = true;
    await waitFor(() => expect(byId('channel-duck-status')).toHaveTextContent(messages.en.duckActive), { timeout: POLL });
    await user.click(byId('channel-settings-close'));
    await waitFor(() => expect(strip(2).querySelector('[data-slot=channel-ducked]')).toHaveTextContent(messages.en.duckActive));
    expect(strip(3).querySelector('[data-slot=channel-ducked]')).toBeNull(); // music without the switch
    host.state.ducking = false;
    await waitFor(() => expect(strip(2).querySelector('[data-slot=channel-ducked]')).toBeNull(), { timeout: POLL });
    // Microphones have no such switch.
    await openSettings(user, 1, 'helpers');
    expect(byId('channel-duck')).toBeNull();
  });
});

describe('talk-over (0.8.8)', () => {
  test('"MC mic" is a microphone switch; every music card shows Lowered while the MC talks', async () => {
    const { host, user } = await boot('en');
    await openSettings(user, 1, 'helpers');
    const toggle = byId('channel-talkover');
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(byId('channel-talkover-help')).toHaveTextContent(messages.en.talkoverHelp);
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(host.commands('set_channel_talkover')).toEqual([{ command: 'set_channel_talkover', args: { slot: 1, enabled: true } }]);
    // The PC reports the talk-over: the switch says so.
    host.state.talkingOver = true;
    await waitFor(() => expect(byId('channel-talkover-status')).toHaveTextContent(messages.en.duckActive), { timeout: POLL });
    await user.click(byId('channel-settings-close'));
    // The MC's card says "MC mic"; every music card (with or without "Lower under voices") says Lowered.
    await waitFor(() => expect(strip(1).querySelector('[data-slot=channel-talkover-kind]')).toHaveTextContent(messages.en.talkoverCard));
    expect(strip(1)).toHaveAttribute('data-talkover', 'true');
    await waitFor(() => expect(strip(2).querySelector('[data-slot=channel-ducked]')).toHaveTextContent(messages.en.duckActive));
    expect(strip(3).querySelector('[data-slot=channel-ducked]')).toHaveAttribute('title', messages.en.talkoverHelp);
    expect(strip(1).querySelector('[data-slot=channel-ducked]')).toBeNull(); // microphones are never lowered
    host.state.talkingOver = false;
    await waitFor(() => expect(strip(3).querySelector('[data-slot=channel-ducked]')).toBeNull(), { timeout: POLL });
    // Turned off again; music has no such switch; a rejected change rolls back.
    await openSettings(user, 1, 'helpers');
    await user.click(byId('channel-talkover'));
    expect(byId('channel-talkover')).toHaveAttribute('aria-checked', 'false');
    await user.click(byId('channel-settings-close'));
    await waitFor(() => expect(strip(1).querySelector('[data-slot=channel-talkover-kind]')).toBeNull());
    await openSettings(user, 2, 'helpers');
    expect(byId('channel-talkover')).toBeNull();
    expect(channels({ running: true, peers: [{ slot: 1, kind: 'music', talkover: true }, { slot: 2, kind: 'mic', talkover: true }] }).map((c) => c.talkover)).toEqual([false, true]);
  });
});

describe('mute all microphones', () => {
  test('mutes every microphone (music keeps playing), then unmutes them all', async () => {
    const { host, user } = await boot('en');
    const button = byId('mute-mics');
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveTextContent(messages.en.muteAllMics);
    await user.click(button);
    await waitFor(() => expect(host.commands('set_channel_muted')).toHaveLength(2));
    expect(host.commands('set_channel_muted').map((call) => call.args).sort((a, b) => (a!.slot as number) - (b!.slot as number)))
      .toEqual([{ slot: 1, muted: true }, { slot: 4, muted: true }]);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveTextContent(messages.en.unmuteAllMics);
    await user.click(button);
    await waitFor(() => expect(host.commands('set_channel_muted')).toHaveLength(4));
    expect(host.commands('set_channel_muted').slice(2).every((call) => call.args!.muted === false)).toBe(true);
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('channel settings dialog', () => {
  test('bass, treble and reverb are optimistic and debounced into one command each; music has no echo', async () => {
    const { host, user } = await boot();
    await user.click(within(strip(2)).getByRole('button', { name: translate('en', 'channelSettingsOpen', { name: 'Karaoke tablet' }) }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(translate('en', 'channelSettingsTitle', { number: 2 }))).toBeInTheDocument();
    const bass = within(dialog).getByRole('slider', { name: messages.en.channelBass });
    expect(byId('channel-bass-value')).toHaveTextContent('+4 dB');
    expect(byId('channel-treble-value')).toHaveTextContent('−2 dB');
    expect(byId('channel-reverb-value')).toHaveTextContent('25%');
    for (let i = 0; i < 3; i++) fireEvent.keyDown(bass, { key: 'ArrowRight' });
    expect(byId('channel-bass-value')).toHaveTextContent('+7 dB');
    expect(host.commands('set_channel_eq')).toHaveLength(0);
    await waitFor(() => expect(host.commands('set_channel_eq')).toHaveLength(1));
    await sleep(150);
    expect(host.commands('set_channel_eq')).toEqual([{ command: 'set_channel_eq', args: { slot: 2, bass: 7, treble: -2 } }]);
    fireEvent.keyDown(within(dialog).getByRole('slider', { name: messages.en.channelTreble }), { key: 'Home' });
    await waitFor(() => expect(host.commands('set_channel_eq')).toHaveLength(2));
    expect(host.commands('set_channel_eq')[1].args).toEqual({ slot: 2, bass: 7, treble: -12 });
    expect(byId('channel-treble-value')).toHaveTextContent('−12 dB');
    const reverb = within(dialog).getByRole('slider', { name: messages.en.channelReverb });
    fireEvent.keyDown(reverb, { key: 'ArrowRight' });
    fireEvent.keyDown(reverb, { key: 'ArrowRight' });
    await waitFor(() => expect(host.commands('set_channel_reverb')).toHaveLength(1));
    expect(host.commands('set_channel_reverb')[0].args).toEqual({ slot: 2, send: 0.27 });
    fireEvent.keyDown(reverb, { key: 'End' });
    await waitFor(() => expect(host.commands('set_channel_reverb').at(-1)!.args).toEqual({ slot: 2, send: 1 }));
    // Echo is for voices: none on this music channel.
    expect(byId('channel-echo')).toBeNull();
    // The polled PC state agrees after the local override expires.
    await sleep(POLL + 200);
    expect(byId('channel-bass-value')).toHaveTextContent('+7 dB');
    expect(byId('channel-reverb-value')).toHaveTextContent('100%');
  });

  test('echo: microphones only, 0% by default, its own debounced command', async () => {
    const { host, user } = await boot();
    const dialog = await openSettings(user, 1);
    expect(byId('channel-echo-value')).toHaveTextContent('0%');
    const echo = within(dialog).getByRole('slider', { name: messages.en.channelEcho });
    for (let i = 0; i < 30; i++) fireEvent.keyDown(echo, { key: 'ArrowRight' });
    expect(byId('channel-echo-value')).toHaveTextContent('30%');
    await waitFor(() => expect(host.commands('set_channel_echo')).toEqual([{ command: 'set_channel_echo', args: { slot: 1, send: 0.3 } }]));
  });

  test('a preset sets bass, treble, reverb and echo in one tap; My sound is saved on this PC', async () => {
    const { host, user } = await boot();
    await openSettings(user, 1);
    expect(byId('channel-preset-natural')).toHaveAttribute('aria-pressed', 'true');
    expect(byId('channel-preset-mine')).toBeNull();
    await user.click(byId('channel-preset-karaoke'));
    expect(byId('channel-preset-karaoke')).toHaveAttribute('aria-pressed', 'true');
    expect(byId('channel-preset-natural')).toHaveAttribute('aria-pressed', 'false');
    expect(byId('channel-bass-value')).toHaveTextContent('+2 dB');
    expect(byId('channel-echo-value')).toHaveTextContent('35%');
    await waitFor(() => expect(host.commands('set_channel_echo')).toHaveLength(1));
    expect(host.commands('set_channel_eq')).toEqual([{ command: 'set_channel_eq', args: { slot: 1, bass: 2, treble: 3 } }]);
    expect(host.commands('set_channel_reverb')[0].args).toEqual({ slot: 1, send: 0.25 });
    expect(host.commands('set_channel_echo')[0].args).toEqual({ slot: 1, send: 0.35 });
    // Tweak, then keep it as My sound: a new chip, pressed; saving the same sound again is not needed.
    fireEvent.keyDown(within(await screen.findByRole('dialog')).getByRole('slider', { name: messages.en.channelReverb }), { key: 'ArrowRight' });
    expect(byId('channel-preset-karaoke')).toHaveAttribute('aria-pressed', 'false');
    await user.click(byId('channel-preset-save'));
    expect(JSON.parse(localStorage.getItem('karaokelink.myPreset')!)).toEqual({ bass: 2, treble: 3, reverb: 0.26, echo: 0.35 });
    expect(byId('channel-preset-mine')).toHaveAttribute('aria-pressed', 'true');
    expect(byId('channel-preset-save')).toBeDisabled();
    expect(byId('channel-settings-message')).toHaveTextContent(messages.en.presetSaved);
    // Music channels have no presets.
    await user.click(byId('channel-settings-close'));
    await openSettings(user, 2);
    expect(byId('channel-presets-label')).toBeNull();
  });

  test('a rejected EQ change rolls back and shows the translated error in the dialog', async () => {
    const { host, user } = await boot('vi');
    const dialog = await openSettings(user, 1);
    host.control.rejectSettings = 'HOST_STOPPED|';
    fireEvent.keyDown(within(dialog).getByRole('slider', { name: messages.vi.channelBass }), { key: 'ArrowRight' });
    expect(byId('channel-bass-value')).toHaveTextContent('+1 dB');
    await waitFor(() => expect(byId('channel-settings-message')).toHaveTextContent(messages.vi.errorHostStopped));
    expect(byId('channel-settings-message')).toHaveAttribute('data-state', 'error');
    expect(byId('channel-bass-value')).toHaveTextContent('0 dB');
    expect(byId('message')).toHaveTextContent(messages.vi.errorHostStopped);
  });

  test('vocal removal is offered only on stereo channels; NOT_STEREO rolls back with a friendly message', async () => {
    const { host, user } = await boot();
    let dialog = await openSettings(user, 3);
    expect(byId('channel-vocal-removal')).toBeNull();
    expect(within(dialog).queryByText(messages.en.vocalRemovalHelp)).toBeNull();
    await user.click(byId('channel-settings-close'));
    dialog = await openSettings(user, 1);
    expect(byId('channel-vocal-removal')).toBeNull();
    await user.click(byId('channel-settings-close'));
    dialog = await openSettings(user, 2, 'helpers');
    expect(within(dialog).getByText(messages.en.vocalRemovalHelp)).toBeInTheDocument();
    const toggle = byId('channel-vocal-removal');
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    await user.click(toggle);
    expect(host.commands('set_channel_vocal_removal')).toEqual([{ command: 'set_channel_vocal_removal', args: { slot: 2, enabled: false } }]);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
    host.control.rejectSettings = 'NOT_STEREO|';
    await user.click(toggle);
    await waitFor(() => expect(byId('channel-settings-message')).toHaveTextContent(messages.en.errorNotStereo));
    expect(toggle).toHaveAttribute('aria-checked', 'false');
  });

  test('rename saves a cleaned name, restores the sender name, and resets the channel', async () => {
    const { host, user } = await boot();
    await openSettings(user, 1, 'device');
    const input = byId('channel-name') as HTMLInputElement;
    expect(input.value).toBe('');
    expect(input).toHaveAttribute('placeholder', 'Galaxy A54');
    expect(input.maxLength).toBe(32);
    expect(byId('channel-name-save')).toBeDisabled();
    expect(byId('channel-name-default')).toBeDisabled();
    await user.type(input, '  Lead   singer {Enter}');
    await waitFor(() => expect(host.commands('set_channel_name')).toEqual([{ command: 'set_channel_name', args: { slot: 1, name: 'Lead singer' } }]));
    await waitFor(() => expect(strip(1).querySelector('[data-slot=channel-name]')).toHaveTextContent('Lead singer'));
    expect(byId('channel-settings-message')).toHaveTextContent(messages.en.channelNameSaved);
    await waitFor(() => expect(byId('channel-name-default')).toBeEnabled());
    expect((byId('channel-name') as HTMLInputElement).value).toBe('Lead singer');
    await user.click(byId('channel-name-default'));
    await waitFor(() => expect(host.commands('set_channel_name').at(-1)!.args).toEqual({ slot: 1, name: null }));
    expect(byId('channel-settings-message')).toHaveTextContent(messages.en.channelNameRestored);
    await user.click(byId('channel-reset'));
    await waitFor(() => expect(host.commands('reset_channel')).toEqual([{ command: 'reset_channel', args: { slot: 1 } }]));
    expect(byId('channel-settings-message')).toHaveTextContent(translate('en', 'channelResetDone', { number: 1 }));
  });

  test('a pending slider change is cancelled by Reset channel', async () => {
    const { host, user } = await boot();
    const dialog = await openSettings(user, 2);
    fireEvent.keyDown(within(dialog).getByRole('slider', { name: messages.en.channelBass }), { key: 'ArrowRight' });
    // Synchronous tab switch (Radix tabs activate on mouse down) and click: Reset must land inside
    // the 80 ms debounce even on a busy machine.
    fireEvent.mouseDown(byId('channel-tab-device'));
    fireEvent.click(byId('channel-reset'));
    await waitFor(() => expect(host.commands('reset_channel')).toHaveLength(1));
    await sleep(200);
    expect(host.commands('set_channel_eq')).toHaveLength(0);
    await showTab(user, 'sound');
    await waitFor(() => expect(byId('channel-bass-value')).toHaveTextContent('0 dB'));
  });

  test('Forget this device needs a device id and a confirmation', async () => {
    const { host, user } = await boot('id', { remembered: [{ deviceId: 'a1b2c3d4e5f6', name: 'Galaxy A54', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false }] });
    await openSettings(user, 4, 'device');
    expect(byId('channel-forget')).toBeNull();
    await user.click(byId('channel-settings-close'));
    await openSettings(user, 1, 'device');
    await user.click(byId('channel-forget'));
    expect(byId('channel-forget-confirm')).toHaveTextContent(messages.id.forgetConfirm);
    await user.click(byId('channel-forget-cancel'));
    expect(byId('channel-forget-confirm')).toBeNull();
    expect(host.commands('forget_device')).toHaveLength(0);
    await user.click(byId('channel-forget'));
    await user.click(byId('channel-forget-yes'));
    await waitFor(() => expect(host.commands('forget_device')).toEqual([{ command: 'forget_device', args: { deviceId: 'a1b2c3d4e5f6' } }]));
    expect(byId('channel-settings-message')).toHaveTextContent(messages.id.forgetDone);
  });

  test('a channel that disconnects while its dialog is open says so', async () => {
    const { host, user } = await boot();
    await openSettings(user, 1);
    host.state.peers = host.state.peers!.filter((peer) => peer.slot !== 1);
    await waitFor(() => expect(byId('channel-settings-gone')).toHaveTextContent(messages.en.channelGoneDialog), { timeout: POLL });
  });
});

describe('latency measurement', () => {
  test('preparing (countdown) → measuring (progress) → done shows ≈N ms with a time in the dialog and on the card until the channel changes', async () => {
    const { host, user } = await boot();
    let dialog = await openSettings(user, 2, 'device');
    expect(byId('channel-latency-measure')).toBeNull();
    await user.click(byId('channel-settings-close'));
    dialog = await openSettings(user, 1, 'device');
    expect(within(dialog).getByText(messages.en.latencyHelp)).toBeInTheDocument();
    await user.click(byId('channel-latency-measure'));
    expect(host.commands('measure_latency')).toEqual([{ command: 'measure_latency', args: { slot: 1 } }]);
    // Preparation: hold the phone near the speaker, a countdown and Cancel instead of Measure.
    await waitFor(() => expect(byId('channel-latency-status')).toHaveAttribute('data-state', 'preparing'));
    expect(byId('channel-latency-status')).toHaveTextContent(messages.en.latencyPrepare);
    expect(byId('channel-latency-detail')).toHaveTextContent(translate('en', 'latencyCountdown', { seconds: 5 }));
    expect(byId('channel-latency-measure')).toBeNull();
    expect(byId('channel-latency-cancel')).toHaveTextContent(messages.en.cancel);
    host.state.latency = { slot: 1, state: 'preparing', ms: null, confidence: 0, reason: null, countdown: 2, progress: 0 };
    await waitFor(() => expect(byId('channel-latency-detail')).toHaveTextContent(translate('en', 'latencyCountdown', { seconds: 2 })), { timeout: POLL });
    // Measuring: a progress bar.
    host.state.latency = { slot: 1, state: 'measuring', ms: null, confidence: 0, reason: null, countdown: 0, progress: 0.42 };
    await waitFor(() => expect(byId('channel-latency-status')).toHaveAttribute('data-state', 'measuring'), { timeout: POLL });
    expect(byId('channel-latency-status')).toHaveTextContent(messages.en.latencyMeasuring);
    expect(byId('channel-latency-progress')).toHaveAttribute('role', 'progressbar');
    expect(byId('channel-latency-progress')).toHaveAttribute('aria-valuenow', '42');
    expect(byId('channel-latency-cancel')).toBeEnabled();
    host.state.latency = { slot: 1, state: 'done', ms: 84.2, confidence: 0.93, reason: null, countdown: 0, progress: 1 };
    await waitFor(() => expect(byId('channel-latency-status')).toHaveAttribute('data-state', 'done'), { timeout: POLL });
    expect(byId('channel-latency-status').textContent).toMatch(/^≈84 ms · measured at \d/);
    expect(byId('channel-latency-detail')).toHaveTextContent(messages.en.latencyIncludes);
    expect(byId('channel-latency-detail')).toHaveTextContent(translate('en', 'latencyConfidence', { percent: 93 }));
    expect(byId('channel-latency-progress')).toBeNull();
    expect(byId('channel-latency-measure')).toBeEnabled();
    await user.click(byId('channel-settings-close'));
    const card = strip(1).querySelector('[data-slot=channel-latency]')!;
    expect(card).toHaveTextContent('84 ms');
    expect(card).toHaveAttribute('title', translate('en', 'latencyCard', { ms: 84 }));
    expect(strip(4).querySelector('[data-slot=channel-latency]')).toBeNull();
    // Another sender takes slot 1: the old result is not shown for it.
    host.state.peers![0] = { ...host.state.peers![0], deviceId: 'ffffffffffff', name: 'Other phone', address: '192.168.1.99' };
    await waitFor(() => expect(strip(1).querySelector('[data-slot=channel-latency]')).toBeNull(), { timeout: POLL });
  });

  test('Cancel during the countdown or the measurement stops it and returns to the Measure button', async () => {
    const { host, user } = await boot();
    await openSettings(user, 1, 'device');
    for (const state of ['preparing', 'measuring'] as const) {
      await user.click(byId('channel-latency-measure'));
      await waitFor(() => expect(byId('channel-latency-cancel')).toBeInTheDocument());
      if (state === 'measuring') host.state.latency = { slot: 1, state, ms: null, confidence: 0, reason: null, countdown: 0, progress: 0.1 };
      await waitFor(() => expect(byId('channel-latency-status')).toHaveAttribute('data-state', state), { timeout: POLL });
      await user.click(byId('channel-latency-cancel'));
      await waitFor(() => expect(byId('channel-latency-measure')).toBeEnabled());
      expect(byId('channel-latency-status')).toHaveAttribute('data-state', 'idle');
      expect(byId('channel-latency-cancel')).toBeNull();
      expect(host.state.latency).toBeNull();
    }
    expect(host.commands('cancel_latency')).toHaveLength(2);
    expect(strip(1).querySelector('[data-slot=channel-latency]')).toBeNull();
  });

  test.each([
    ['quiet', 'latencyQuiet'],
    ['noisy', 'latencyNoisy'],
    ['silent', 'latencySilent'],
    ['channelGone', 'latencyChannelGone'],
    ['timeout', 'latencyTimeout'],
    ['somethingNew', 'latencyUnknown'],
  ] as const)('a failed measurement (%s) shows its localized reason', async (reason, key) => {
    const { host, user } = await boot('th');
    await openSettings(user, 4, 'device');
    await user.click(byId('channel-latency-measure'));
    await waitFor(() => expect(byId('channel-latency-status')).toHaveAttribute('data-state', 'preparing'));
    host.state.latency = { slot: 4, state: 'failed', ms: null, confidence: 0, reason };
    await waitFor(() => expect(byId('channel-latency-status')).toHaveAttribute('data-state', 'failed'), { timeout: POLL });
    expect(byId('channel-latency-status')).toHaveTextContent(messages.th[key]);
    expect(strip(4).querySelector('[data-slot=channel-latency]')).toBeNull();
  });

  test('a measurement running elsewhere disables the button; LATENCY_BUSY and CHANNEL_EMPTY are translated', async () => {
    const { host, user } = await boot('zh-CN', { status: { latency: { slot: 4, state: 'measuring', ms: null, confidence: 0, reason: null } } });
    await openSettings(user, 1, 'device');
    expect(byId('channel-latency-measure')).toBeDisabled();
    expect(byId('channel-latency-status')).toHaveTextContent(messages['zh-CN'].latencyOther);
    host.state.latency = { slot: 4, state: 'done', ms: 50, confidence: 0.9, reason: null };
    await waitFor(() => expect(byId('channel-latency-measure')).toBeEnabled(), { timeout: POLL });
    host.control.rejectSettings = 'LATENCY_BUSY|';
    await user.click(byId('channel-latency-measure'));
    await waitFor(() => expect(byId('channel-settings-message')).toHaveTextContent(messages['zh-CN'].errorLatencyBusy));
    expect(byId('channel-latency-measure')).toBeEnabled();
    expect(translateError('zh-CN', 'CHANNEL_EMPTY|')).toBe(messages['zh-CN'].errorChannelEmpty);
  });

  test('stopping the host during a measurement ends it as channel gone', async () => {
    const { host, user } = await boot();
    await openSettings(user, 1, 'device');
    await user.click(byId('channel-latency-measure'));
    await waitFor(() => expect(byId('channel-latency-status')).toHaveAttribute('data-state', 'preparing'));
    act(() => { host.state.running = false; host.state.peers = []; host.state.latency = null; });
    await waitFor(() => expect(byId('channel-settings-gone')).toBeInTheDocument(), { timeout: POLL });
  });
});

describe('remembered devices', () => {
  test('Desktop settings lists remembered devices and forgets one after confirmation', async () => {
    const { host, user } = await boot('en', {
      remembered: [
        { deviceId: 'b2c3d4e5f6a1', name: 'Karaoke tablet', gain: 0.8, bass: 4, treble: -2, reverb: 0.25, echo: 0.4, vocalRemoval: true },
        { deviceId: 'f6a1b2c3d4e5', name: null, gain: 1.5, bass: 0, treble: 6, reverb: 0, vocalRemoval: false },
      ],
    });
    await user.click(byId('settings-open'));
    await waitFor(() => expect(byId('remembered-open')).not.toBeNull());
    await user.click(byId('remembered-open'));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog.querySelectorAll('[data-device]')).toHaveLength(2));
    expect(host.commands('remembered_devices')).toHaveLength(1);
    const first = dialog.querySelector('[data-device=b2c3d4e5f6a1]') as HTMLElement;
    expect(first).toHaveTextContent('Karaoke tablet');
    expect(first).toHaveTextContent(translate('en', 'rememberedSummary', { gain: 80, bass: '+4', treble: '−2', reverb: 25 }));
    expect(first).toHaveTextContent(messages.en.vocalRemoval);
    // Echo only when it is on.
    expect(first).toHaveTextContent('Echo: 40%');
    expect(dialog.querySelector('[data-device=f6a1b2c3d4e5]')).toHaveTextContent(messages.en.unnamedDevice);
    expect(dialog.querySelector('[data-device=f6a1b2c3d4e5]')).not.toHaveTextContent(messages.en.channelEcho);
    await user.click(within(first).getByRole('button', { name: /Forget this device/ }));
    expect(host.commands('forget_device')).toHaveLength(0);
    await user.click(within(first).getByRole('button', { name: messages.en.forgetConfirmYes }));
    await waitFor(() => expect(dialog.querySelectorAll('[data-device]')).toHaveLength(1));
    expect(host.commands('forget_device')).toEqual([{ command: 'forget_device', args: { deviceId: 'b2c3d4e5f6a1' } }]);
  });

  test('an empty list says so', async () => {
    const { user } = await boot('vi');
    await user.click(byId('settings-open'));
    await waitFor(() => expect(byId('remembered-open')).not.toBeNull());
    await user.click(byId('remembered-open'));
    expect(await screen.findByText(messages.vi.rememberedEmpty)).toBeInTheDocument();
  });
});

describe('shared microphone mute', () => {
  const mutePeers = () => [
    // The phone muted itself / muted here and shared / an older phone muted here only / music muted here.
    { slot: 1, kind: 'mic', transport: 'android', address: '192.168.1.21', level: 0.3, bufferMs: 15, gain: 1, muted: true, mutedBySender: true, synced: true },
    { slot: 2, kind: 'mic', transport: 'browser', address: '', level: 0.3, bufferMs: 15, gain: 1, muted: true, mutedBySender: false, synced: true },
    { slot: 3, kind: 'mic', transport: 'android', address: '192.168.1.23', level: 0.3, bufferMs: 15, gain: 1, muted: true },
    { slot: 4, kind: 'music', transport: 'android', address: '192.168.1.24', level: 0.3, bufferMs: 15, gain: 1, muted: true },
  ];

  test('channels() keeps "muted by the sender" only while muted', () => {
    const list = channels({ running: true, peers: [
      { slot: 1, kind: 'mic', muted: true, mutedBySender: true, synced: true },
      { slot: 2, kind: 'mic', muted: false, mutedBySender: true, synced: true },
      { slot: 3, kind: 'mic', muted: true },
    ] });
    expect(list.map((c) => [c.muted, c.mutedBySender, c.synced])).toEqual([[true, true, true], [false, false, true], [true, false, false]]);
  });

  test.each(['en', 'th', 'de'])('cards tell "Mic off" from a mute on this PC (%s)', async (language) => {
    await boot(language, { peers: mutePeers() });
    const t = messages[language as keyof typeof messages];
    expect(strip(1)).toHaveAttribute('data-muted-by', 'sender');
    expect(strip(1).querySelector('[data-slot=channel-mic-off]')).toHaveTextContent(t.channelMicOff);
    expect(strip(1).querySelector('[data-slot=channel-muted]')).toBeNull();
    expect(strip(2)).toHaveAttribute('data-muted-by', 'main');
    expect(strip(2).querySelector('[data-slot=channel-muted]')).toHaveTextContent(t.channelMuted);
    expect(strip(2).querySelector('[data-slot=channel-muted]')).not.toHaveAttribute('title');
    // An older phone: muted on this PC only, explained in the tooltip. Music never shares.
    expect(strip(3).querySelector('[data-slot=channel-muted]')).toHaveAttribute('title', t.channelMutedHere);
    expect(strip(4).querySelector('[data-slot=channel-muted]')).not.toHaveAttribute('title');
    expect(within(strip(1)).getByRole('button', { name: translate(language as never, 'unmuteChannel', { number: 1 }) })).toHaveAttribute('aria-pressed', 'true');
  });

  test('the channel button unmutes the phone mute at once', async () => {
    const { host, user } = await boot('en', { peers: mutePeers() });
    await user.click(within(strip(1)).getByRole('button', { name: 'Unmute channel 1' }));
    expect(host.commands('set_channel_muted').at(-1)!.args).toEqual({ slot: 1, muted: false });
    expect(strip(1)).not.toHaveAttribute('data-muted');
    expect(strip(1).querySelector('[data-slot=channel-mic-off]')).toBeNull();
    // Muting again is this PC's mute ("Muted"), not "Mic off".
    await user.click(within(strip(1)).getByRole('button', { name: 'Mute channel 1' }));
    expect(strip(1)).toHaveAttribute('data-muted-by', 'main');
    await act(() => sleep(POLL));
    expect(strip(1)).toHaveAttribute('data-muted-by', 'main');
  });

  test('the QR panel is for connecting, the web mic help says so', async () => {
    await boot('th');
    expect(document.querySelector('[data-section=web-mic] h2')).toHaveTextContent('สแกนเพื่อเชื่อมต่อ');
    expect(byId('web-hint')).toHaveTextContent(messages.th.webHint);
    for (const [language, t] of Object.entries(messages)) {
      expect(t.webInternet.startsWith(t.linkWebMic), language).toBe(true);
      expect(t.webHint, language).toContain('KaraokeLink');
    }
    expect(messages.en.webTitle).toBe('Scan to connect');
  });
});
