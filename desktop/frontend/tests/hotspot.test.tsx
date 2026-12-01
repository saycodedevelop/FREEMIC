import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { App } from '@/App';
import { errorKeys, languages, messages, translate, translateError } from '@/i18n';
import { hotspot, validPassword, validSsid } from '@/tauri';
import { installHost, wifiQr, type HostOptions } from './host';

vi.setConfig({ testTimeout: 20000 });
const byId = (id: string) => document.getElementById(id) as HTMLElement;
const en = messages.en;

async function boot(language = 'en', options: HostOptions = {}) {
  localStorage.setItem('karaokelink.language', language);
  const user = userEvent.setup();
  const host = installHost(options);
  render(<App />);
  await waitFor(() => expect(host.commands('hotspot_status').length).toBeGreaterThan(0));
  await waitFor(() => expect(byId('host-switch')).not.toHaveAttribute('aria-busy'));
  return { host, user };
}
async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(byId('hotspot-open'));
  return screen.findByRole('dialog');
}

describe('built-in Wi-Fi (PC)', () => {
  test('normalizes the PC status and validates WPA2 settings like the PC', () => {
    expect(hotspot(null)).toMatchObject({ state: 'off', ssid: '', autoMode: 'local', band: '5ghz', activeBand: null, clients: null, internet: 'none', publicNetwork: false });
    expect(hotspot({ autoMode: 'internet', band: '2.4ghz', activeBand: 'auto' })).toMatchObject({ autoMode: 'internet', band: '2.4ghz', activeBand: 'auto' });
    expect(hotspot({ autoMode: 'x' as never, band: '6ghz', activeBand: '6ghz' as never })).toMatchObject({ autoMode: 'local', band: '5ghz', activeBand: null });
    expect(hotspot({ state: 'weird', clients: -1, maxClients: 8, internet: 'cable', mode: 'x' as never })).toMatchObject({ state: 'off', clients: null, maxClients: 8, internet: 'none', mode: null });
    for (const ok of ['K', 'KaraokeLink-1A2B', 'ห้องร้อง 5', 'x'.repeat(32)]) expect(validSsid(ok), ok).toBe(true);
    for (const bad of ['', ' lead', 'trail ', 'x'.repeat(33), 'ก'.repeat(11), 'tab\there']) expect(validSsid(bad), bad).toBe(false);
    for (const ok of ['12345678', 'p;a,s:s"\\~', 'p'.repeat(63)]) expect(validPassword(ok), ok).toBe(true);
    for (const bad of ['1234567', 'p'.repeat(64), 'รหัสผ่าน1234']) expect(validPassword(bad), bad).toBe(false);
    expect(wifiQr('My;Room,"A":\\B', 'p;a,s:s\\w')).toBe('WIFI:T:WPA;S:My\\;Room\\,\\"A\\"\\:\\\\B;P:p\\;a\\,s\\:s\\\\w;;');
  });

  test('shows the remembered settings, reveals the password and uses Wi-Fi Direct without internet', async () => {
    const { host, user } = await boot();
    expect(byId('hotspot-row-state')).toHaveTextContent(en.switchOff);
    const dialog = await openDialog(user);
    expect(within(dialog).getByText(en.hotspotHelp)).toBeInTheDocument();
    expect(byId('hotspot-ssid')).toHaveValue('KaraokeLink-1A2B');
    const password = byId('hotspot-password');
    expect(password).toHaveValue('abcd2345');
    expect(password).toHaveAttribute('type', 'password');
    const reveal = byId('hotspot-reveal');
    expect(reveal).toHaveAttribute('aria-pressed', 'false');
    expect(reveal).toHaveAccessibleName(en.hotspotShowPassword);
    await user.click(reveal);
    expect(password).toHaveAttribute('type', 'text');
    expect(reveal).toHaveAttribute('aria-pressed', 'true');
    expect(reveal).toHaveAccessibleName(en.hotspotHidePassword);
    // No internet to share: Wi-Fi Direct, where Windows picks the band.
    expect(byId('hotspot-mode')).toHaveAttribute('data-mode', 'local');
    expect(byId('hotspot-mode')).toHaveTextContent(en.hotspotModeDirect);
    expect(byId('hotspot-mode-help')).toHaveTextContent(en.hotspotModeDirectHelp);
    expect(byId('hotspot-band-5')).toHaveAttribute('aria-checked', 'true');
    expect(byId('hotspot-band-help')).toHaveTextContent(en.hotspotBandHelp);
    expect(byId('hotspot-band-note')).toHaveTextContent(en.hotspotBandAuto);
    expect(byId('hotspot-wifi-tip')).toBeNull();
    expect(byId('hotspot-share')).toBeNull();
    expect(byId('hotspot-qr-placeholder')).toHaveTextContent(en.hotspotQrOff);

    await user.clear(byId('hotspot-ssid'));
    await user.type(byId('hotspot-ssid'), 'Room;5');
    await user.click(byId('hotspot-switch'));
    await waitFor(() => expect(host.commands('hotspot_start')).toHaveLength(1));
    expect(host.commands('hotspot_start')[0].args).toEqual({ ssid: 'Room;5', password: 'abcd2345', band: '5ghz' });
    await waitFor(() => expect(byId('hotspot-qr')).toBeInTheDocument());
    expect(byId('hotspot-qr')).toHaveAttribute('data-qr', 'WIFI:T:WPA;S:Room\\;5;P:abcd2345;;');
    expect(byId('hotspot-qr').getAttribute('src')).toMatch(/^data:image\/svg\+xml/);
    expect(byId('hotspot-status')).toHaveTextContent(`${en.hotspotOn} · PC address 192.168.137.1`);
    expect(byId('hotspot-status')).toHaveAttribute('data-state', 'live');
    expect(byId('hotspot-switch')).toHaveAttribute('aria-checked', 'true');
    // Settings are locked while on.
    for (const id of ['hotspot-ssid', 'hotspot-password', 'hotspot-band-5', 'hotspot-band-24']) expect(byId(id)).toBeDisabled();
    expect(byId('hotspot-locked')).toHaveTextContent(en.hotspotEditLocked);
    expect(byId('hotspot-row-state')).toHaveTextContent(en.hotspotOn);
    expect(byId('hotspot-firewall')).toBeNull();

    await user.click(byId('hotspot-switch'));
    await waitFor(() => expect(host.commands('hotspot_stop')).toHaveLength(1));
    await waitFor(() => expect(byId('hotspot-switch')).toHaveAttribute('aria-checked', 'false'));
    expect(byId('hotspot-qr')).toBeNull();
    expect(byId('hotspot-ssid')).toBeEnabled();
    expect(byId('hotspot-row-state')).toHaveTextContent(en.switchOff);
  });

  test('Mobile hotspot when the PC has internet: clients, band choice and fallback, the Wi-Fi tip', async () => {
    const { host, user } = await boot('en', { hotspot: { internet: 'wifi', autoMode: 'internet' } });
    await openDialog(user);
    expect(byId('hotspot-mode')).toHaveAttribute('data-mode', 'internet');
    expect(byId('hotspot-mode')).toHaveTextContent(en.hotspotModeHotspot);
    expect(byId('hotspot-mode-help')).toHaveTextContent(en.hotspotModeHotspotHelp);
    expect(en.hotspotModeHotspotHelp).toMatch(/8/);
    expect(byId('hotspot-band-note')).toBeNull();
    // A tip, not a warning: the PC's own internet shares the radio.
    expect(byId('hotspot-wifi-tip')).toHaveTextContent(en.hotspotWifiTip);
    expect(byId('hotspot-wifi-tip')).not.toHaveAttribute('role', 'alert');
    await user.click(byId('hotspot-band-24'));
    expect(byId('hotspot-band-24')).toHaveAttribute('aria-checked', 'true');
    expect(byId('hotspot-band-5')).toHaveAttribute('aria-checked', 'false');
    await user.click(byId('hotspot-switch'));
    await waitFor(() => expect(host.commands('hotspot_start')[0]?.args).toEqual({ ssid: 'KaraokeLink-1A2B', password: 'abcd2345', band: '2.4ghz' }));
    await waitFor(() => expect(byId('hotspot-row-state')).toHaveTextContent('On · 2 of 8 devices'));
    expect(byId('hotspot-status')).toHaveTextContent('On · 2 of 8 devices · PC address 192.168.137.1');
    expect(byId('hotspot-band-note')).toBeNull();
    await user.click(byId('hotspot-switch'));
    await waitFor(() => expect(byId('hotspot-switch')).toHaveAttribute('aria-checked', 'false'));

    // 5 GHz not available: started on 2.4 GHz and explained.
    host.control.hotspotNo5Ghz = true;
    await user.click(byId('hotspot-band-5'));
    await user.click(byId('hotspot-switch'));
    await waitFor(() => expect(byId('hotspot-band-note')).toHaveTextContent(en.hotspotBandFallback));
    expect(host.commands('hotspot_start')[1].args).toMatchObject({ band: '5ghz' });
    // A wired PC gets no tip.
    host.control.hotspot.internet = 'wired';
    await waitFor(() => expect(byId('hotspot-wifi-tip')).toBeNull(), { timeout: 3000 });
  });

  test('Wi-Fi Direct that never came up is reported and the Mobile hotspot is offered when possible', async () => {
    const { host, user } = await boot();
    host.control.hotspotStartError = 'HOTSPOT_UNSUPPORTED|wifi-direct';
    await openDialog(user);
    await user.click(byId('hotspot-switch'));
    await waitFor(() => expect(byId('hotspot-error')).toHaveTextContent(en.errorHotspotWifiDirect));
    expect(byId('hotspot-row-state')).toHaveTextContent(en.hotspotStateError);
    expect(byId('hotspot-switch')).toHaveAttribute('aria-checked', 'false');
    // This PC has no internet to share: nothing else to offer.
    expect(byId('hotspot-use-hotspot')).toBeNull();
    expect(byId('hotspot-use-local')).toBeNull();
    // Once the PC's internet can be shared, the Mobile hotspot is offered.
    host.control.hotspot.autoMode = 'internet';
    await waitFor(() => expect(byId('hotspot-use-hotspot')).toHaveTextContent(en.hotspotUseMobile), { timeout: 3000 });
    host.control.hotspotStartError = null;
    await user.click(byId('hotspot-use-hotspot'));
    await waitFor(() => expect(host.commands('hotspot_start')).toHaveLength(2));
    expect(host.commands('hotspot_start')[1].args).toEqual({ ssid: 'KaraokeLink-1A2B', password: 'abcd2345', band: '5ghz', mode: 'internet' });
    await waitFor(() => expect(byId('hotspot-error')).toBeNull());
    expect(byId('hotspot-mode')).toHaveAttribute('data-mode', 'internet');
  });

  test('no internet to share after all: explains it and starts Wi-Fi Direct instead', async () => {
    const { host, user } = await boot('en', { hotspot: { autoMode: 'internet' } });
    host.control.hotspotStartError = 'NO_INTERNET_PROFILE|';
    await openDialog(user);
    await user.click(byId('hotspot-switch'));
    await waitFor(() => expect(byId('hotspot-error')).toHaveTextContent(en.errorNoInternetProfile));
    expect(byId('hotspot-error')).toHaveAttribute('data-code', 'NO_INTERNET_PROFILE');
    host.control.hotspotStartError = null;
    await user.click(byId('hotspot-use-local'));
    await waitFor(() => expect(host.commands('hotspot_start')).toHaveLength(2));
    expect(host.commands('hotspot_start')[1].args).toEqual({ ssid: 'KaraokeLink-1A2B', password: 'abcd2345', band: '5ghz', mode: 'local' });
    await waitFor(() => expect(byId('hotspot-error')).toBeNull());
    expect(byId('hotspot-mode')).toHaveAttribute('data-mode', 'local');
  });

  test('unsupported adapters, invalid settings and a Public network are explained', async () => {
    const { host, user } = await boot();
    host.control.hotspotStartError = 'HOTSPOT_UNSUPPORTED|Wi-Fi Direct did not start';
    await openDialog(user);
    await user.click(byId('hotspot-switch'));
    await waitFor(() => expect(byId('hotspot-error')).toHaveTextContent(translate('en', 'errorHotspotUnsupported', { detail: 'Wi-Fi Direct did not start' })));
    expect(byId('hotspot-use-local')).toBeNull();

    // Invalid values: messages shown and the switch cannot turn on.
    await user.clear(byId('hotspot-password'));
    await user.type(byId('hotspot-password'), 'short');
    expect(byId('hotspot-password-error')).toHaveTextContent(en.hotspotPasswordInvalid);
    expect(byId('hotspot-switch')).toBeDisabled();
    await user.clear(byId('hotspot-ssid'));
    expect(byId('hotspot-ssid-error')).toHaveTextContent(en.hotspotSsidInvalid);
    await user.type(byId('hotspot-ssid'), 'Room');
    await user.clear(byId('hotspot-password'));
    await user.type(byId('hotspot-password'), 'longer-pass');
    expect(byId('hotspot-switch')).toBeEnabled();

    host.control.hotspotStartError = null;
    host.control.hotspotPublic = true;
    await user.click(byId('hotspot-switch'));
    await waitFor(() => expect(byId('hotspot-firewall')).toHaveTextContent(en.hotspotFirewall));
    await user.click(byId('hotspot-firewall-open'));
    await waitFor(() => expect(host.control.firewallOpened).toBe(1));

    // Windows turning it off is reported on the next poll.
    Object.assign(host.control.hotspot, { state: 'error', error: 'HOTSPOT_STOPPED|', wifiQr: '', wifiQrSvg: '' });
    await waitFor(() => expect(byId('hotspot-error')).toHaveTextContent(en.errorHotspotStopped), { timeout: 3000 });
  });

  test('Thai names the feature Wi-Fi ในตัว and the Windows Mobile hotspot', async () => {
    const { user } = await boot('th', { hotspot: { autoMode: 'internet' } });
    expect(byId('hotspot-open')).toHaveTextContent('Wi-Fi ในตัว');
    await openDialog(user);
    expect(screen.getByText('ฮอตสปอตมือถือของ Windows')).toBeInTheDocument();
    expect(byId('hotspot-mode-help')).toHaveTextContent('โทรศัพท์ที่เข้าร่วมจะใช้อินเทอร์เน็ตของพีซีนี้ได้ด้วย');
    expect(byId('hotspot-reveal')).toHaveAccessibleName('แสดงรหัสผ่าน');
  });

  test('every language has the error codes, the manual step and its terms', () => {
    for (const code of ['HOTSPOT_UNSUPPORTED', 'NO_INTERNET_PROFILE', 'WIFI_OFF', 'HOTSPOT_STOPPED', 'HOTSPOT_FAILED', 'HOTSPOT_INVALID']) expect(errorKeys, code).toHaveProperty(code);
    for (const language of languages) {
      const values = messages[language];
      expect(translateError(language, 'HOTSPOT_FAILED|StartTethering 0x80070005'), language).toContain('0x80070005');
      expect(translateError(language, 'NO_INTERNET_PROFILE|'), language).toBe(values.errorNoInternetProfile);
      expect(translateError(language, 'WIFI_OFF|'), language).toBe(values.errorWifiOff);
      for (const term of [values.hotspotTitle, values.hotspotModeHotspot, values.hotspotModeDirect, values.settingsTitle, values.linkWebMic]) expect(values.manualStep13, `${language}/${term}`).toContain(term);
      expect(values.manualStep13, language).toMatch(/5 ?(GHz|ГГц)/);
      expect(translateError(language, 'HOTSPOT_UNSUPPORTED|wifi-direct'), language).toBe(values.errorHotspotWifiDirect);
      expect(values.manualStep13, language).toMatch(/8/);
      expect(values.hotspotModeHotspotHelp, language).toMatch(/8/);
      expect(translate(language, 'hotspotOnClientsMax', { count: 3, max: 8 }), language).toMatch(/3.*8|8.*3/);
      expect(translate(language, 'hotspotAddress', { address: '192.168.137.1' }), language).toContain('192.168.137.1');
    }
    expect(messages.th.hotspotTitle).toBe('Wi-Fi ในตัว');
    expect(messages.th.hotspotModeHotspot).toBe('ฮอตสปอตมือถือของ Windows');
  });
});
