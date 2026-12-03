import { CircleArrowUp, Download, ExternalLink, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { intlLocale, translateError } from '@/i18n';
import { cn } from '@/lib/utils';
import type { useDashboard } from '@/useDashboard';

type Dashboard = ReturnType<typeof useDashboard>;

function megabytes(bytes: number, language: string) {
  const format = new Intl.NumberFormat(intlLocale(language), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${format.format(bytes / 1048576)} MB`;
}

/** "Downloading update… 42% · 4.2 MB of 10.0 MB", or "Installing…". */
export function updateProgressText(d: Dashboard): string {
  const { t, model: m } = d;
  const u = m.update;
  if (u.phase === 'installing') return t('updateInstalling');
  const percent = d.updatePercent();
  const downloaded = megabytes(u.downloaded, d.language);
  if (percent === null) return t('updateDownloadingSize', { downloaded });
  return `${t('updateDownloading', { percent })} · ${t('updateDownloadedOf', { downloaded, total: megabytes(u.total ?? 0, d.language) })}`;
}

function ProgressBar({ d, className }: { d: Dashboard; className?: string }) {
  const percent = d.model.update.phase === 'installing' ? 100 : d.updatePercent();
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent ?? undefined}
      data-slot="update-progress"
      className={cn('h-1.5 overflow-hidden rounded-full bg-secondary', className)}
    >
      <div className={cn('h-full rounded-full bg-live transition-[width]', percent === null && 'w-1/3 animate-pulse')} style={percent === null ? undefined : { width: `${percent}%` }} />
    </div>
  );
}

/** Compact notice in the footer status bar (the dashboard keeps its size); details and the
 * restart warning are in the dialog. */
export function UpdateBanner({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const u = m.update;
  const info = u.info;
  if (!info) return null;
  const busy = u.phase === 'downloading' || u.phase === 'installing';
  const failed = u.phase === 'error' && u.failed === 'install';
  const title = failed ? t('updateFailed') : t('updateBannerTitle', { version: info.version });
  const detail = busy ? updateProgressText(d) : '';
  return (
    <section
      id="update-banner"
      data-slot="update-banner"
      data-phase={u.phase}
      aria-live="polite"
      className={cn(
        'flex h-6 min-w-0 flex-1 items-center gap-1.5 rounded-md border ps-2 pe-0.5 text-xs whitespace-nowrap text-foreground',
        failed ? 'border-danger/50 bg-danger/10' : 'border-live/40 bg-live/10',
      )}
    >
      <CircleArrowUp className={cn('size-3.5 shrink-0', failed ? 'text-danger' : 'text-live')} aria-hidden="true" />
      <p className="min-w-0 flex-1 truncate" title={detail ? `${title} · ${detail}` : title}>
        <strong className="font-semibold">{title}</strong>
        {detail && <span id="update-banner-progress" className="ms-2 text-muted-foreground">{detail}</span>}
      </p>
      {busy && <ProgressBar d={d} className="w-20 shrink-0 narrow:w-14" />}
      {busy ? (
        <Button id="update-details" variant="ghost" size="xs" className="h-5" onClick={() => d.setUpdateDialogOpen(true)}>{t('updateDetails')}</Button>
      ) : (
        <>
          {info.portable && !failed ? (
            <Button id="update-now" size="xs" className="h-5" onClick={() => void d.installUpdate()}><ExternalLink />{t('updateDownloadButton')}</Button>
          ) : (
            <Button id="update-now" size="xs" className="h-5" onClick={() => d.setUpdateDialogOpen(true)}>
              {failed ? <RefreshCw /> : <Download />}
              {failed ? t('updateRetry') : t('updateButton')}
            </Button>
          )}
          <Button id="update-later" variant="ghost" size="xs" className="h-5" onClick={() => d.dismissUpdate()}>{t('updateLater')}</Button>
        </>
      )}
    </section>
  );
}

export function UpdateDialog({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const u = m.update;
  const info = u.info;
  if (!info) return null;
  const busy = u.phase === 'downloading' || u.phase === 'installing';
  const failed = u.phase === 'error' && u.failed === 'install';
  return (
    <Dialog open={u.dialogOpen} onOpenChange={(open) => d.setUpdateDialogOpen(open)}>
      <DialogContent showCloseButton={false} className="flex max-h-(--dialog-max-h) w-[min(560px,calc(100vw-2rem))] max-w-none flex-col gap-3 sm:max-w-none" data-slot="update-dialog">
        <DialogHeader className="gap-1">
          <DialogTitle>{t('updateDialogTitle')}</DialogTitle>
          <DialogDescription id="update-versions">
            {t('updateVersions', { current: info.currentVersion || m.appVersion || '?', version: info.version })}
            {info.date ? ` · ${info.date}` : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-col gap-1">
          <h3 className="text-xs font-semibold text-muted-foreground">{t('updateNotesTitle')}</h3>
          {/* Text only: release notes are never rendered as HTML. */}
          <p id="update-notes" dir="auto" className="max-h-44 min-h-0 overflow-y-auto rounded-lg border bg-secondary/40 px-3 py-2 text-sm leading-relaxed break-words whitespace-pre-line short:max-h-32">
            {info.notes || t('updateNotesEmpty')}
          </p>
        </div>
        {info.portable ? (
          <p id="update-portable" className="rounded-lg border bg-secondary/40 px-3 py-2 text-sm">{t('updatePortable')}</p>
        ) : (
          <p id="update-warning" className="rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">{t('updateWarning')}</p>
        )}
        {busy && (
          <div className="flex flex-col gap-1.5">
            <ProgressBar d={d} />
            <p id="update-progress-text" className="text-xs text-muted-foreground" aria-live="polite">{updateProgressText(d)}</p>
          </div>
        )}
        {failed && <p id="update-error" role="alert" className="text-xs break-words text-danger">{translateError(d.language, u.error)}</p>}
        <DialogFooter>
          <Button id="update-close" variant="outline" onClick={() => d.setUpdateDialogOpen(false)}>{t('close')}</Button>
          <Button id="update-install" disabled={busy} onClick={() => void d.installUpdate()}>
            {info.portable ? <ExternalLink /> : failed ? <RefreshCw /> : <Download />}
            {info.portable ? t('updateOpenPage') : failed ? t('updateRetry') : t('updateInstall')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Update status and the manual "Check for updates" button in About & help. */
export function UpdateAbout({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const u = m.update;
  const checkFailed = u.phase === 'error' && u.failed === 'check';
  let text = '';
  if (u.phase === 'checking') text = t('updateChecking');
  else if (u.phase === 'upToDate') text = t('updateUpToDate', { version: m.appVersion || '?' });
  else if (u.phase === 'downloading' || u.phase === 'installing') text = updateProgressText(d);
  else if (u.phase === 'error') text = translateError(d.language, u.error);
  else if (u.info) text = t('updateBannerTitle', { version: u.info.version });
  const busy = u.phase === 'checking' || u.phase === 'downloading' || u.phase === 'installing';
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-lg border px-3 py-2" data-slot="update-about">
      <p id="update-status" role="status" className={cn('min-w-0 flex-1 text-xs break-words', u.phase === 'error' ? 'text-danger' : u.info ? 'text-live' : 'text-muted-foreground')}>
        {text || t('aboutVersion', { version: m.appVersion || '?' })}
      </p>
      {u.info && !checkFailed && u.phase !== 'checking' && (
        <Button id="update-show" size="sm" onClick={() => d.setUpdateDialogOpen(true)}>{t('updateShow')}</Button>
      )}
      <Button id="update-check" variant="outline" size="sm" disabled={busy} onClick={() => void d.checkUpdate()}>
        <RefreshCw className={cn(u.phase === 'checking' && 'animate-spin')} />
        {checkFailed ? t('updateRetry') : t('updateCheck')}
      </Button>
    </div>
  );
}
