import { Copy, History, Info, Languages, Laptop, RefreshCw, Settings, Wand2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { intlLocale, languageNames, languages, translateError, type MessageKey } from '@/i18n';
import { MUSIC_QUALITIES, TRANSPORT_MODES, type MusicQuality, type TransportMode } from '@/tauri';
import { Segmented } from './ChannelSettings';
import { cn } from '@/lib/utils';
import type { useDashboard } from '@/useDashboard';
import { HotspotButton } from './Hotspot';
import { LabeledSwitch } from './LabeledSwitch';
import { Logo } from './Logo';
import { UpdateBanner } from './Update';

type Dashboard = ReturnType<typeof useDashboard>;

function uptime(ms = 0) {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map((part) => String(part).padStart(2, '0')).join(':');
}

function StatusBadge({ live, error, id, children }: { live?: boolean; error?: boolean; id?: string; children: React.ReactNode }) {
  return (
    <Badge
      id={id}
      variant="outline"
      data-state={error ? 'error' : live ? 'live' : 'off'}
      className={cn('gap-1.5 text-muted-foreground', live && 'border-live/40 text-live', error && 'border-danger/50 text-danger')}
    >
      <span aria-hidden="true" className={cn('size-1.5 rounded-full bg-muted-foreground', live && 'bg-live', error && 'bg-danger')} />
      {children}
    </Badge>
  );
}

export function Header({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  return (
    // The logo, titles and empty space drag the window like the title bar (double-click maximizes);
    // the language select and the help button stay clickable (Tauri skips interactive elements).
    <header className="flex min-w-0 items-center gap-3" data-slot="app-header" data-tauri-drag-region="deep">
      <Logo className="size-11 short:size-9" />
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-semibold tracking-[0.2em] text-muted-foreground">KARAOKELINK</p>
        <h1 className="truncate text-lg leading-tight font-semibold short:text-base">{t('headline')}</h1>
        <p className="truncate text-xs text-muted-foreground short:hidden">{t('subtitle')}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <label htmlFor="language" className="sr-only">{t('language')}</label>
        <Languages className="size-4 text-muted-foreground" aria-hidden="true" />
        <NativeSelect id="language" size="sm" className="w-40 narrow:w-36" value={m.languageChoice} onChange={(event) => d.setLanguage(event.target.value)}>
          <NativeSelectOption value="system">{t('systemLanguage')}</NativeSelectOption>
          {languages.map((code) => <NativeSelectOption key={code} value={code}>{languageNames[code]}</NativeSelectOption>)}
        </NativeSelect>
        <Button id="settings-open" variant="outline" size="icon-sm" aria-haspopup="dialog" aria-label={t('settingsTitle')} title={t('settingsTitle')} onClick={() => d.setSettingsOpen(true)}>
          <Settings />
        </Button>
        <Button id="help-open" variant="outline" size="sm" aria-haspopup="dialog" onClick={() => d.setHelpOpen(true)}>
          <Info />
          {t('helpButton')}
        </Button>
      </div>
    </header>
  );
}

/** The speaker choices: the system default, every output (unsupported ones disabled) and a saved
 *  one that is missing now. Shared by the host card and the setup guide. */
export function OutputOptions({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  return (
    <>
      <NativeSelectOption value="">{t('defaultOutput')}</NativeSelectOption>
      {m.devices.map((device) => (
        // Windows device names keep their own direction in Arabic ("Speakers (Realtek(R) Audio)").
        <NativeSelectOption key={device.id} value={device.id} disabled={!device.supported} dir="auto">
          {device.supported ? device.name : `${device.name} (${t('outputUnsupportedSuffix')})`}
        </NativeSelectOption>
      ))}
      {m.selectedOutput && !m.devices.some((device) => device.id === m.selectedOutput) && (
        <NativeSelectOption value={m.selectedOutput} disabled>
          {t('outputMissing', { name: m.selectedOutput.slice(m.selectedOutput.indexOf(':') + 1) })}
        </NativeSelectOption>
      )}
    </>
  );
}

export function HostCard({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const notice = d.notificationText();
  const status = m.status;
  const statusText = m.startupError !== null ? t('statusError') : t(m.running ? 'statusLive' : 'statusOff');
  const outputName = status.output || t('defaultOutput');
  return (
    <Card className="shrink-0 gap-2 px-3.5 py-3 short:gap-1.5 short:px-3 short:py-2.5" data-section="host">
      <div className="flex min-w-0 items-center justify-between gap-3" data-slot="section-heading">
        <div className="flex min-w-0 items-center gap-2 overflow-hidden">
          <Laptop className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <h2 className="truncate text-base font-semibold short:text-sm">{t('hostTitle')}</h2>
          <StatusBadge id="status" live={m.running && m.startupError === null} error={m.startupError !== null}>{statusText}</StatusBadge>
        </div>
        <LabeledSwitch
          id="host-switch"
          label={t('hostSwitch')}
          checked={m.running}
          onChange={() => void d.toggleHost()}
          disabled={!d.canSwitchHost()}
          busy={m.busy}
          onText={t('switchOn')}
          offText={t('switchOff')}
        />
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <label htmlFor="output-device" className="shrink-0 text-sm text-muted-foreground">{t('outputLabel')}</label>
        <div className="min-w-0 flex-1 [&>[data-slot=native-select-wrapper]]:w-full">
          <NativeSelect
            id="output-device"
            size="sm"
            value={m.selectedOutput}
            disabled={m.busy || m.loadingOutputs}
            onChange={(event) => void d.selectOutput(event.target.value)}
          >
            <OutputOptions d={d} />
          </NativeSelect>
        </div>
        <Button id="refresh-outputs" variant="outline" size="sm" disabled={m.busy || m.loadingOutputs} onClick={() => void d.refreshOutputs()}>
          <RefreshCw />
          {t('refreshOutputs')}
        </Button>
      </div>
      <div className="flex min-w-0 items-baseline gap-4 text-xs text-muted-foreground">
        <span className="flex min-w-0 flex-1 items-baseline gap-1.5" title={outputName}>
          <span className="shrink-0">{t('outputLabel')}:</span>
          <strong id="output" dir="auto" className="truncate font-medium text-foreground">{outputName}</strong>
        </span>
        <span className="flex shrink-0 items-baseline gap-1.5">
          <span>{t('uptime')}</span>
          <strong id="uptime" dir="ltr" className="font-medium text-foreground tabular-nums">{uptime(status.uptimeMs)}</strong>
        </span>
      </div>
      <p className="truncate text-xs text-muted-foreground short:hidden" title={t('outputHint')}>{t('outputHint')}</p>
      <p
        id="message"
        role="status"
        aria-live="polite"
        title={notice.text}
        data-state={notice.error ? 'error' : 'info'}
        className={cn('min-h-4 line-clamp-1 text-xs leading-4 break-words select-text', notice.error ? 'text-danger' : 'text-live')}
      >
        {notice.text}
      </p>
      {status.warning && <p id="warning" role="status" className="line-clamp-1 text-xs text-warn select-text" title={translateError(d.language, status.warning)}>{translateError(d.language, status.warning)}</p>}
    </Card>
  );
}

/** Everything a sender needs to join: the QR and link, the built-in Wi-Fi and the addresses. */
export function ConnectCard({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const status = m.status;
  const addresses = (status.addresses || []).join(' / ');
  const webKey = !m.running ? 'webOff' : status.webState === 'ready' ? 'webReady' : status.webState === 'retrying' ? 'webRetry' : 'webPreparing';
  const hasQr = Boolean(m.running && status.webQrSvg && status.webUrl);
  // The iPhone relay is optional: when it is unreachable show a soft note, never an error state.
  const note = status.webError
    ? translateError(d.language, status.webError)
    : m.running && status.webState === 'ready' && status.webRelay === 'offline' ? t('webRelayOffline') : '';
  return (
    <Card className="min-h-0 flex-1 gap-2 overflow-hidden px-3.5 py-3 short:gap-1.5 short:px-3 short:py-2.5" data-section="web-mic">
      <div className="flex min-w-0 items-center justify-between gap-2" data-slot="section-heading">
        <h2 className="min-w-0 text-base leading-tight font-semibold text-balance break-words short:text-sm">{t('webTitle')}</h2>
        <StatusBadge id="web-status" live={m.running && status.webState === 'ready'}>{t(webKey)}</StatusBadge>
      </div>
      <div className="grid min-h-20 flex-1 place-items-center [container-type:size]" data-slot="qr-frame">
        {hasQr ? (
          <img
            id="web-qr"
            alt="QR"
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(status.webQrSvg!)}`}
            draggable={false}
            className="size-[min(100cqw,100cqh)] rounded-md bg-white object-contain p-1.5"
          />
        ) : (
          <div id="web-placeholder" className="grid size-[min(100cqw,100cqh)] place-items-center rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground">
            {t(webKey)}
          </div>
        )}
      </div>
      <p id="web-hint" className="text-center text-xs leading-tight text-balance">{t('webHint')}</p>
      <Button id="copy-web" variant="secondary" size="sm" className="w-full" disabled={!m.running || !status.webUrl} onClick={() => void d.copyWebLink()}>
        <Copy />
        {t('webCopy')}
      </Button>
      <p className="line-clamp-1 text-[11px] leading-snug text-muted-foreground" title={t('webInternet')}>{t('webInternet')}</p>
      {note && <p id="web-error" role="status" className="line-clamp-2 text-xs leading-snug text-warn select-text" title={note}>{note}</p>}
      <Separator />
      <HotspotButton d={d} />
      <div className="min-w-0" data-slot="connect-addresses">
        <p className="text-[11px] text-muted-foreground">{t('addresses')}</p>
        <p id="addresses" dir={addresses ? 'ltr' : undefined} className="line-clamp-2 font-mono text-xs break-all select-text rtl:text-right" title={addresses}>{addresses || t('addressesEmpty')}</p>
      </div>
    </Card>
  );
}

function SettingRow({ id, label, help, checked, onChange }: { id: string; label: string; help: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <label htmlFor={id} className="min-w-0 cursor-pointer text-sm leading-tight">{label}</label>
        <Switch id={id} checked={checked} onCheckedChange={onChange} className="data-[state=checked]:bg-live" />
      </div>
      <p className="text-[11px] leading-snug text-muted-foreground">{help}</p>
    </div>
  );
}

const transportKeys: Record<TransportMode, { label: MessageKey; help: MessageKey }> = {
  auto: { label: 'transportAuto', help: 'transportAutoHelp' },
  low: { label: 'transportLow', help: 'transportLowHelp' },
  save: { label: 'transportSave', help: 'transportSaveHelp' },
};
const qualityKeys: Record<MusicQuality, MessageKey> = { standard: 'qualityStandard', high: 'qualityHigh' };
/** Audio transport (0.8.3): Auto / Lowest latency / Save Wi-Fi, and the Opus quality of music. */
function TransportSettings({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  return (
    <section className="flex min-w-0 flex-col gap-1.5" data-slot="transport">
      <h3 id="transport-label" className="text-sm leading-tight">{t('transportTitle')}</h3>
      <Segmented id="transport" labelledBy="transport-label" describedBy="transport-help" options={TRANSPORT_MODES} value={m.transport}
        label={(mode) => t(transportKeys[mode].label)} onChoose={(mode) => void d.setTransport(mode, m.musicQuality)} />
      <p id="transport-help" aria-live="polite" className="text-[11px] leading-snug text-muted-foreground">{t(transportKeys[m.transport].help)}</p>
      <h3 id="quality-label" className="pt-1 text-sm leading-tight">{t('qualityTitle')}</h3>
      <Segmented id="quality" labelledBy="quality-label" describedBy="quality-help" options={MUSIC_QUALITIES} value={m.musicQuality} className="grid-cols-2"
        label={(quality) => t(qualityKeys[quality])} onChoose={(quality) => void d.setTransport(m.transport, quality)} />
      <p id="quality-help" className="text-[11px] leading-snug text-muted-foreground">{t('qualityHelp')}</p>
    </section>
  );
}

/** Desktop settings (the gear in the header): low-latency mode and remembered devices. */
export function SettingsDialog({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  return (
    <Dialog open={m.settingsOpen} onOpenChange={(open) => d.setSettingsOpen(open)}>
      <DialogContent
        id="settings-dialog"
        showCloseButton={false}
        className="flex max-h-(--dialog-max-h) w-[min(440px,calc(100vw-2rem))] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
        data-section="settings"
      >
        <div className="flex min-w-0 items-center justify-between gap-3 border-b px-4 py-3" data-slot="dialog-header">
          <DialogTitle className="truncate text-base leading-tight">{t('settingsTitle')}</DialogTitle>
          <DialogDescription className="sr-only">KaraokeLink</DialogDescription>
          <Button id="settings-close" variant="outline" size="sm" onClick={() => d.setSettingsOpen(false)}>{t('close')}</Button>
        </div>
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto px-4 py-3" data-slot="dialog-body">
          <SettingRow id="low-latency" label={t('lowLatency')} help={t('lowLatencyHelp')} checked={m.lowLatency} onChange={(value) => void d.setLowLatency(value)} />
          <Separator />
          <TransportSettings d={d} />
          <Separator />
          <Button id="remembered-open" variant="outline" size="sm" className="w-full min-w-0 justify-start" aria-haspopup="dialog" title={t('rememberedButton')}
            onClick={() => { d.setSettingsOpen(false); d.setDevicesOpen(true); }}>
            <History />
            <span className="min-w-0 truncate">{t('rememberedButton')}</span>
          </Button>
          <Button id="setup-open" variant="outline" size="sm" className="w-full min-w-0 justify-start" aria-haspopup="dialog" title={t('setupOpen')}
            onClick={() => d.openSetup()}>
            <Wand2 />
            <span className="min-w-0 truncate">{t('setupOpen')}</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function Footer({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const format = new Intl.NumberFormat(intlLocale(d.language));
  const bufferMs = m.status.outputBufferMs || 0;
  return (
    <footer className="flex min-w-0 items-center justify-between gap-3 text-[11px] whitespace-nowrap text-muted-foreground" data-slot="app-footer">
      <span id="packets" className="truncate">{t('packets', { packets: format.format(m.status.packets || 0), dropped: format.format(m.status.dropped || 0) })}</span>
      <span id="output-buffer" className="truncate">{m.running && bufferMs > 0 ? t('outputBuffer', { ms: format.format(Math.round(bufferMs * 10) / 10) }) : ''}</span>
      {/* A found update takes the place of the format line: the dashboard keeps its size. */}
      {d.updateBannerVisible() ? <UpdateBanner d={d} /> : <span dir="ltr" className="truncate narrow:hidden">48 kHz · PCM / WebRTC · LAN</span>}
      <span id="app-version" dir="ltr" className="shrink-0 select-text">{m.appVersion ? `v${m.appVersion}` : ''}</span>
    </footer>
  );
}
