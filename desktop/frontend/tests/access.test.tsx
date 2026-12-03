import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { App } from '@/App';
import { languages, messages, translate } from '@/i18n';
import { BLOCK_SECONDS, channels, cooldowns } from '@/tauri';
import { installHost, namedPeers, type HostOptions } from './host';

// Disconnect (with a cooldown) and ban (docs/MIXER.md "Disconnect and ban").
const byId = (id: string) => document.getElementById(id) as HTMLElement;
const strip = (slot: number) => byId(`channel-${slot}`);

async function boot(language = 'en', options: HostOptions = {}) {
  localStorage.setItem('karaokelink.language', language);
  const user = userEvent.setup();
  const host = installHost({ peers: namedPeers(), ...options });
  render(<App />);
  await waitFor(() => expect(host.commands('host_status').length).toBeGreaterThan(0));
  await waitFor(() => expect(byId('host-switch')).not.toHaveAttribute('aria-busy'));
  await waitFor(() => expect(strip(1)).toHaveAttribute('data-state', 'connected'));
  return { host, user };
}

async function openMenu(slot: number) {
  fireEvent.contextMenu(strip(slot), { clientX: 40, clientY: 40 });
  return screen.findByRole('menu');
}

describe('status fields', () => {
  test('channels() reads banned; cooldowns() keeps running, well-formed entries only', () => {
    const list = channels({ running: true, peers: [{ slot: 1, kind: 'mic', banned: true }, { slot: 2, kind: 'mic', banned: 'yes' as unknown as boolean }, { slot: 3, kind: 'mic' }] });
    expect(list.map((channel) => channel.banned)).toEqual([true, false, false]);
    expect(cooldowns({ running: true })).toEqual([]);
    expect(cooldowns({
      running: true,
      cooldowns: [
        { id: 1, name: ' Phone ', deviceId: 'a1b2c3d4e5f6', address: '192.168.1.21', kind: 'music', transport: 'android', slot: 2, seconds: 22.2 },
        { id: 2, seconds: 0 },
        { id: 'x' as unknown as number, seconds: 5 },
        { id: 3, seconds: 9 },
      ],
    })).toEqual([
      { id: 1, name: 'Phone', deviceId: 'a1b2c3d4e5f6', address: '192.168.1.21', kind: 'music', transport: 'android', slot: 2, seconds: 23 },
      { id: 3, name: '', deviceId: '', address: '', kind: 'mic', transport: 'android', slot: 0, seconds: 9 },
    ]);
    expect(BLOCK_SECONDS).toEqual([5, 10, 30, 60]);
  });
});

describe('channel context menu', () => {
  test('right-click opens Disconnect ▸ Now / Block, Ban and Channel settings; Block 30 s frees the slot and shows the countdown with Allow back now', async () => {
    const { host, user } = await boot();
    const menu = await openMenu(1);
    expect(menu).toHaveAttribute('aria-label', translate('en', 'channelActions', { name: 'Galaxy A54' }));
    expect(within(menu).getByText('Galaxy A54')).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: messages.en.banDevice })).not.toHaveAttribute('data-disabled');
    await user.click(within(menu).getByRole('menuitem', { name: messages.en.disconnect }));
    const submenu = await waitFor(() => document.querySelector('[data-slot=channel-menu-disconnect]') as HTMLElement);
    const items = within(submenu).getAllByRole('menuitem').map((item) => item.textContent);
    expect(items).toEqual([messages.en.disconnectNow, ...BLOCK_SECONDS.map((seconds) => translate('en', 'disconnectBlock', { seconds }))]);
    // (A click straight on the item: jsdom has no layout for Radix's pointer grace area.)
    fireEvent.click(within(submenu).getByRole('menuitem', { name: translate('en', 'disconnectBlock', { seconds: 30 }) }));
    await waitFor(() => expect(host.commands('disconnect_channel')).toEqual([{ command: 'disconnect_channel', args: { slot: 1, seconds: 30 } }]));
    await waitFor(() => expect(strip(1)).toHaveAttribute('data-state', 'blocked'));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(strip(1)).toHaveTextContent('Galaxy A54');
    expect(within(strip(1)).getByRole('timer')).toHaveTextContent(translate('en', 'cooldownBlocked', { seconds: 30 }));
    expect(document.body).toHaveTextContent(translate('en', 'disconnectBlockedDone', { name: 'Galaxy A54', seconds: 30 }));
    // A free slot with a cooldown is not repeated in the list under the mixer.
    expect(byId('cooldowns')).toBeNull();
    // Allow back now (button, or the same item on right-click): the slot waits again.
    await user.click(within(strip(1)).getByRole('button', { name: messages.en.allowBack }));
    await waitFor(() => expect(host.commands('allow_back')).toEqual([{ command: 'allow_back', args: { id: 1 } }]));
    await waitFor(() => expect(strip(1)).toHaveAttribute('data-state', 'empty'));
    expect(document.body).toHaveTextContent(translate('en', 'allowBackDone', { name: 'Galaxy A54' }));
  });

  test('Now disconnects without a cooldown', async () => {
    const { host, user } = await boot();
    const menu = await openMenu(2);
    await user.click(within(menu).getByRole('menuitem', { name: messages.en.disconnect }));
    fireEvent.click(await screen.findByRole('menuitem', { name: messages.en.disconnectNow }));
    await waitFor(() => expect(host.commands('disconnect_channel')).toEqual([{ command: 'disconnect_channel', args: { slot: 2, seconds: 0 } }]));
    await waitFor(() => expect(strip(2)).toHaveAttribute('data-state', 'empty'));
    expect(host.state.cooldowns ?? []).toEqual([]);
    expect(document.body).toHaveTextContent(translate('en', 'disconnectDone', { name: 'Karaoke tablet' }));
  });

  test('keyboard: Shift+F10 and the context-menu key open it from a control inside the card; Escape closes it', async () => {
    const { user } = await boot('de');
    const mute = strip(2).querySelector('[data-slot=channel-mute]') as HTMLElement;
    mute.focus();
    await user.keyboard('{Shift>}{F10}{/Shift}');
    const menu = await screen.findByRole('menu');
    expect(menu).toHaveAttribute('aria-label', translate('de', 'channelActions', { name: 'Karaoke tablet' }));
    // Arrow keys move through the items (Radix menu).
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toHaveAttribute('role', 'menuitem');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    (strip(1).querySelector('[data-slot=channel-mute]') as HTMLElement).focus();
    fireEvent.keyDown(document.activeElement!, { key: 'ContextMenu' });
    expect(await screen.findByRole('menu')).toHaveAttribute('aria-label', translate('de', 'channelActions', { name: 'Galaxy A54' }));
    // Other keys do nothing.
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    fireEvent.keyDown(strip(1), { key: 'F10' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  test('the browser menu stays blocked: the right-click is handled by the card', async () => {
    await boot();
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 });
    strip(1).dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(await screen.findByRole('menu')).toBeInTheDocument();
  });

  test('ban and unban: badge on the card, item swaps; a sender without device id cannot be banned', async () => {
    const { host, user } = await boot('th');
    await user.click(within(await openMenu(1)).getByRole('menuitem', { name: messages.th.banDevice }));
    await waitFor(() => expect(host.commands('set_device_banned')).toEqual([{ command: 'set_device_banned', args: { deviceId: 'a1b2c3d4e5f6', banned: true } }]));
    await waitFor(() => expect(strip(1)).toHaveAttribute('data-banned', 'true'));
    expect(strip(1).querySelector('[data-slot=channel-banned]')).toHaveTextContent(messages.th.bannedBadge);
    expect(strip(1).querySelector('[data-slot=channel-banned]')!.getAttribute('title')).toBe(`${messages.th.bannedTitle} (${messages.th.kindMic})`);
    expect(document.body).toHaveTextContent(translate('th', 'banDone', { name: 'Galaxy A54' }));
    await user.click(within(await openMenu(1)).getByRole('menuitem', { name: messages.th.unbanDevice }));
    await waitFor(() => expect(host.commands('set_device_banned').at(-1)!.args).toEqual({ deviceId: 'a1b2c3d4e5f6', banned: false }));
    await waitFor(() => expect(strip(1)).not.toHaveAttribute('data-banned'));
    // Slot 4: a web mic that never sent its id.
    const menu = await openMenu(4);
    expect(within(menu).getByRole('menuitem', { name: messages.th.banDevice })).toHaveAttribute('data-disabled');
    expect(menu.querySelector('[data-slot=channel-menu-no-device]')).toHaveTextContent(messages.th.banNeedsDevice);
    await user.click(within(menu).getByRole('menuitem', { name: messages.th.channelMenuSettings }));
    expect(await screen.findByRole('dialog')).toHaveTextContent(translate('th', 'channelSettingsTitle', { number: 4 }));
  });

  test('a cooldown whose slot is taken again is listed under the mixer with Allow back now', async () => {
    const { host, user } = await boot('en', { status: { cooldowns: [{ id: 7, name: 'Old phone', deviceId: 'ffeeddccbbaa', address: '192.168.1.40', kind: 'mic', transport: 'android', slot: 1, seconds: 42 }] } });
    const list = await waitFor(() => byId('cooldowns'));
    expect(list).toHaveAttribute('aria-label', messages.en.cooldownsTitle);
    const item = within(list).getByRole('listitem');
    expect(item).toHaveTextContent('Old phone');
    expect(within(item).getByRole('timer')).toHaveAttribute('aria-label', translate('en', 'cooldownBlocked', { seconds: 42 }));
    expect(within(item).getByRole('timer')).toHaveTextContent('42s');
    expect(strip(1)).toHaveAttribute('data-state', 'connected');
    await user.click(within(item).getByRole('button', { name: `${messages.en.allowBack} · Old phone` }));
    await waitFor(() => expect(host.commands('allow_back')).toEqual([{ command: 'allow_back', args: { id: 7 } }]));
    await waitFor(() => expect(byId('cooldowns')).toBeNull());
  });
});

describe('channel settings and remembered devices', () => {
  test('the dialog has the same Disconnect and Ban actions', async () => {
    const { host, user } = await boot('fr');
    await user.click(strip(1).querySelector('[data-slot=channel-settings]') as HTMLElement);
    const dialog = await screen.findByRole('dialog');
    await user.click(byId('channel-tab-device'));
    expect(within(dialog).getByRole('heading', { name: messages.fr.accessTitle })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: messages.fr.banDevice }));
    await waitFor(() => expect(host.commands('set_device_banned')).toHaveLength(1));
    await waitFor(() => expect(within(dialog).getByRole('button', { name: messages.fr.unbanDevice })).toBeInTheDocument());
    expect(byId('channel-settings-banned')).toHaveTextContent(messages.fr.bannedBadge);
    expect(byId('channel-settings-message')).toHaveTextContent(translate('fr', 'banDone', { name: 'Galaxy A54' }));
    await user.click(within(dialog).getByRole('button', { name: messages.fr.disconnect }));
    await user.click(await screen.findByRole('menuitem', { name: translate('fr', 'disconnectBlock', { seconds: 10 }) }));
    await waitFor(() => expect(host.commands('disconnect_channel')).toEqual([{ command: 'disconnect_channel', args: { slot: 1, seconds: 10 } }]));
    // The dialog closes with the channel; its slot shows the cooldown.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(strip(1)).toHaveAttribute('data-state', 'blocked'));
  });

  test('a web mic without device id: Ban is disabled with the reason', async () => {
    const { user } = await boot();
    await user.click(strip(4).querySelector('[data-slot=channel-settings]') as HTMLElement);
    const dialog = await screen.findByRole('dialog');
    await user.click(byId('channel-tab-device'));
    expect(within(dialog).getByRole('button', { name: messages.en.banDevice })).toBeDisabled();
    expect(byId('channel-access-help')).toHaveTextContent(messages.en.banNeedsDevice);
  });

  test('remembered devices mark banned ones and can unban them', async () => {
    const { host, user } = await boot('en', {
      remembered: [
        { deviceId: 'ffeeddccbbaa', name: 'Troublemaker', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false, banned: true },
        { deviceId: 'a1b2c3d4e5f6', name: 'Galaxy A54', gain: 1, bass: 0, treble: 0, reverb: 0, vocalRemoval: false },
      ],
    });
    await user.click(byId('settings-open'));
    await waitFor(() => expect(byId('remembered-open')).not.toBeNull());
    await user.click(byId('remembered-open'));
    const dialog = await screen.findByRole('dialog');
    const banned = dialog.querySelector('[data-device=ffeeddccbbaa]') as HTMLElement;
    await waitFor(() => expect(within(dialog).getByText('Troublemaker')).toBeInTheDocument());
    expect(dialog.querySelector('[data-device=ffeeddccbbaa] [data-slot=device-banned]')).toHaveTextContent(messages.en.bannedBadge);
    expect(dialog.querySelector('[data-device=a1b2c3d4e5f6] [data-slot=device-banned]')).toBeNull();
    expect(dialog.querySelector('[data-device=a1b2c3d4e5f6] [data-action=unban]')).toBeNull();
    await user.click(within(dialog.querySelector('[data-device=ffeeddccbbaa]') as HTMLElement).getByRole('button', { name: `${messages.en.unbanDevice}: Troublemaker` }));
    await waitFor(() => expect(host.commands('set_device_banned')).toEqual([{ command: 'set_device_banned', args: { deviceId: 'ffeeddccbbaa', banned: false } }]));
    await waitFor(() => expect(dialog.querySelector('[data-device=ffeeddccbbaa] [data-slot=device-banned]')).toBeNull());
    expect(banned).toBeTruthy();
  });
});

describe('translations', () => {
  test('every language has the new words with their placeholders, and the terms of docs/MIXER.md', () => {
    const terms: Record<string, [string, string, string, string]> = {
      th: ['ตัดการเชื่อมต่อ', 'แบนเครื่องนี้', 'ถูกแบน', 'ให้กลับเข้ามาได้เลย'],
      en: ['Disconnect', 'Ban this device', 'Banned', 'Allow back now'],
      'zh-CN': ['断开连接', '禁止此设备', '已禁止', '立即允许重新加入'],
      vi: ['Ngắt kết nối', 'Cấm thiết bị này', 'Bị cấm', 'Cho vào lại ngay'],
      id: ['Putuskan', 'Larang perangkat ini', 'Dilarang', 'Izinkan kembali sekarang'],
      ru: ['Отключить', 'Запретить устройство', 'Запрещено', 'Пустить сейчас'],
      ja: ['切断', 'このデバイスを禁止', '禁止中', '今すぐ再参加を許可'],
      ko: ['연결 끊기', '이 기기 금지', '금지됨', '지금 다시 허용'],
      es: ['Desconectar', 'Vetar este dispositivo', 'Vetado', 'Permitir volver ya'],
      'pt-BR': ['Desconectar', 'Banir este dispositivo', 'Banido', 'Permitir voltar agora'],
      fr: ['Déconnecter', 'Bannir cet appareil', 'Banni', 'Autoriser le retour'],
      de: ['Trennen', 'Dieses Gerät sperren', 'Gesperrt', 'Jetzt wieder zulassen'],
      hi: ['डिस्कनेक्ट करें', 'इस डिवाइस पर रोक लगाएँ', 'रोक लगी', 'अभी वापस आने दें'],
      ar: ['قطع الاتصال', 'حظر هذا الجهاز', 'محظور', 'السماح بالعودة الآن'],
    };
    for (const language of languages) {
      const values = messages[language];
      expect([values.disconnect, values.banDevice, values.bannedBadge, values.allowBack], language).toEqual(terms[language]);
      for (const key of ['disconnectBlock', 'cooldownBlocked', 'disconnectBlockedDone'] as const) expect(values[key], `${language}/${key}`).toContain('{seconds}');
      for (const key of ['channelActions', 'disconnectDone', 'disconnectBlockedDone', 'banDone', 'unbanDone', 'allowBackDone'] as const) expect(values[key], `${language}/${key}`).toContain('{name}');
      expect(values.manualStep17, language).toContain('Shift+F10'.replace('Shift', language === 'fr' ? 'Maj' : language === 'de' ? 'Umschalt' : 'Shift'));
      for (const term of [values.allowBack, values.unbanDevice]) expect(values.manualStep17, `${language}/${term}`).toContain(term);
    }
  });
});
