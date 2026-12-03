import { Eye, EyeOff, Lightbulb, ShieldAlert, Wifi } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { translateError, type MessageKey } from '@/i18n';
import { cn } from '@/lib/utils';
import { PASSWORD_MAX, validPassword, validSsid, type Hotspot, type HotspotBand } from '@/tauri';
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

/** Row in the connect card: opens the built-in Wi-Fi dialog and shows its state (the dialog has the details). */
export function HotspotButton({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const h = m.hotspot;
  const state = tone(h, m.hotspotBusy, d.hotspotErrorCode());
  const text = hotspotStateText(d, h, m.hotspotBusy);
  return (
    <Button
      id="hotspot-open"
      variant="outline"
      size="sm"
      className={cn('w-full min-w-0 justify-start gap-1.5', state === 'live' && 'border-live/40')}
      aria-haspopup="dialog"
      title={`${t('hotspotTitle')}: ${text}`}
      onClick={() => d.setHotspotOpen(true)}
    >
      <Wifi className={cn(state === 'live' && 'text-live')} />
      <span className="min-w-0 flex-1 truncate text-start">{t('hotspotTitle')}</span>
      <span id="hotspot-row-state" data-state={state} className="flex min-w-0 shrink items-center gap-1 text-[11px] font-normal text-muted-foreground">
        <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full bg-muted-foreground/60', state === 'live' && 'bg-live', state === 'error' && 'bg-danger', state === 'busy' && 'animate-pulse bg-warn')} />
        <span className="min-w-0 truncate">{text}</span>
      </span>
    </Button>
  );
}

const bands: { band: HotspotBand; id: string; label: string }[] = [
  { band: '5ghz', id: 'hotspot-band-5', label: '5 GHz' },
  { band: '2.4ghz', id: 'hotspot-band-24', label: '2.4 GHz' },
];
/** Errors not about the network itself: no point in offering the other mode. */
const settingErrors = ['WIFI_OFF', 'HOTSPOT_INVALID', 'HOTSPOT_STOPPED'];

/** The other mode to offer after a failed start: the Mobile hotspot after Wi-Fi Direct did not come
 * up (when this PC's internet can be shared), Wi-Fi Direct after the Mobile hotspot failed. */
function fallback(h: Hotspot, errorCode: string): { id: string; key: MessageKey; mode: 'local' | 'internet' } | null {
  const code = errorCode.split('|')[0];
  if (!errorCode || settingErrors.includes(code)) return null;
  if (errorCode === 'HOTSPOT_UNSUPPORTED|wifi-direct') return h.autoMode === 'internet' ? { id: 'hotspot-use-hotspot', key: 'hotspotUseMobile', mode: 'internet' } : null;
  if (code === 'NO_INTERNET_PROFILE' || h.mode === 'internet') return { id: 'hotspot-use-local', key: 'hotspotUseLocal', mode: 'local' };
  return null;
}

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
  const errorAction = fallback(h, errorCode);
  const state = tone(h, m.hotspotBusy, errorCode);
  // The mode of the running (or failed) start, else the one the next start uses.
  const mode = (on || busy || h.state === 'error') && h.mode ? h.mode : h.autoMode;
  const bandNote: MessageKey | null = mode === 'local' ? 'hotspotBandAuto'
    : on && h.band === '5ghz' && h.activeBand !== null && h.activeBand !== '5ghz' ? 'hotspotBandFallback' : null;
  const status = on && h.address ? `${hotspotStateText(d, h, false)} · ${t('hotspotAddress', { address: h.address })}` : hotspotStateText(d, h, m.hotspotBusy);
  return (
    <Dialog open={m.hotspotOpen} onOpenChange={(open) => d.setHotspotOpen(open)}>
      <DialogContent
        id="hotspot-dialog"
        showCloseButton={false}
        className="flex max-h-(--dialog-max-h) w-[min(660px,calc(100vw-2rem))] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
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
                  dir="auto"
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
                    dir="ltr"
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
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <span id="hotspot-band-label" className="text-sm font-medium">{t('hotspotBand')}</span>
                  <div id="hotspot-band" role="radiogroup" aria-labelledby="hotspot-band-label" className="flex shrink-0 gap-1.5">
                    {bands.map(({ band, id, label }) => (
                      <Button
                        key={band}
                        id={id}
                        type="button"
                        role="radio"
                        size="xs"
                        variant={form.band === band ? 'default' : 'outline'}
                        aria-checked={form.band === band}
                        dir="ltr"
                        disabled={locked}
                        onClick={() => d.setHotspotField('band', band)}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                </div>
                <p id="hotspot-band-help" className="text-[11px] leading-snug text-muted-foreground">{t('hotspotBandHelp')}</p>
                {bandNote && <p id="hotspot-band-note" data-note={bandNote} className={cn('text-[11px] leading-snug', bandNote === 'hotspotBandFallback' ? 'text-warn' : 'text-muted-foreground')}>{t(bandNote)}</p>}
              </div>
              {locked && <p id="hotspot-locked" className="text-[11px] leading-snug text-muted-foreground">{t('hotspotEditLocked')}</p>}
              {h.internet === 'wifi' && (
                <p id="hotspot-wifi-tip" className="flex gap-1.5 text-[11px] leading-snug text-muted-foreground">
                  <Lightbulb className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                  {t('hotspotWifiTip')}
                </p>
              )}
              {error && (
                <div id="hotspot-error" role="alert" data-code={errorCode.split('|')[0]} className="flex min-w-0 flex-col items-start gap-1.5 rounded-md border border-danger/40 bg-danger/10 px-2.5 py-1.5">
                  <p className="text-xs leading-snug break-words text-danger">{error}</p>
                  {errorAction && !busy && (
                    <Button id={errorAction.id} type="button" size="xs" variant="outline" onClick={() => void d.startHotspotAs(errorAction.mode)}>{t(errorAction.key)}</Button>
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
                  draggable={false}
                  className="size-[176px] rounded-md bg-white object-contain p-1.5"
                />
              ) : (
                <div id="hotspot-qr-placeholder" className="grid size-[176px] place-items-center rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground">
                  {t('hotspotQrOff')}
                </div>
              )}
              <p className="text-center text-[11px] leading-snug text-muted-foreground">{t('hotspotQrHint')}</p>
              <div id="hotspot-mode" data-mode={mode} className="flex w-full min-w-0 flex-col gap-0.5 rounded-md border px-2.5 py-1.5">
                <p className="text-xs leading-snug"><span className="text-muted-foreground">{t('hotspotModeLabel')}: </span><span className="font-medium">{t(mode === 'internet' ? 'hotspotModeHotspot' : 'hotspotModeDirect')}</span></p>
                <p id="hotspot-mode-help" className="text-[11px] leading-snug text-muted-foreground">{t(mode === 'internet' ? 'hotspotModeHotspotHelp' : 'hotspotModeDirectHelp')}</p>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
