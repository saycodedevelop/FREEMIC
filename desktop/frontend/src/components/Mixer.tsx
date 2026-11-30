import { Globe, Headphones, Mic, Music, SlidersHorizontal, Smartphone, Timer, Volume2, VolumeX } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { Channel } from '@/tauri';
import type { useDashboard } from '@/useDashboard';
import { channelLabel } from './ChannelSettings';
import { LabeledSwitch } from './LabeledSwitch';

type Dashboard = ReturnType<typeof useDashboard>;

function Meter({ level, muted, className }: { level: number; muted: boolean; className?: string }) {
  return (
    <div
      data-slot="meter"
      role="meter"
      aria-valuemin={0}
      aria-valuemax={1}
      aria-valuenow={level}
      className={cn('h-1.5 w-full shrink-0 overflow-hidden rounded-full bg-muted', className)}
    >
      <div
        className={cn('h-full rounded-full transition-[width] duration-150', muted ? 'bg-warn/60' : 'bg-live')}
        style={{ width: `${Math.round(level * 100)}%` }}
      />
    </div>
  );
}

function ChannelStrip({ d, slot, channel }: { d: Dashboard; slot: number; channel?: Channel }) {
  const { t } = d;
  const name = channelLabel(d, slot, channel);
  if (!channel) {
    return (
      <div
        data-slot="channel"
        data-state="empty"
        id={`channel-${slot}`}
        className="flex min-h-0 min-w-0 flex-col justify-center gap-1.5 overflow-hidden rounded-lg border border-dashed bg-background/30 px-2.5 py-2 short:gap-1 short:py-1.5"
      >
        <div className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-muted-foreground">
          <Mic className="size-3.5 shrink-0 opacity-50" aria-hidden="true" />
          <span className="truncate">{name}</span>
        </div>
        <p className="truncate text-xs text-muted-foreground/80" data-slot="channel-address">{t('waiting')}</p>
        <Meter level={0} muted={false} className="opacity-40" />
      </div>
    );
  }
  const muted = channel.muted || d.model.micMuted;
  const percent = Math.round(channel.gain * 100);
  const KindIcon = channel.kind === 'music' ? Music : Mic;
  const TransportIcon = channel.transport === 'browser' ? Globe : Smartphone;
  const kind = t(channel.kind === 'music' ? 'kindMusic' : 'kindMic');
  const transport = t(channel.transport === 'browser' ? 'transportBrowser' : 'transportAndroid');
  const address = channel.address || transport;
  const buffer = channel.bufferMs > 0 ? t('micBuffer', { ms: channel.bufferMs }) : '';
  const muteLabel = t(channel.muted ? 'unmuteChannel' : 'muteChannel', { number: slot });
  const settingsLabel = t('channelSettingsOpen', { name });
  const latency = d.latencyResult(slot);
  const measured = latency?.state === 'done' && latency.ms !== null ? latency.ms : null;
  const nameTitle = channel.name ? `${t('channel', { number: slot })} · ${channel.name}` : name;
  return (
    <div
      data-slot="channel"
      data-state="connected"
      data-kind={channel.kind}
      data-transport={channel.transport}
      data-muted={channel.muted || undefined}
      id={`channel-${slot}`}
      className={cn(
        'flex min-h-0 min-w-0 flex-col justify-between gap-1 overflow-hidden rounded-lg border bg-secondary/40 px-2.5 py-2 short:py-1.5 narrow:px-2',
        channel.muted ? 'border-warn/50' : 'border-l-2 border-l-live/80',
      )}
    >
      <div className="flex min-w-0 items-center gap-1">
        <KindIcon className="size-3.5 shrink-0 narrow:hidden" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold narrow:text-[13px]" data-slot="channel-name" data-custom={channel.customName || undefined} title={nameTitle}>{name}</span>
        {/* Icon-only transport badge: the channel name gets the room; the word stays for screen readers and as a tooltip. */}
        <Badge variant="outline" className="h-5 shrink-0 px-1 text-muted-foreground" data-slot="channel-transport" data-transport={channel.transport} title={transport}>
          <TransportIcon aria-hidden="true" />
          <span className="sr-only">{transport}</span>
        </Badge>
      </div>
      <div className="flex min-w-0 items-center justify-between gap-1 text-xs narrow:gap-0.5" title={kind}>
        <span className="truncate text-foreground/85" data-slot="channel-kind">{channel.kind === 'music' ? t('kindMusicCard') : kind}</span>
        {channel.stereo && (
          // Narrow windows show an icon: the kind label ("Music & instruments") keeps its full width.
          <span className="flex shrink-0 items-center text-muted-foreground" data-slot="channel-stereo" title={t('channelStereo')}>
            <Headphones className="hidden size-3 narrow:block" aria-hidden="true" />
            <span className="narrow:sr-only">{t('channelStereo')}</span>
          </span>
        )}
        {channel.muted && <span className="shrink-0 font-medium text-warn" data-slot="channel-muted">{t('channelMuted')}</span>}
      </div>
      <p
        className={cn('min-w-0 truncate text-xs text-muted-foreground', channel.address && 'font-mono narrow:text-[11px]')}
        data-slot="channel-address"
        title={buffer ? `${address} · ${t('micBufferTitle', { ms: channel.bufferMs })}` : address}
      >
        {address}
      </p>
      <div className="flex min-w-0 items-center gap-2">
        <Meter level={channel.level} muted={muted} className="min-w-0 flex-1" />
        {buffer && <span className="shrink-0 text-[11px] leading-none text-muted-foreground tabular-nums" data-slot="channel-buffer">{buffer}</span>}
        {measured !== null && (
          <span
            className="flex shrink-0 items-center gap-0.5 text-[11px] leading-none text-live tabular-nums"
            data-slot="channel-latency"
            title={t('latencyCard', { ms: measured })}
            aria-label={t('latencyCard', { ms: measured })}
          >
            <Timer className="size-3" aria-hidden="true" />
            {`${measured} ms`}
          </span>
        )}
      </div>
      <div className="flex min-w-0 items-center gap-1.5 narrow:gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={muteLabel}
              aria-pressed={channel.muted}
              data-slot="channel-mute"
              className={cn('shrink-0 narrow:size-5', channel.muted && 'bg-warn/15 text-warn hover:bg-warn/25 hover:text-warn')}
              onClick={() => void d.toggleChannelMute(slot)}
            >
              {channel.muted ? <VolumeX /> : <Volume2 />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{muteLabel}</TooltipContent>
        </Tooltip>
        <Slider
          min={0}
          max={200}
          step={1}
          value={[percent]}
          onValueChange={([value]) => void d.setChannelGain(slot, value)}
          className="min-w-0 flex-1"
          thumbProps={{ 'aria-label': t('channelGain', { number: slot }), 'aria-valuetext': `${percent}%` }}
          data-slot="channel-gain"
        />
        <output className="w-9 shrink-0 text-right text-xs tabular-nums text-muted-foreground narrow:w-8 narrow:text-[11px]" data-slot="channel-gain-value">{percent}%</output>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={settingsLabel}
              aria-haspopup="dialog"
              data-slot="channel-settings"
              className="shrink-0 text-muted-foreground narrow:size-5"
              onClick={() => d.openChannelSettings(slot)}
            >
              <SlidersHorizontal />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{settingsLabel}</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}

export function MixerCard({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const list = d.channels();
  const slots = Array.from({ length: m.maxMicrophones }, (_, index) => index + 1);
  const rows = Math.max(1, Math.ceil(m.maxMicrophones / 4));
  return (
    <Card className="min-h-0 flex-1 gap-2.5 overflow-hidden px-3.5 py-3 short:gap-2 short:px-3 short:py-2.5" data-section="mixer">
      <div className="flex min-w-0 items-center justify-between gap-3" data-slot="section-heading">
        <div className="flex min-w-0 items-center gap-2 overflow-hidden">
          <h2 className="shrink-0 truncate text-base font-semibold short:text-sm">{t('mixerTitle')}</h2>
          <Badge variant="secondary" id="count" className="tabular-nums">{`${list.length} / ${m.maxMicrophones}`}</Badge>
          {m.micMuted && <Badge id="muted-badge" className="bg-warn/15 text-warn">{t('mutedBadge')}</Badge>}
          <span className="truncate text-xs text-muted-foreground short:hidden narrow:hidden">{t('effectsHint')}</span>
        </div>
        <LabeledSwitch
          id="master-sound"
          label={t('masterSound')}
          checked={!m.micMuted}
          onChange={() => void d.toggleMasterMute()}
          onText={t('switchOn')}
          offText={t('switchOff')}
          tone="warn"
        />
      </div>
      <div
        id="channels"
        className={cn('grid min-h-0 flex-1 grid-cols-4 gap-2 narrow:gap-1.5', m.micMuted && 'opacity-80')}
        style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}
      >
        {slots.map((slot) => <ChannelStrip key={slot} d={d} slot={slot} channel={list.find((channel) => channel.slot === slot)} />)}
      </div>
      <div className="flex min-w-0 shrink-0 items-center gap-3 rounded-lg border bg-background/50 px-3 py-1.5" data-slot="master">
        <label htmlFor="master-gain" className="shrink-0 text-sm font-medium" id="master-gain-label">{t('masterVolume')}</label>
        <Slider
          min={0}
          max={200}
          step={1}
          value={[m.masterGain]}
          onValueChange={([value]) => void d.setMasterGain(value)}
          className="min-w-0 flex-1"
          thumbProps={{ id: 'master-gain', 'aria-labelledby': 'master-gain-label', 'aria-valuetext': `${m.masterGain}%` }}
        />
        <output id="master-gain-value" className="w-11 shrink-0 text-right text-sm font-medium tabular-nums">{m.masterGain}%</output>
      </div>
    </Card>
  );
}
