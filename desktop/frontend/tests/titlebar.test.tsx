import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { App } from '@/App';
import { languages, messages } from '@/i18n';
import { filterContextMenu, keepsNativeMenu } from '@/nativeMenu';
import { installHost, type HostOptions } from './host';

const byId = (id: string) => document.getElementById(id) as HTMLElement;
const windowCommands = ['minimize_window', 'toggle_maximize', 'hide_to_tray', 'quit_app'];

/** Boots the dashboard with an event bridge whose `close-requested` the test can fire (Alt+F4). */
async function boot(options: HostOptions = {}, language = 'en') {
  localStorage.setItem('karaokelink.language', language);
  const user = userEvent.setup();
  const host = installHost(options);
  const listeners = new Map<string, () => void>();
  window.__TAURI__!.event = { listen: async (event, handler) => { listeners.set(event, () => handler({})); return () => listeners.delete(event); } };
  let maximized = false;
  const invoke = window.__TAURI__!.core!.invoke!;
  window.__TAURI__!.core!.invoke = async (command, args) => {
    const result = await invoke(command, args);
    if (command === 'toggle_maximize') { maximized = !maximized; return maximized; }
    if (command === 'window_maximized') return maximized;
    return result;
  };
  render(<App />);
  await waitFor(() => expect(host.commands('host_status').length).toBeGreaterThan(0));
  await waitFor(() => expect(byId('host-switch')).not.toHaveAttribute('aria-busy'));
  await waitFor(() => expect(listeners.has('close-requested')).toBe(true));
  return { host, user, closeRequested: () => act(() => listeners.get('close-requested')!()) };
}
const sent = (host: ReturnType<typeof installHost>) => host.calls.map((call) => call.command).filter((command) => windowCommands.includes(command));

describe('title bar', () => {
  test('shows the app title and four labelled buttons; the bar and the header drag the window', async () => {
    await boot();
    const bar = document.querySelector('[data-slot=title-bar]') as HTMLElement;
    expect(bar).toHaveAttribute('data-tauri-drag-region', 'deep');
    expect(document.querySelector('[data-slot=app-header]')).toHaveAttribute('data-tauri-drag-region', 'deep');
    // Only the bar and the header are drag regions: the dashboard below keeps normal clicks.
    expect([...document.querySelectorAll('[data-tauri-drag-region]')].map((el) => el.getAttribute('data-slot'))).toEqual(['title-bar', 'app-header']);
    expect(byId('window-title')).toHaveTextContent(messages.en.appTitle);
    const buttons = [...bar.querySelectorAll('button')];
    expect(buttons.map((button) => button.id)).toEqual(['window-minimize', 'window-tray', 'window-maximize', 'window-close']);
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([messages.en.windowMinimize, messages.en.windowHide, messages.en.windowMaximize, messages.en.windowClose]);
    expect(byId('window-tray').title).toBe(`${messages.en.windowHide}\n${messages.en.windowHideHint}`);
    // Keyboard: the buttons are real buttons (Tab order, Enter/Space) with a visible focus ring.
    for (const button of buttons) expect(button.className).toContain('focus-visible:ring');
  });

  test('minimize, hide to tray and maximize/restore call their own commands without touching Host', async () => {
    const { host, user } = await boot();
    await user.click(byId('window-minimize'));
    await user.click(byId('window-tray'));
    expect(sent(host)).toEqual(['minimize_window', 'hide_to_tray']);
    await user.click(byId('window-maximize'));
    await waitFor(() => expect(byId('window-maximize')).toHaveAttribute('aria-label', messages.en.windowRestore));
    await user.click(byId('window-maximize'));
    await waitFor(() => expect(byId('window-maximize')).toHaveAttribute('aria-label', messages.en.windowMaximize));
    expect(sent(host)).toEqual(['minimize_window', 'hide_to_tray', 'toggle_maximize', 'toggle_maximize']);
    expect(host.commands('stop_host')).toHaveLength(0);
    // Keyboard works too.
    byId('window-minimize').focus();
    await user.keyboard('{Enter}');
    expect(host.commands('minimize_window')).toHaveLength(2);
  });

  test('a maximize from outside (double-click, Win+Up, snapping) is picked up on resize', async () => {
    const { host } = await boot();
    await act(async () => { await window.__TAURI__!.core!.invoke!('toggle_maximize'); });
    fireEvent(window, new Event('resize'));
    await waitFor(() => expect(byId('window-maximize')).toHaveAttribute('aria-label', messages.en.windowRestore));
    expect(host.commands('window_maximized').length).toBeGreaterThan(1);
  });

  test('× quits at once when no sender is connected and nothing is recorded', async () => {
    const { host, user } = await boot({ peers: [] });
    await user.click(byId('window-close'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sent(host)).toEqual(['quit_app']);
  });

  test('× asks first while senders are connected: Cancel keeps running, Hide to tray hides, Quit quits', async () => {
    const { host, user } = await boot({}, 'th');
    await user.click(byId('window-close'));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(messages.th.quitTitle);
    expect(byId('quit-senders')).toHaveTextContent(messages.th.quitSenders.replace('{count}', '2'));
    expect(byId('quit-recording')).toBeNull();
    expect(sent(host)).toEqual([]);
    // Cancel is focused first: Enter never quits by accident.
    expect(byId('quit-cancel')).toHaveFocus();
    await user.click(byId('quit-cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sent(host)).toEqual([]);

    await user.click(byId('window-close'));
    await user.click(await screen.findByText(messages.th.quitHide));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sent(host)).toEqual(['hide_to_tray']);

    await user.click(byId('window-close'));
    await user.click(await screen.findByText(messages.th.quitConfirm, { selector: 'button' }));
    expect(sent(host)).toEqual(['hide_to_tray', 'quit_app']);
    expect(host.commands('stop_host')).toHaveLength(0);
  });

  test('× asks first while recording, even with no sender connected', async () => {
    const { host, user } = await boot({ peers: [], status: { recording: { state: 'recording', file: 'take.m4a', seconds: 12, error: null } } });
    await user.click(byId('window-close'));
    await screen.findByRole('dialog');
    expect(byId('quit-recording')).toHaveTextContent(messages.en.quitRecording);
    expect(byId('quit-senders')).toBeNull();
    expect(sent(host)).toEqual([]);
  });

  test('Alt+F4 / taskbar Close (the PC asks the dashboard) opens the same confirmation', async () => {
    const { host, user, closeRequested } = await boot();
    closeRequested();
    await screen.findByRole('dialog');
    expect(byId('quit-senders')).toHaveTextContent(messages.en.quitSenders.replace('{count}', '2'));
    await user.click(byId('quit-confirm'));
    expect(sent(host)).toEqual(['quit_app']);
  });

  test('the title bar keeps working while a dialog is open', async () => {
    const { host, user } = await boot();
    await user.click(byId('help-open'));
    await screen.findByRole('dialog');
    await user.click(byId('window-minimize'));
    expect(sent(host)).toEqual(['minimize_window']);
    // Clicking the title bar does not dismiss the dialog.
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  test('header controls still take clicks inside the drag region', async () => {
    const { user } = await boot();
    await user.click(byId('help-open'));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  test('every language labels the title bar and the confirmation', () => {
    const keys = ['windowMinimize', 'windowHide', 'windowHideHint', 'windowMaximize', 'windowRestore', 'windowClose', 'quitTitle', 'quitSenders', 'quitRecording', 'quitConfirm', 'quitHide', 'manualWindow'] as const;
    for (const language of languages) {
      for (const key of keys) expect(messages[language][key].trim(), `${language}/${key}`).not.toBe('');
      expect(messages[language].quitSenders, language).toContain('{count}');
      if (language !== 'en') for (const key of keys) expect(messages[language][key], `${language}/${key}`).not.toBe(messages.en[key]);
    }
  });
});

describe('native app behaviour', () => {
  test('the browser context menu stays only on editable fields and selected text', () => {
    const stop = filterContextMenu();
    try {
      document.body.innerHTML = '<div id="plain">text</div><input id="field"><textarea id="area"></textarea>';
      const menu = (id: string) => { const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); byId(id).dispatchEvent(event); return event.defaultPrevented; };
      expect(menu('plain')).toBe(true);
      expect(menu('field')).toBe(false);
      expect(menu('area')).toBe(false);
      expect(keepsNativeMenu(byId('plain'), '192.168.1.20')).toBe(true);
    } finally { stop(); document.body.innerHTML = ''; }
  });

  test('React onContextMenu handlers (a future channel-card menu) still run', () => {
    const stop = filterContextMenu();
    let seen = 0;
    try {
      render(<div id="card" onContextMenu={() => { seen++; }}>card</div>);
      fireEvent.contextMenu(byId('card'));
      expect(seen).toBe(1);
    } finally { stop(); }
  });

  test('copyable values are selectable; images do not drag', async () => {
    await boot({ status: { webState: 'ready', webUrl: 'https://example.test/#room=1', webQrSvg: '<svg xmlns="http://www.w3.org/2000/svg"/>' } });
    for (const id of ['addresses', 'app-version', 'message']) expect(byId(id).className, id).toContain('select-text');
    expect(byId('web-qr')).toHaveAttribute('draggable', 'false');
  });
});
