import { Eye, EyeOff, ShieldAlert, TriangleAlert, Wifi } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { translateError, type MessageKey } from '@/i18n';
import { cn } from '@/lib/utils';
import { PASSWORD_MAX, validPassword, validSsid, type Hotspot } from '@/tauri';
import type { useDashboard } from '@/useDashboard';
import { LabeledSwitch } from './LabeledSwitch';

type Dashboard = ReturnType<typeof useDashboard>;

/** Short state of the built-in Wi-Fi: Off, Starting…, On (· N devices) or Error. */
export function hotspotStateText(d: Dashboard, h: Hotspot, busy: boolean): string {
  const { t } = d;
  if (busy || h.state === 'starting') return t('hotspotStarting');
  if (h.state === 'on') {
    if (h.clients === null) return t('hotspotOn');
    return h.maxClients ? t('hotspotOnClientsMax', { count: h.clients, max: h.maxClients }) : t('hotspotOnClients', { count: h.clients });
  }
  if (h.state === 'error' || d.model.hotspotError) return t('hotspotStateError');
  return t('switchOff');
}
function tone(h: Hotspot, busy: boolean, error: string) {
  if (h.state === 'on') return 'live';
  if (busy || h.state === 'starting') return 'busy';
  return error ? 'error' : 'off';
}

/** Row in Desktop settings: opens the built-in Wi-Fi dialog and shows its state. */
export function HotspotButton({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const h = m.hotspot;
  const state = tone(h, m.hotspotBusy, d.hotspotErrorCode());
  const text = hotspotStateText(d, h, m.hotspotBusy);
  // Half of the settings card's last row (beside Remembered devices): the state is a dot, spelled out
  // for screen readers and in the tooltip; the dialog shows it in full.
  return (
    <Button
      id="hotspot-open"
      variant="outline"
      size="xs"
      className={cn('w-full min-w-0 justify-start gap-1.5 text-[11px]', state === 'live' && 'border-live/40')}
      aria-haspopup="dialog"
      title={`${t('hotspotTitle')}: ${text}`}
      onClick={() => d.setHotspotOpen(true)}
    >
      <Wifi className={cn(state === 'live' && 'text-live')} />
      <span className="min-w-0 flex-1 truncate text-left">{t('hotspotTitle')}</span>
      <span id="hotspot-row-state" data-state={state} className="flex shrink-0 items-center">
        <span aria-hidden="true" className={cn('size-2 rounded-full bg-muted-foreground/60', state === 'live' && 'bg-live', state === 'error' && 'bg-danger', state === 'busy' && 'animate-pulse bg-warn')} />
        <span className="sr-only">{text}</span>
      </span>
    </Button>
  );
}

const errorHint: Record<string, MessageKey> = { NO_INTERNET_PROFILE: 'hotspotUseLocal' };

export function HotspotDialog({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const h = m.hotspot;
  const form = d.hotspotForm();
  const busy = m.hotspotBusy || h.state === 'starting';
  const on = h.state === 'on';
  const locked = on || busy;
  const ssidOk = validSsid(form.ssid);
  const passwordOk = validPassword(form.password);
  const errorCode = d.hotspotErrorCode();
  const error = errorCode ? translateError(d.language, errorCode) : '';
  const errorAction = errorHint[errorCode.split('|')[0]];
  const state = tone(h, m.hotspotBusy, errorCode);
  const wifiWarning = form.shareInternet && h.internet === 'wifi';
  const status = on && h.address ? `${hotspotStateText(d, h, false)} · ${t('hotspotAddress', { address: h.address })}` : hotspotStateText(d, h, m.hotspotBusy);
  return (
    <Dialog open={m.hotspotOpen} onOpenChange={(open) => d.setHotspotOpen(open)}>
      <DialogContent
        id="hotspot-dialog"
        showCloseButton={false}
        className="flex max-h-[calc(100vh-2rem)] w-[min(660px,calc(100vw-2rem))] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
      >
        <div className="flex min-w-0 items-center justify-between gap-3 border-b px-4 py-3" data-slot="dialog-header">
          <div className="flex min-w-0 items-center gap-2.5">
            <Wifi className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0">
              <DialogTitle className="truncate text-base leading-tight">{t('hotspotTitle')}</DialogTitle>
              <DialogDescription className="text-xs leading-snug">{t('hotspotHelp')}</DialogDescription>
            </div>
          </div>
          <Button id="hotspot-close" variant="outline" size="sm" onClick={() => d.setHotspotOpen(false)}>{t('close')}</Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto" data-slot="dialog-body">
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_176px] gap-4 px-4 py-3">
            <div className="flex min-w-0 flex-col gap-2.5">
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
                <LabeledSwitch
                  id="hotspot-switch"
                  label={t('hotspotTitle')}
                  checked={on || busy}
                  onChange={() => void d.toggleHotspot()}
                  disabled={m.hotspotBusy || (!locked && !(ssidOk && passwordOk))}
                  busy={busy}
                  onText={t('switchOn')}
                  offText={t('switchOff')}
                />
                <p id="hotspot-status" role="status" aria-live="polite" data-state={state} className={cn('min-w-0 flex-1 basis-40 text-xs leading-snug text-muted-foreground', state === 'live' && 'text-live', state === 'error' && 'text-danger')}>
                  {status}
                </p>
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <label htmlFor="hotspot-ssid" className="text-sm font-medium">{t('hotspotSsid')}</label>
                <Input
                  id="hotspot-ssid"
                  value={form.ssid}
                  disabled={locked}
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={!ssidOk || undefined}
                  onChange={(event) => d.setHotspotField('ssid', event.target.value)}
                />
                {!ssidOk && <p id="hotspot-ssid-error" className="text-[11px] leading-snug text-danger">{t('hotspotSsidInvalid')}</p>}
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <label htmlFor="hotspot-password" className="text-sm font-medium">{t('hotspotPassword')}</label>
                <div className="flex min-w-0 items-center gap-1.5">
                  <Input
                    id="hotspot-password"
                    type={m.hotspotReveal ? 'text' : 'password'}
                    value={form.password}
                    maxLength={PASSWORD_MAX}
                    disabled={locked}
                    autoComplete="off"
                    spellCheck={false}
                    className="font-mono"
                    aria-invalid={!passwordOk || undefined}
                    onChange={(event) => d.setHotspotField('password', event.target.value)}
                  />
                  <Button
                    id="hotspot-reveal"
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    className="shrink-0"
                    aria-pressed={m.hotspotReveal}
                    aria-label={t(m.hotspotReveal ? 'hotspotHidePassword' : 'hotspotShowPassword')}
                    title={t(m.hotspotReveal ? 'hotspotHidePassword' : 'hotspotShowPassword')}
                    onClick={() => d.toggleHotspotReveal()}
                  >
                    {m.hotspotReveal ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
                {!passwordOk && <p id="hotspot-password-error" className="text-[11px] leading-snug text-danger">{t('hotspotPasswordInvalid')}</p>}
              </div>
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <label htmlFor="hotspot-share" className="min-w-0 cursor-pointer text-sm font-medium">{t('hotspotShare')}</label>
                  <Switch id="hotspot-share" checked={form.shareInternet} disabled={locked} onCheckedChange={(value) => d.setHotspotField('shareInternet', value)} className="data-[state=checked]:bg-live" />
                </div>
                <p id="hotspot-share-help" className="text-[11px] leading-snug text-muted-foreground">{t(form.shareInternet ? 'hotspotShareOnHelp' : 'hotspotShareOffHelp')}</p>
              </div>
              {locked && <p id="hotspot-locked" className="text-[11px] leading-snug text-muted-foreground">{t('hotspotEditLocked')}</p>}
              {wifiWarning && (
                <p id="hotspot-wifi-warning" role="status" className="flex gap-1.5 rounded-md border border-warn/40 bg-warn/10 px-2.5 py-1.5 text-xs leading-snug text-warn">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  {t('hotspotWifiWarning')}
                </p>
              )}
              {error && (
                <div id="hotspot-error" role="alert" data-code={errorCode.split('|')[0]} className="flex min-w-0 flex-col items-start gap-1.5 rounded-md border border-danger/40 bg-danger/10 px-2.5 py-1.5">
                  <p className="text-xs leading-snug break-words text-danger">{error}</p>
                  {errorAction && !busy && (
                    <Button id="hotspot-use-local" type="button" size="xs" variant="outline" onClick={() => void d.startHotspotWithoutInternet()}>{t(errorAction)}</Button>
                  )}
                </div>
              )}
              {on && h.publicNetwork && (
                <div id="hotspot-firewall" role="status" className="flex min-w-0 flex-col items-start gap-1.5 rounded-md border border-warn/40 bg-warn/10 px-2.5 py-1.5">
                  <p className="flex gap-1.5 text-xs leading-snug text-warn">
                    <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    {t('hotspotFirewall')}
                  </p>
                  <Button id="hotspot-firewall-open" type="button" size="xs" variant="outline" onClick={() => void d.openFirewallSettings()}>{t('hotspotFirewallOpen')}</Button>
                </div>
              )}
            </div>
            <div className="flex min-w-0 flex-col items-center gap-2" data-slot="hotspot-qr">
              {on && h.wifiQrSvg ? (
                <img
                  id="hotspot-qr"
                  alt="Wi-Fi QR"
                  data-qr={h.wifiQr}
                  src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(h.wifiQrSvg)}`}
                  className="size-[176px] rounded-md bg-white object-contain p-1.5"
                />
              ) : (
                <div id="hotspot-qr-placeholder" className="grid size-[176px] place-items-center rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground">
                  {t('hotspotQrOff')}
                </div>
              )}
              <p className="text-center text-[11px] leading-snug text-muted-foreground">{t('hotspotQrHint')}</p>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
