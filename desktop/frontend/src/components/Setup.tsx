import { RefreshCw, Speaker, Wifi, QrCode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { NativeSelect } from '@/components/ui/native-select';
import { cn } from '@/lib/utils';
import type { MessageKey } from '@/i18n';
import type { useDashboard } from '@/useDashboard';
import { HotspotButton } from './Hotspot';
import { OutputOptions } from './Panels';

type Dashboard = ReturnType<typeof useDashboard>;

const STEPS: { title: MessageKey; help: MessageKey; icon: typeof Speaker }[] = [
  { title: 'setupSpeakerTitle', help: 'setupSpeakerHelp', icon: Speaker },
  { title: 'setupWifiTitle', help: 'setupWifiHelp', icon: Wifi },
  { title: 'setupConnectTitle', help: 'setupConnectHelp', icon: QrCode },
];

/** First-run setup guide (0.8.1): choose the speaker, Wi-Fi for the phones (the built-in Wi-Fi
 *  when the router is far), then the QR to scan. Skip or Start singing closes it for good; Desktop
 *  settings > Setup guide opens it again. */
export function SetupDialog({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const step = m.setupStep;
  const { title, help, icon: Icon } = STEPS[step];
  const status = m.status;
  const hasQr = Boolean(m.running && status.webQrSvg && status.webUrl);
  const addresses = (status.addresses || []).join(' / ');
  return (
    <Dialog open={m.setupOpen} onOpenChange={(open) => { if (!open) d.closeSetup(); }}>
      <DialogContent
        id="setup-dialog"
        showCloseButton={false}
        className="flex max-h-(--dialog-max-h) w-[min(480px,calc(100vw-2rem))] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
      >
        <div className="flex min-w-0 items-center justify-between gap-3 border-b px-4 py-3" data-slot="dialog-header">
          <div className="min-w-0">
            <DialogTitle className="truncate text-base leading-tight">{t('setupTitle')}</DialogTitle>
            <DialogDescription id="setup-step" className="text-xs">{t('setupStepOf', { step: step + 1, steps: STEPS.length })}</DialogDescription>
          </div>
          <Button id="setup-skip" variant="ghost" size="sm" className="shrink-0 text-muted-foreground" onClick={() => d.closeSetup()}>{t('setupSkip')}</Button>
        </div>
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto px-4 py-4" data-slot="dialog-body">
          <ol className="flex gap-1.5" aria-hidden="true">
            {STEPS.map((_, index) => (
              <li key={index} className={cn('h-1 flex-1 rounded-full bg-muted', index <= step && 'bg-live')} />
            ))}
          </ol>
          <h2 id="setup-title" className="flex items-center gap-2 text-base font-semibold" data-step={step}>
            <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            {t(title)}
          </h2>
          <p id="setup-help" className="text-sm leading-relaxed text-muted-foreground">{t(help)}</p>
          {step === 0 && (
            <div className="flex min-w-0 items-center gap-2">
              <label htmlFor="setup-output" className="sr-only">{t('outputLabel')}</label>
              <div className="min-w-0 flex-1 [&>[data-slot=native-select-wrapper]]:w-full">
                <NativeSelect id="setup-output" size="sm" value={m.selectedOutput} disabled={m.busy || m.loadingOutputs}
                  onChange={(event) => void d.selectOutput(event.target.value)}>
                  <OutputOptions d={d} />
                </NativeSelect>
              </div>
              <Button id="setup-refresh" variant="outline" size="sm" disabled={m.busy || m.loadingOutputs} onClick={() => void d.refreshOutputs()}>
                <RefreshCw />
                {t('refreshOutputs')}
              </Button>
            </div>
          )}
          {step === 1 && (
            <div className="flex min-w-0 flex-col gap-2">
              <HotspotButton d={d} />
              <p className="text-xs text-muted-foreground">
                {t('addresses')}: <span id="setup-addresses" dir={addresses ? 'ltr' : undefined} className="font-mono select-text">{addresses || t('addressesEmpty')}</span>
              </p>
            </div>
          )}
          {step === 2 && (
            <div className="grid place-items-center">
              {hasQr ? (
                <img id="setup-qr" alt="QR" draggable={false} className="size-44 rounded-md bg-white object-contain p-1.5"
                  src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(status.webQrSvg!)}`} />
              ) : (
                <div id="setup-qr-placeholder" className="grid size-44 place-items-center rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground">
                  {t(m.running ? 'webPreparing' : 'webOff')}
                </div>
              )}
            </div>
          )}
        </div>
        <div className="flex min-w-0 items-center justify-between gap-2 border-t px-4 py-3">
          <Button id="setup-back" variant="outline" size="sm" disabled={step === 0} onClick={() => d.setSetupStep(step - 1)}>{t('setupBack')}</Button>
          {step < STEPS.length - 1
            ? <Button id="setup-next" size="sm" onClick={() => d.setSetupStep(step + 1)}>{t('setupNext')}</Button>
            : <Button id="setup-done" size="sm" onClick={() => d.closeSetup()}>{t('setupDone')}</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
