import { act, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { App } from '@/App';
import { languages, messages, translate, translateError } from '@/i18n';
import { updateTiming } from '@/useDashboard';
import { installHost, type HostOptions } from './host';

const byId = (id: string) => document.getElementById(id) as HTMLElement;
const original = { ...updateTiming };
const MB = 1048576;

beforeEach(() => { updateTiming.startupMs = 60; updateTiming.intervalMs = 60 * 60 * 1000; });
afterEach(() => { Object.assign(updateTiming, original); });

async function boot(language: string, options: HostOptions = {}) {
  localStorage.setItem('karaokelink.language', language);
  const user = userEvent.setup();
  const host = installHost(options);
  render(<App />);
  await waitFor(() => expect(byId('host-switch')).not.toHaveAttribute('aria-busy'));
  return { host, user };
}

describe('automatic update check', () => {
  test('runs once after the startup delay, then every interval, and shows a banner for a newer release', async () => {
    // Long enough that a slow boot (busy machine/CI) cannot pass the startup delay before the first assertion.
    updateTiming.startupMs = 1500;
    updateTiming.intervalMs = 250;
    const { host } = await boot('en', { update: {} });
    expect(host.commands('check_update')).toHaveLength(0);
    expect(document.getElementById('update-banner')).toBeNull();
    await waitFor(() => expect(byId('update-banner')).toBeInTheDocument(), { timeout: 5000 });
    expect(byId('update-banner')).toHaveTextContent(translate('en', 'updateBannerTitle', { version: '1.3.0' }));
    expect(byId('update-now')).toHaveTextContent(messages.en.updateButton);
    await waitFor(() => expect(host.commands('check_update').length).toBeGreaterThanOrEqual(2), { timeout: 4000 });
    // Checking never touches Host.
    expect(host.commands('stop_host')).toHaveLength(0);
    expect(host.commands('install_update')).toHaveLength(0);
  });

  test('an up-to-date or failed automatic check stays silent', async () => {
    const { host, user } = await boot('th');
    await waitFor(() => expect(host.commands('check_update')).toHaveLength(1));
    host.control.checkError = 'UPDATE_CHECK|offline';
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 100)); });
    expect(document.getElementById('update-banner')).toBeNull();
    expect(byId('message')).not.toHaveTextContent(messages.th.errorUpdateCheck.slice(0, 10));
    await user.click(byId('help-open'));
    expect(byId('update-status')).toHaveTextContent(translate('th', 'updateUpToDate', { version: '1.2.3' }));
  });

  test('Later hides the banner for this version; About still offers it', async () => {
    const { user } = await boot('vi', { update: {} });
    await waitFor(() => expect(byId('update-banner')).toBeInTheDocument());
    await user.click(byId('update-later'));
    expect(document.getElementById('update-banner')).toBeNull();
    await user.click(byId('help-open'));
    expect(byId('update-status')).toHaveTextContent(translate('vi', 'updateBannerTitle', { version: '1.3.0' }));
    await user.click(byId('update-show'));
    await waitFor(() => expect(byId('update-versions')).toHaveTextContent(translate('vi', 'updateVersions', { current: '1.2.3', version: '1.3.0' })));
    expect(document.getElementById('help-close')).toBeNull();
  });
});

describe('installing an update', () => {
  test('warns first, then shows download progress, installing, and never stops Host from the dashboard', async () => {
    const { host, user } = await boot('en', { update: {} });
    await waitFor(() => expect(byId('update-banner')).toBeInTheDocument());
    await user.click(byId('update-now'));
    expect(byId('update-warning')).toHaveTextContent(messages.en.updateWarning);
    expect(byId('update-notes').textContent).toBe('- Faster mixer\n- New update banner');
    expect(byId('update-versions')).toHaveTextContent('2026-12-01');
    expect(host.commands('install_update')).toHaveLength(0);
    await user.click(byId('update-install'));
    await waitFor(() => expect(host.control.install).not.toBeNull());
    expect(host.commands('install_update')).toHaveLength(1);
    expect(byId('update-install')).toBeDisabled();
    act(() => host.control.install!.send({ event: 'progress', downloaded: 5 * MB, total: 10 * MB }));
    expect(byId('update-progress-text')).toHaveTextContent('50%');
    expect(byId('update-progress-text')).toHaveTextContent('5.0 MB of 10.0 MB');
    expect(byId('update-banner')).toHaveAttribute('data-phase', 'downloading');
    expect(byId('update-banner-progress')).toHaveTextContent(translate('en', 'updateDownloading', { percent: 50 }));
    act(() => host.control.install!.send({ event: 'progress', downloaded: 3 * MB, total: null }));
    expect(byId('update-progress-text')).toHaveTextContent(translate('en', 'updateDownloadingSize', { downloaded: '3.0 MB' }));
    act(() => host.control.install!.send({ event: 'installing' }));
    expect(byId('update-progress-text')).toHaveTextContent(messages.en.updateInstalling);
    // Closing the dialog keeps the progress in the banner.
    await user.click(byId('update-close'));
    expect(byId('update-banner')).toHaveTextContent(messages.en.updateInstalling);
    expect(document.getElementById('update-later')).toBeNull();
    await act(async () => { host.control.install!.finish(); });
    expect(byId('update-banner')).toHaveAttribute('data-phase', 'installing');
    expect(host.commands('stop_host')).toHaveLength(0);
  });

  test('a failed download is explained and can be retried', async () => {
    const { host, user } = await boot('id', { update: {} });
    await waitFor(() => expect(byId('update-banner')).toBeInTheDocument());
    await user.click(byId('update-now'));
    await user.click(byId('update-install'));
    await waitFor(() => expect(host.control.install).not.toBeNull());
    await act(async () => { host.control.install!.fail('UPDATE_INSTALL|signature mismatch'); });
    await waitFor(() => expect(byId('update-error')).toHaveTextContent(translateError('id', 'UPDATE_INSTALL|signature mismatch')));
    expect(byId('update-banner')).toHaveTextContent(messages.id.updateFailed);
    expect(byId('update-install')).toHaveTextContent(messages.id.updateRetry);
    host.control.install = null;
    await user.click(byId('update-install'));
    await waitFor(() => expect(host.control.install).not.toBeNull());
    expect(host.commands('install_update')).toHaveLength(2);
    expect(document.getElementById('update-error')).toBeNull();
  });

  test('the portable EXE opens the latest release page instead of installing', async () => {
    const { host, user } = await boot('zh-CN', { update: { portable: true } });
    await waitFor(() => expect(byId('update-banner')).toBeInTheDocument());
    expect(byId('update-now')).toHaveTextContent(messages['zh-CN'].updateDownloadButton);
    await user.click(byId('update-now'));
    expect(host.commands('open_link').map((call) => call.args!.key)).toEqual(['latestRelease']);
    await user.click(byId('help-open'));
    await user.click(byId('update-show'));
    expect(byId('update-portable')).toHaveTextContent(messages['zh-CN'].updatePortable);
    expect(document.getElementById('update-warning')).toBeNull();
    expect(byId('update-install')).toHaveTextContent(messages['zh-CN'].updateOpenPage);
    await user.click(byId('update-install'));
    expect(host.commands('open_link').map((call) => call.args!.key)).toEqual(['latestRelease', 'latestRelease']);
    expect(host.commands('install_update')).toHaveLength(0);
  });
});

describe('Check for updates in About & help', () => {
  test('manual check: checking, up to date, friendly error with retry, then available', async () => {
    updateTiming.startupMs = 60 * 60 * 1000;
    const { host, user } = await boot('en');
    await user.click(byId('help-open'));
    expect(byId('update-check')).toHaveTextContent(messages.en.updateCheck);
    await user.click(byId('update-check'));
    await waitFor(() => expect(byId('update-status')).toHaveTextContent(translate('en', 'updateUpToDate', { version: '1.2.3' })));
    host.control.checkError = 'UPDATE_CHECK|error sending request';
    await user.click(byId('update-check'));
    await waitFor(() => expect(byId('update-status')).toHaveTextContent(translateError('en', 'UPDATE_CHECK|error sending request')));
    expect(byId('update-status').textContent).toContain('Check the internet connection');
    expect(byId('update-check')).toHaveTextContent(messages.en.updateRetry);
    host.control.checkError = null;
    host.control.update = {};
    await user.click(byId('update-check'));
    await waitFor(() => expect(byId('update-status')).toHaveTextContent(translate('en', 'updateBannerTitle', { version: '1.3.0' })));
    expect(byId('update-show')).toBeInTheDocument();
    expect(byId('update-banner')).toBeInTheDocument();
    expect(host.commands('check_update')).toHaveLength(3);
  });
});

describe('update strings', () => {
  test('banner, dialog and errors are translated in every language', () => {
    for (const language of languages) {
      const values = messages[language];
      expect(translate(language, 'updateBannerTitle', { version: '9.9.9' }), language).toContain('9.9.9');
      expect(translate(language, 'updateDownloading', { percent: 42 }), language).toContain('42%');
      expect(values.updateWarning, language).toContain('KaraokeLink');
      expect(values.updatePortable, language).toContain('EXE');
      for (const code of ['UPDATE_CHECK', 'UPDATE_INSTALL', 'UPDATE_PORTABLE', 'UPDATE_BUSY']) {
        expect(translateError(language, `${code}|x`), `${language}/${code}`).not.toBe(translate(language, 'errorGeneric', { detail: 'x' }));
      }
    }
  });
});
