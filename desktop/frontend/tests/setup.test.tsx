// First-run setup guide (0.8.1): speaker, Wi-Fi for the phones, the QR to scan.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { App } from '@/App';
import { languages, messages, translate } from '@/i18n';
import { installHost } from './host';

const byId = (id: string) => document.getElementById(id) as HTMLElement;

async function boot(saved: Record<string, string>) {
  localStorage.removeItem('karaokelink.setupDone');
  for (const [key, value] of Object.entries(saved)) localStorage.setItem(key, value);
  const user = userEvent.setup();
  const host = installHost();
  render(<App />);
  await waitFor(() => expect(host.commands('host_status').length).toBeGreaterThan(0));
  return { host, user };
}

describe('setup guide', () => {
  test('opens on the very first start and walks through speaker, Wi-Fi and the QR', async () => {
    const { host, user } = await boot({});
    const dialog = await screen.findByRole('dialog', { name: messages.en.setupTitle });
    expect(dialog).toBeInTheDocument();
    expect(byId('setup-step')).toHaveTextContent(translate('en', 'setupStepOf', { step: 1, steps: 3 }));
    expect(byId('setup-title')).toHaveTextContent(messages.en.setupSpeakerTitle);
    expect(byId('setup-back')).toBeDisabled();
    // The speaker list is the host card's: choosing here selects the output.
    await waitFor(() => expect(byId('setup-output').querySelectorAll('option').length).toBeGreaterThan(1));
    const option = byId('setup-output').querySelectorAll('option')[1] as HTMLOptionElement;
    await user.selectOptions(byId('setup-output'), option.value);
    await waitFor(() => expect(host.commands('select_output').length).toBeGreaterThan(0));
    await user.click(byId('setup-next'));
    expect(byId('setup-title')).toHaveTextContent(messages.en.setupWifiTitle);
    expect(byId('hotspot-open')).toBeInTheDocument();
    await user.click(byId('setup-next'));
    expect(byId('setup-title')).toHaveTextContent(messages.en.setupConnectTitle);
    // The QR of the scan card (the test PC has none yet: its placeholder).
    expect(byId('setup-qr') ?? byId('setup-qr-placeholder')).toBeInTheDocument();
    await user.click(byId('setup-back'));
    expect(byId('setup-title')).toHaveTextContent(messages.en.setupWifiTitle);
    await user.click(byId('setup-next'));
    await user.click(byId('setup-done'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(localStorage.getItem('karaokelink.setupDone')).toBe('1');
  });

  test('Skip closes it for good; Desktop settings opens it again at the first step', async () => {
    const { user } = await boot({});
    await screen.findByRole('dialog', { name: messages.en.setupTitle });
    await user.click(byId('setup-next'));
    await user.click(byId('setup-skip'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(localStorage.getItem('karaokelink.setupDone')).toBe('1');
    await user.click(byId('settings-open'));
    await user.click(await waitFor(() => { const button = byId('setup-open'); expect(button).not.toBeNull(); return button; }));
    expect(await screen.findByRole('dialog', { name: messages.en.setupTitle })).toBeInTheDocument();
    expect(byId('setup-title')).toHaveTextContent(messages.en.setupSpeakerTitle);
  });

  test('people upgrading from an older version (a saved setting) never see it by itself', async () => {
    await boot({ 'karaokelink.language': 'th' });
    await waitFor(() => expect(byId('host-switch')).not.toHaveAttribute('aria-busy'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(localStorage.getItem('karaokelink.setupDone')).toBe('1');
  });

  test('every language has the guide', () => {
    const keys = ['setupTitle', 'setupStepOf', 'setupSpeakerTitle', 'setupSpeakerHelp', 'setupWifiTitle', 'setupWifiHelp', 'setupConnectTitle',
      'setupConnectHelp', 'setupBack', 'setupNext', 'setupDone', 'setupSkip', 'setupOpen'] as const;
    for (const language of languages) {
      for (const key of keys) expect(messages[language][key].trim(), `${language}/${key}`).not.toBe('');
      expect(messages[language].setupStepOf, language).toMatch(/\{step\}.*\{steps\}|\{steps\}.*\{step\}/);
    }
  });
});
