import { AudioWaveform, CircleAlert, CircleCheck, FolderOpen, Globe, Headphones, Loader2, Mic, MicOff, Music, SlidersHorizontal, Smartphone, Square, Timer, Volume2, VolumeX, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { Channel } from '@/tauri';
import { translateError } from '@/i18n';
import { formatElapsed, type useDashboard } from '@/useDashboard';
import { bufferLabel, canChangeKey, channelLabel, formatKey } from './ChannelSettings';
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
  const KindIcon = channel.kind === 'music' ? Music : channel.mutedBySender ? MicOff : Mic;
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
  const keyText = canChangeKey(channel) && channel.pitch !== 0 ? t('keyCard', { value: formatKey(channel.pitch) }) : '';
  // The PC is notching a howl on this microphone (stays on for a while after it: notches release
  // slowly). Not shown while the channel is muted: nothing of it reaches the speaker then.
  const howling = channel.kind === 'mic' && channel.feedback && channel.feedbackActive > 0 && !channel.muted;
  return (
    <div
      data-slot="channel"
      data-state="connected"
      data-kind={channel.kind}
      data-transport={channel.transport}
      data-muted={channel.muted || undefined}
      data-muted-by={channel.muted ? (channel.mutedBySender ? 'sender' : 'main') : undefined}
      data-feedback={howling || undefined}
      id={`channel-${slot}`}
      className={cn(
        'flex min-h-0 min-w-0 flex-col justify-between gap-1 overflow-hidden rounded-lg border bg-secondary/40 px-2.5 py-2 short:py-1.5 narrow:px-2',
        channel.muted ? 'border-warn/50' : 'border-l-2 border-l-live/80',
      )}
    >
      <div className="flex min-w-0 items-center gap-1">
        <KindIcon className={cn('size-3.5 shrink-0 narrow:hidden', channel.mutedBySender && 'text-warn')} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold narrow:text-[13px]" data-slot="channel-name" data-custom={channel.customName || undefined} title={nameTitle}>{name}</span>
        {/* Icon-only transport badge: the channel name gets the room; the word stays for screen readers and as a tooltip. */}
        <Badge variant="outline" className="h-5 shrink-0 px-1 text-muted-foreground" data-slot="channel-transport" data-transport={channel.transport} title={transport}>
          <TransportIcon aria-hidden="true" />
          <span className="sr-only">{transport}</span>
        </Badge>
      </div>
      <div className="flex min-w-0 items-center justify-between gap-1 text-xs narrow:gap-0.5" title={kind}>
        {/* One shared mute: when the phone muted itself the kind reads "Mic off" (it is a microphone). */}
        <span className={cn('truncate', channel.mutedBySender ? 'font-medium text-warn' : 'text-foreground/85')} data-slot="channel-kind">
          {channel.mutedBySender ? <span data-slot="channel-mic-off">{t('channelMicOff')}</span>
            : howling ? (
              // "Stopping feedback" in an amber pill in place of the kind (the name row shows the mic icon);
              // narrow windows keep the kind and show only the icon, the words stay in the tooltip.
              <span className="inline-flex max-w-full items-center gap-1" data-slot="channel-feedback" title={t('feedbackActive')}>
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-sm bg-warn/15 px-1 text-[11px] leading-4 font-semibold text-warn">
                  <AudioWaveform className="size-3 shrink-0" aria-hidden="true" />
                  <span className="narrow:sr-only">{t('feedbackActive')}</span>
                </span>
                <span className="hidden narrow:inline">{kind}</span>
              </span>
            )
            : channel.kind === 'music' ? t('kindMusicCard') : kind}
        </span>
        {channel.stereo && (
          // Narrow windows show an icon: the kind label ("Music & instruments") keeps its full width.
          <span className="flex shrink-0 items-center text-muted-foreground" data-slot="channel-stereo" title={t('channelStereo')}>
            <Headphones className="hidden size-3 narrow:block" aria-hidden="true" />
            <span className="narrow:sr-only">{t('channelStereo')}</span>
          </span>
        )}
        {/* Muted on this PC ("Muted"); an older phone is muted here only, explained in the tooltip. */}
        {channel.muted && !channel.mutedBySender && (
          <span className="shrink-0 font-medium text-warn" data-slot="channel-muted" data-local={(!channel.synced && channel.kind === 'mic') || undefined}
            title={!channel.synced && channel.kind === 'mic' ? t('channelMutedHere') : undefined}>{t('channelMuted')}</span>
        )}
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
        {buffer && (
          <span
            className={cn('shrink-0 text-[11px] leading-none tabular-nums', channel.bufferMode === 'auto' ? 'text-muted-foreground' : 'text-foreground/80')}
            data-slot="channel-buffer"
            data-mode={channel.bufferMode}
            title={channel.bufferMode === 'auto' ? t('micBufferTitle', { ms: channel.bufferMs }) : `${t('micBufferTitle', { ms: channel.bufferMs })} · ${t('bufferCard', { mode: bufferLabel(d, channel.bufferMode) })}`}
          >
            {buffer}
          </span>
        )}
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
        {keyText && (
          // ♯ / ♭ and the semitones: short enough for the 900 px card; the word is in the tooltip.
          <span
            className="shrink-0 rounded-sm bg-live/15 px-1 text-[11px] leading-4 font-semibold text-live tabular-nums"
            data-slot="channel-key"
            title={keyText}
            aria-label={keyText}
          >
            {`${channel.pitch > 0 ? '♯' : '♭'}${formatKey(channel.pitch)}`}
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

function RecordControls({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const rec = d.recording();
  const recording = rec.state === 'recording';
  if (recording) {
    const time = formatElapsed(rec.seconds);
    return (
      <div className="flex shrink-0 items-center gap-2" data-slot="recording" data-state="recording">
        <span id="record-elapsed" role="timer" aria-label={t('recordElapsed', { time })} title={t('recordElapsed', { time })} className="flex items-center gap-1.5 text-sm font-semibold text-danger tabular-nums">
          <span className="size-2.5 shrink-0 animate-pulse rounded-full bg-danger" aria-hidden="true" />
          {time}
        </span>
        <Button id="record-stop" type="button" size="xs" variant="outline" disabled={m.recordingBusy} onClick={() => void d.stopRecording()}>
          {m.recordingBusy ? <Loader2 className="animate-spin" /> : <Square className="fill-current" />}
          {t('recordStop')}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex shrink-0 items-center" data-slot="recording" data-state="idle">
      <Button
        id="record"
        type="button"
        size="xs"
        variant="outline"
        disabled={!m.running || m.recordingBusy}
        title={m.running ? t('recordTitle') : t('errorHostStopped')}
        onClick={() => void d.startRecording()}
      >
        {m.recordingBusy ? <Loader2 className="animate-spin" /> : <span className="size-2.5 shrink-0 rounded-full bg-danger" aria-hidden="true" />}
        {t('recordStart')}
      </Button>
    </div>
  );
}

/** Result of a take, shown above the master row until closed (saved notices also hide after 30 s). */
function RecordingNotice({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const notice = m.recordingNotice;
  if (!notice) return null;
  const error = notice.kind === 'error';
  const text = error ? translateError(d.language, notice.error) : notice.kind === 'saved' ? t('recordSaved', { file: notice.file }) : t('recordEmpty');
  const saved = error && notice.file ? t('recordSaved', { file: notice.file }) : '';
  const Icon = error ? CircleAlert : CircleCheck;
  return (
    <div
      id="recording-notice"
      role={error ? 'alert' : 'status'}
      data-kind={notice.kind}
      className={cn(
        'absolute right-0 bottom-full z-10 mb-2 flex w-max max-w-full min-w-0 items-center gap-2 rounded-lg border bg-popover px-3 py-2 shadow-lg',
        error ? 'border-danger/50' : 'border-live/50',
      )}
    >
      <Icon className={cn('size-4 shrink-0', error ? 'text-danger' : 'text-live')} aria-hidden="true" />
      <div className="min-w-0 flex-1 text-xs leading-snug">
        <p id="recording-notice-text" className={cn('line-clamp-2 break-words', error ? 'text-danger' : 'text-foreground')} title={text}>{text}</p>
        {saved && <p className="truncate text-muted-foreground" title={saved}>{saved}</p>}
      </div>
      {notice.file && (
        <Button id="recording-open-folder" type="button" size="xs" variant="secondary" className="shrink-0" onClick={() => void d.openRecordingsFolder()}>
          <FolderOpen />
          {t('recordOpenFolder')}
        </Button>
      )}
      <Button id="recording-notice-close" type="button" size="icon-xs" variant="ghost" className="shrink-0 text-muted-foreground" aria-label={t('close')} title={t('close')} onClick={() => d.dismissRecordingNotice()}>
        <X />
      </Button>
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
      <div className="relative shrink-0">
        <RecordingNotice d={d} />
        <div className="flex min-w-0 shrink-0 items-center gap-3 rounded-lg border bg-background/50 px-3 py-1.5 narrow:gap-2" data-slot="master">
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
          <span className="h-5 w-px shrink-0 bg-border" aria-hidden="true" />
          <RecordControls d={d} />
        </div>
      </div>
    </Card>
  );
}
