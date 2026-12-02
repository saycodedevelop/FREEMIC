import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { App } from '@/App';
import { BUILD_TIME, formatTimes } from '@/changelog';
import { messages, translate, translateError } from '@/i18n';
import { eightPeers, installHost, type HostOptions } from './host';

const POLL = 1600;
const byId = (id: string) => document.getElementById(id) as HTMLElement;
const strip = (slot: number) => byId(`channel-${slot}`);

async function boot(saved: Record<string, string> = { 'karaokelink.language': 'th' }, options: HostOptions = {}) {
  for (const [key, value] of Object.entries(saved)) localStorage.setItem(key, value);
  // userEvent installs its own clipboard stub, so the host mock (with its clipboard) goes last.
  const user = userEvent.setup();
  const host = installHost(options);
  render(<App />);
  // Startup has finished once the Host switch is enabled (or an error is shown).
  await waitFor(() => expect(host.commands('host_status').length).toBeGreaterThan(0));
  await waitFor(() => expect(byId('host-switch')).not.toHaveAttribute('aria-busy'));
  return { host, user };
}

describe('startup and Host switch', () => {
  test('a stopped host starts once with its remembered supported speaker; switch-Off stays off across polls', async () => {
    const { host, user } = await boot({ 'karaokelink.language': 'th', 'karaokelink.output': '0:USB' }, { running: false });
    await waitFor(() => expect(byId('host-switch')).toHaveAttribute('aria-checked', 'true'));
    expect(host.commands('start_host')).toEqual([{ command: 'start_host', args: { outputId: '0:USB' } }]);
    expect(byId('status')).toHaveTextContent(messages.th.statusLive);
    expect(byId('host-switch-state')).toHaveTextContent(messages.th.switchOn);
    expect(byId('message')).toHaveTextContent(messages.th.started);
    await user.click(byId('host-switch'));
    await waitFor(() => expect(byId('host-switch')).toHaveAttribute('aria-checked', 'false'));
    expect(host.commands('stop_host')).toHaveLength(1);
    await new Promise((resolve) => setTimeout(resolve, POLL));
    expect(host.commands('start_host')).toHaveLength(1);
    expect(byId('status')).toHaveTextContent(messages.th.statusOff);
    expect(byId('host-switch-state')).toHaveTextContent(messages.th.switchOff);
    expect(byId('host-switch')).toBeEnabled();
    await user.click(byId('host-switch'));
    await waitFor(() => expect(byId('host-switch')).toHaveAttribute('aria-checked', 'true'));
    expect(host.commands('start_host')).toHaveLength(2);
  });

  test('a running host is reused: no start, no route change, language change does not restart it', async () => {
    const { host } = await boot();
    expect(host.commands('start_host')).toHaveLength(0);
    expect(byId('count')).toHaveTextContent('2 / 8');
    const before = host.calls.length;
    fireEvent.change(byId('language'), { target: { value: 'en' } });
    await waitFor(() => expect(document.documentElement.lang).toBe('en'));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(messages.en.headline);
    expect(document.title).toBe(messages.en.appTitle);
    expect(localStorage.getItem('karaokelink.language')).toBe('en');
    const later = host.calls.slice(before).map((call) => call.command);
    expect(later.filter((command) => ['start_host', 'stop_host', 'select_output'].includes(command))).toEqual([]);
    expect(host.calls.slice(before).find((call) => call.command === 'configure_tray')?.args).toEqual({ language: 'en' });
    expect(byId('count')).toHaveTextContent('2 / 8');
  });

  test('system language follows the browser language and invalid saved values fall back to system', async () => {
    await boot({ 'karaokelink.language': 'klingon' });
    expect((byId('language') as HTMLSelectElement).value).toBe('system');
    expect(document.documentElement.lang).toBe('en');
  });

  test('an unavailable saved speaker falls back visibly to the Windows default at launch', async () => {
    const { host } = await boot({ 'karaokelink.language': 'en', 'karaokelink.output': '0:Unplugged' }, { running: false });
    await waitFor(() => expect(byId('message')).toHaveTextContent(messages.en.outputFallback));
    expect((byId('output-device') as HTMLSelectElement).value).toBe('');
    expect(localStorage.getItem('karaokelink.output')).toBe('');
    expect(host.commands('start_host')).toEqual([{ command: 'start_host', args: { outputId: '' } }]);
  });

  test('automatic startup errors stay visible without retry loops and a manual switch-On recovers', async () => {
    const { host, user } = await boot({ 'karaokelink.language': 'th' }, { running: false, startError: 'AUDIO_ERROR|device busy' });
    await waitFor(() => expect(byId('message')).toHaveTextContent(translateError('th', 'AUDIO_ERROR|device busy')));
    expect(byId('host-switch')).toBeEnabled();
    expect(byId('host-switch')).toHaveAttribute('aria-checked', 'false');
    await new Promise((resolve) => setTimeout(resolve, POLL));
    expect(host.commands('start_host')).toHaveLength(1);
    host.control.startError = null;
    await user.click(byId('host-switch'));
    await waitFor(() => expect(byId('status')).toHaveTextContent(messages.th.statusLive));
    expect(host.commands('start_host')).toHaveLength(2);
  });

  test('unexpected script errors reported by boot-error.js are shown instead of an empty dashboard', async () => {
    await boot({ 'karaokelink.language': 'en' });
    act(() => window.KaraokeBoot!.report!('test script failed'));
    expect(byId('message')).toHaveTextContent(translate('en', 'errorStartup', { detail: 'test script failed' }));
    expect(byId('status')).toHaveTextContent(messages.en.statusError);
  });
});

describe('speaker and settings', () => {
  test('changing the speaker calls the live route command and keeps channels connected', async () => {
    const { host } = await boot();
    const select = byId('output-device') as HTMLSelectElement;
    expect([...select.options].find((option) => option.value === '0:HDMI')!.disabled).toBe(true);
    fireEvent.change(select, { target: { value: '0:USB' } });
    await waitFor(() => expect(byId('message')).toHaveTextContent(messages.th.outputChanged));
    expect(host.commands('select_output')[0].args).toEqual({ outputId: '0:USB' });
    expect(localStorage.getItem('karaokelink.output')).toBe('0:USB');
    expect(host.commands('start_host').length + host.commands('stop_host').length).toBe(0);
    expect(byId('count')).toHaveTextContent('2 / 8');
  });

  test('a failed speaker change restores the selection and shows the translated device error', async () => {
    const { host } = await boot({ 'karaokelink.language': 'vi' });
    host.control.rejectRoute = true;
    fireEvent.change(byId('output-device'), { target: { value: '0:USB' } });
    await waitFor(() => expect(byId('message')).toHaveTextContent(translateError('vi', 'OUTPUT_MISSING|USB')));
    expect((byId('output-device') as HTMLSelectElement).value).toBe('');
    expect(byId('message')).toHaveAttribute('data-state', 'error');
  });

  test('the old close-to-tray setting is gone: no switch, its saved value is removed', async () => {
    const { host } = await boot({ 'karaokelink.language': 'th', 'karaokelink.tray': '0' });
    expect(byId('minimize-tray')).toBeNull();
    expect(localStorage.getItem('karaokelink.tray')).toBeNull();
    expect(host.commands('configure_tray')[0].args).toEqual({ language: 'th' });
    expect(Object.keys(messages.en).some((key) => key === 'minimizeTray' || key === 'trayHelp')).toBe(false);
  });

  test('low-latency defaults on, is applied before Host starts, live-toggles and is remembered', async () => {
    const first = await boot();
    expect(first.host.commands('set_low_latency').map((call) => call.args!.enabled)).toEqual([true]);
    // Desktop settings is the gear in the header.
    expect(byId('settings-open')).toHaveAttribute('aria-label', messages.th.settingsTitle);
    await first.user.click(byId('settings-open'));
    expect(await screen.findByRole('dialog', { name: messages.th.settingsTitle })).toBeInTheDocument();
    expect(byId('low-latency')).toHaveAttribute('aria-checked', 'true');
    const before = first.host.calls.length;
    await first.user.click(byId('low-latency'));
    expect(localStorage.getItem('karaokelink.lowLatency')).toBe('0');
    expect(first.host.calls.slice(before).filter((call) => !['host_status', 'hotspot_status'].includes(call.command))).toEqual([{ command: 'set_low_latency', args: { enabled: false } }]);
  });

  test('a saved stable mode is sent before the automatic start', async () => {
    const { host } = await boot({ 'karaokelink.lowLatency': '0' }, { running: false });
    await waitFor(() => expect(host.commands('start_host')).toHaveLength(1));
    const order = host.calls.map((call) => call.command);
    expect(order.indexOf('set_low_latency')).toBeLessThan(order.indexOf('start_host'));
    expect(host.commands('set_low_latency')[0].args).toEqual({ enabled: false });
    fireEvent.click(byId('settings-open'));
    await waitFor(() => expect(byId('low-latency')).toHaveAttribute('aria-checked', 'false'));
  });
});

describe('mixer', () => {
  test('eight channel strips show kind, transport, address, buffer, gain and mute from PeerInfo', async () => {
    await boot({ 'karaokelink.language': 'en' }, { peers: eightPeers(), status: { outputBufferMs: 10 } });
    expect(byId('count')).toHaveTextContent('8 / 8');
    expect(document.querySelectorAll('[data-slot=channel][data-state=connected]')).toHaveLength(8);
    const first = within(strip(1));
    expect(first.getByText('Channel 1')).toBeInTheDocument();
    expect(first.getByText(messages.en.kindMic)).toBeInTheDocument();
    expect(first.getByText('Android')).toBeInTheDocument();
    expect(first.getByText('192.168.1.21')).toBeInTheDocument();
    expect(first.getByText('≈15 ms')).toBeInTheDocument();
    expect(first.getByText('100%')).toBeInTheDocument();
    const browser = within(strip(2));
    expect(browser.getAllByText(messages.en.transportBrowser).length).toBeGreaterThan(0);
    expect(strip(2).querySelector('[data-slot=channel-address]')).toHaveAttribute('title', 'Browser · Main-device buffer ≈45 ms');
    expect(within(strip(3)).getByText(messages.en.kindMusic)).toBeInTheDocument();
    expect(within(strip(3)).getByText('80%')).toBeInTheDocument();
    // Stereo music is labelled; mono music (slot 6) and microphones are not.
    expect(strip(3).querySelector('[data-slot=channel-stereo]')).toHaveTextContent(messages.en.channelStereo);
    expect(strip(6).querySelector('[data-slot=channel-stereo]')).toBeNull();
    expect(strip(1).querySelector('[data-slot=channel-stereo]')).toBeNull();
    expect(strip(4)).toHaveAttribute('data-muted', 'true');
    expect(within(strip(4)).getByText(messages.en.channelMuted)).toBeInTheDocument();
    expect(within(strip(4)).getByRole('button', { name: 'Unmute channel 4' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(strip(6)).getByText('200%')).toBeInTheDocument();
    expect(strip(7).querySelector('[data-slot=channel-buffer]')).toBeNull();
    expect(within(strip(1)).getByRole('meter')).toHaveAttribute('aria-valuenow', '0.4');
    expect(byId('output-buffer')).toHaveTextContent('Speaker buffer ≈10 ms');
  });

  test('empty slots wait for a sender', async () => {
    await boot({ 'karaokelink.language': 'th' });
    expect(document.querySelectorAll('[data-slot=channel]')).toHaveLength(8);
    expect(strip(3)).toHaveAttribute('data-state', 'empty');
    expect(strip(3)).toHaveTextContent(messages.th.waiting);
    expect(within(strip(2)).getByText(messages.th.kindMusic)).toBeInTheDocument();
  });

  test('channel gain slider and mute button call set_channel_gain / set_channel_muted with the 1-based slot', async () => {
    const { host, user } = await boot({ 'karaokelink.language': 'en' });
    const slider = within(strip(2)).getByRole('slider', { name: 'Channel 2 volume' });
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    await waitFor(() => expect(host.commands('set_channel_gain')).toEqual([{ command: 'set_channel_gain', args: { slot: 2, gain: 1.01 } }]));
    fireEvent.keyDown(slider, { key: 'End' });
    await waitFor(() => expect(host.commands('set_channel_gain').at(-1)!.args).toEqual({ slot: 2, gain: 2 }));
    expect(within(strip(2)).getByText('200%')).toBeInTheDocument();
    fireEvent.keyDown(slider, { key: 'Home' });
    await waitFor(() => expect(host.commands('set_channel_gain').at(-1)!.args).toEqual({ slot: 2, gain: 0 }));
    await user.click(within(strip(1)).getByRole('button', { name: 'Mute channel 1' }));
    expect(host.commands('set_channel_muted')).toEqual([{ command: 'set_channel_muted', args: { slot: 1, muted: true } }]);
    await waitFor(() => expect(strip(1)).toHaveAttribute('data-muted', 'true'));
    // The PC state from the next poll keeps it muted after the local override expires.
    await new Promise((resolve) => setTimeout(resolve, POLL + 200));
    expect(strip(1)).toHaveAttribute('data-muted', 'true');
    await user.click(within(strip(1)).getByRole('button', { name: 'Unmute channel 1' }));
    expect(host.commands('set_channel_muted').at(-1)!.args).toEqual({ slot: 1, muted: false });
    expect(host.commands('set_gain')).toHaveLength(0);
    expect(host.commands('set_mic_muted')).toHaveLength(0);
  });

  test('a rejected channel command reverts and shows the translated error', async () => {
    const { host, user } = await boot({ 'karaokelink.language': 'th' });
    host.control.rejectChannel = 'HOST_STOPPED|';
    await user.click(within(strip(1)).getByRole('button', { name: translate('th', 'muteChannel', { number: 1 }) }));
    await waitFor(() => expect(byId('message')).toHaveTextContent(messages.th.errorHostStopped));
    expect(strip(1)).not.toHaveAttribute('data-muted');
    host.control.rejectChannel = 'Gain must be between 0 and 2';
    fireEvent.keyDown(within(strip(1)).getByRole('slider'), { key: 'ArrowLeft' });
    await waitFor(() => expect(byId('message')).toHaveTextContent('Gain must be between 0 and 2'));
    expect(within(strip(1)).getByText('100%')).toBeInTheDocument();
  });

  test('master volume calls set_gain with 0..2', async () => {
    const { host } = await boot({ 'karaokelink.language': 'en' });
    const master = byId('master-gain');
    expect(master).toHaveAttribute('role', 'slider');
    fireEvent.keyDown(master, { key: 'ArrowLeft' });
    await waitFor(() => expect(host.commands('set_gain')).toEqual([{ command: 'set_gain', args: { gain: 0.99 } }]));
    expect(byId('master-gain-value')).toHaveTextContent('99%');
    fireEvent.keyDown(master, { key: 'End' });
    await waitFor(() => expect(host.commands('set_gain').at(-1)!.args).toEqual({ gain: 2 }));
  });

  test('master mute silences every channel without disconnecting, is not saved and survives Host restarts', async () => {
    const { host, user } = await boot({ 'karaokelink.language': 'en' });
    expect(byId('master-sound')).toHaveAttribute('aria-checked', 'true');
    expect(byId('muted-badge')).toBeNull();
    expect(host.commands('set_mic_muted')).toHaveLength(0);
    await user.click(byId('master-sound'));
    expect(host.commands('set_mic_muted')).toEqual([{ command: 'set_mic_muted', args: { muted: true } }]);
    expect(byId('master-sound')).toHaveAttribute('aria-checked', 'false');
    expect(byId('master-sound-state')).toHaveTextContent(messages.en.switchOff);
    expect(byId('muted-badge')).toHaveTextContent(messages.en.mutedBadge);
    await waitFor(() => expect(byId('message')).toHaveTextContent(messages.en.micMutedMessage));
    expect(byId('count')).toHaveTextContent('2 / 8');
    expect(Object.keys(localStorage).some((key) => /mute/i.test(key))).toBe(false);
    await user.click(byId('host-switch'));
    await waitFor(() => expect(byId('host-switch')).toHaveAttribute('aria-checked', 'false'));
    await user.click(byId('host-switch'));
    await waitFor(() => expect(byId('host-switch')).toHaveAttribute('aria-checked', 'true'));
    expect(byId('master-sound')).toHaveAttribute('aria-checked', 'false');
    expect(host.commands('set_mic_muted')).toHaveLength(1);
    // Keyboard: Space on the focused switch turns the sound back on.
    byId('master-sound').focus();
    await user.keyboard(' ');
    await waitFor(() => expect(byId('master-sound')).toHaveAttribute('aria-checked', 'true'));
    expect(host.commands('set_mic_muted').at(-1)!.args).toEqual({ muted: false });
    expect(byId('muted-badge')).toBeNull();
    host.control.rejectMute = true;
    await user.click(byId('master-sound'));
    await waitFor(() => expect(byId('message')).toHaveTextContent('mixer unavailable'));
    expect(byId('master-sound')).toHaveAttribute('aria-checked', 'true');
  });

  test('a reloaded dashboard shows a master mute still applied on the PC', async () => {
    await boot({ 'karaokelink.language': 'th' }, { info: { micMuted: true } });
    await waitFor(() => expect(byId('master-sound')).toHaveAttribute('aria-checked', 'false'));
    expect(byId('muted-badge')).toHaveTextContent(messages.th.mutedBadge);
  });
});

describe('browser microphone panel', () => {
  test('QR invite, copy link, uptime and status', async () => {
    const { host, user } = await boot({ 'karaokelink.language': 'th' }, {
      status: { webState: 'ready', webUrl: 'https://mic.test/#room=invite', webQrSvg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', uptimeMs: 65000 },
    });
    expect(byId('web-status')).toHaveTextContent(messages.th.webReady);
    expect((byId('web-qr') as HTMLImageElement).src).toMatch(/^data:image\/svg\+xml/);
    expect(byId('uptime')).toHaveTextContent('00:01:05');
    expect(byId('addresses')).toHaveTextContent('192.168.1.20');
    await user.click(byId('copy-web'));
    expect(host.clipboard).toEqual(['https://mic.test/#room=invite']);
    await waitFor(() => expect(byId('message')).toHaveTextContent(messages.th.webCopied));
  });

  test('an unreachable iPhone relay is only a soft note and never hides the ready QR', async () => {
    const { host } = await boot({ 'karaokelink.language': 'th' }, {
      status: { webState: 'ready', webUrl: 'https://mic.test/#room=invite', webQrSvg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', webRelay: 'offline' },
    });
    expect(byId('web-qr')).toBeInTheDocument();
    expect(byId('web-error')).toHaveTextContent(messages.th.webRelayOffline);
    host.state.webRelay = 'ready';
    await waitFor(() => expect(byId('web-error')).toBeNull(), { timeout: POLL });
  });

  test('a stopped host has no QR and a disabled copy button; LAN pairing errors are translated', async () => {
    await boot({ 'karaokelink.language': 'en', 'karaokelink.output': '0:USB' }, { running: false, startError: 'AUDIO_ERROR|x', status: { webError: 'WEB_UNAVAILABLE|' } });
    expect(byId('web-qr')).toBeNull();
    expect(byId('web-placeholder')).toHaveTextContent(messages.en.webOff);
    expect(byId('copy-web')).toBeDisabled();
    expect(byId('web-error')).toHaveTextContent(messages.en.webUnavailable);
  });
});

describe('About & help', () => {
  const changelog = ['# Changelog', '', '## [Unreleased]', '', '### [en] English', '', '- New <b>thing</b> [docs](https://x.test) `code`', '',
    '### [th] ไทย', '', '- ของใหม่', '', '## [0.3.1] - 2026-11-22 01:20:32 +07:00', '', '### หัวข้อ', '', '- เก่า', ''].join('\n');

  test('dialog shows version and credit, opens allowlisted links by key and renders the changelog as text', async () => {
    const { host, user } = await boot({ 'karaokelink.language': 'en' }, { changelog });
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(byId('help-open'));
    const dialog = await screen.findByRole('dialog');
    expect(byId('about-version')).toHaveTextContent(translate('en', 'aboutVersion', { version: '1.2.3' }));
    expect(dialog).toHaveTextContent('saycode development');
    expect(dialog).toHaveTextContent(messages.en.aboutPrivacy);
    await user.click(byId('link-releases'));
    expect(host.commands('open_link').map((call) => call.args!.key)).toEqual(['releases']);
    const support = byId('link-support');
    expect(support).toHaveTextContent(messages.en.linkSupport);
    expect(byId('support-hint')).toHaveTextContent(messages.en.supportHint);
    await user.click(support);
    expect(host.commands('open_link').map((call) => call.args!.key)).toEqual(['releases', 'support']);
    // Privacy Policy / Terms of Use: allowlisted keys with the dashboard language.
    expect(byId('link-privacy')).toHaveTextContent(messages.en.linkPrivacy);
    expect(byId('link-terms')).toHaveTextContent(messages.en.linkTerms);
    await user.click(byId('link-privacy'));
    await user.click(byId('link-terms'));
    expect(host.commands('open_link').map((call) => call.args!.key)).toEqual(['releases', 'support', 'privacy:en', 'terms:en']);
    await user.click(screen.getByRole('tab', { name: messages.en.tabManual }));
    expect(dialog).toHaveTextContent(messages.en.manualRoles);
    expect(dialog).toHaveTextContent(messages.en.manualStep7);
    await user.click(screen.getByRole('tab', { name: messages.en.tabChangelog }));
    const list = await screen.findByText('v1.2.3 (latest)');
    const releases = byId('changelog-list').querySelectorAll('section');
    expect(list).toBeInTheDocument();
    expect(releases[0].querySelector('li')!.textContent).toBe('New <b>thing</b> docs code');
    expect(byId('changelog-list').querySelector('b, a, code')).toBeNull();
    expect(releases[1].querySelector('h3')!.textContent).toBe('v0.3.1');
    expect(releases[1].querySelector('h4')!.textContent).toBe('หัวข้อ');
    // Release time in the UI language and local time zone; the running version shows the build time.
    const released = releases[1].querySelector('time')!;
    expect(released.getAttribute('datetime')).toBe('2026-11-22T01:20:32+07:00');
    expect(released.textContent).toBe(formatTimes(['2026-11-22T01:20:32+07:00'], 'en'));
    expect(releases[0].querySelector('time')?.textContent ?? '').toBe(BUILD_TIME ? formatTimes([BUILD_TIME], 'en') : '');
    fireEvent.change(byId('language'), { target: { value: 'th' } });
    await screen.findByText('v1.2.3 (ล่าสุด)');
    expect(byId('changelog-list').querySelectorAll('section')[1].querySelector('time')!.textContent).toBe(formatTimes(['2026-11-22T01:20:32+07:00'], 'th'));
    expect(byId('changelog-list').querySelector('li')!.textContent).toBe('ของใหม่');
    expect(host.commands('changelog')).toHaveLength(1);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.querySelectorAll('[data-slot=channel]')).toHaveLength(8);
  });

  test('a failed link shows the translated error inside the dialog', async () => {
    const { user } = await boot({ 'karaokelink.language': 'vi' });
    // Only open_link fails: polling keeps its status (a null host_status would crash a slow run).
    const invoke = window.__TAURI__!.core!.invoke!;
    window.__TAURI__!.core!.invoke = async (command: string, args?: Record<string, unknown>) => { if (command === 'open_link') throw 'LINK_FAILED|denied'; return invoke(command, args); };
    await user.click(byId('help-open'));
    await user.click(await screen.findByRole('button', { name: new RegExp(messages.vi.linkProject) }));
    await waitFor(() => expect(byId('help-message')).toHaveTextContent(translateError('vi', 'LINK_FAILED|denied')));
  });

  test('the real CHANGELOG renders for every language', async () => {
    const { user } = await boot({ 'karaokelink.language': 'id' });
    await user.click(byId('help-open'));
    await user.click(await screen.findByRole('tab', { name: messages.id.tabChangelog }));
    await screen.findByText('v1.2.3 (terbaru)');
    expect(byId('changelog-list').querySelectorAll('section').length).toBeGreaterThan(2);
  });
});
