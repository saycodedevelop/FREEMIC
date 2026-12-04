import { useEffect, useState, type ReactNode } from 'react';
import { AudioWaveform, Ban, CircleAlert, CircleCheck, DoorOpen, FolderOpen, Globe, Headphones, Hourglass, Loader2, LockOpen, Mic, MicOff, Music, ShieldCheck, SlidersHorizontal, Smartphone, Square, Timer, Unplug, Volume2, VolumeX, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuLabel, ContextMenuSeparator, ContextMenuSub, ContextMenuSubContent, ContextMenuSubTrigger, ContextMenuTrigger, openContextMenu,
} from '@/components/ui/context-menu';
import { Slider } from '@/components/ui/slider';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { BLOCK_SECONDS, type Channel, type Cooldown, type Signal, type SignalCause } from '@/tauri';
import { intlLocale, languageDirection, translateError, type MessageKey } from '@/i18n';
import { formatElapsed, type useDashboard } from '@/useDashboard';
import { bufferLabel, canChangeKey, channelLabel, formatKey } from './ChannelSettings';
import { LabeledSwitch } from './LabeledSwitch';

type Dashboard = ReturnType<typeof useDashboard>;

/** A sender's input at (nearly) full scale: it clips before it reaches this PC. */
export const CLIP_LEVEL = 0.97;
/** The meter stays red this long after the last clip. */
const CLIP_HOLD_MS = 2000;

function Meter({ level, muted, clipping, label, className }: { level: number; muted: boolean; clipping?: boolean; label?: string; className?: string }) {
  return (
    <div
      data-slot="meter"
      data-clipping={clipping || undefined}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={1}
      aria-valuenow={level}
      aria-label={label}
      title={label}
      className={cn('h-1.5 w-full shrink-0 overflow-hidden rounded-full bg-muted', className)}
    >
      {/* A block: it fills from the start side, the right in Arabic. */}
      <div
        className={cn('h-full rounded-full transition-[width] duration-150', muted ? 'bg-warn/60' : clipping ? 'bg-danger' : 'bg-live')}
        style={{ width: `${Math.round(level * 100)}%` }}
      />
    </div>
  );
}
/** A channel's meter, red with "Too loud" from a clip until CLIP_HOLD_MS after the last one. Its own
 *  component: the hook must not follow the channel card's early returns. */
function ClipMeter({ d, channel, muted }: { d: Dashboard; channel: Channel; muted: boolean }) {
  const clipping = useClipping(!channel.muted && !channel.banned && channel.level >= CLIP_LEVEL);
  return <Meter level={channel.level} muted={muted} clipping={clipping} label={clipping ? d.t('tooLoud') : undefined} className="min-w-0 flex-1" />;
}
/** True from a clip until CLIP_HOLD_MS after the last one. */
function useClipping(loud: boolean) {
  const [clipping, setClipping] = useState(false);
  useEffect(() => {
    if (loud) { setClipping(true); return undefined; }
    const timer = setTimeout(() => setClipping(false), CLIP_HOLD_MS);
    return () => clearTimeout(timer);
  }, [loud]);
  return clipping;
}

/** Right-click (or Shift+F10 / the context-menu key) on a connected channel: Disconnect > Now /
 *  Block N s, Ban / Unban and Channel settings. The same actions are in Channel settings. */
function ChannelMenu({ d, slot, channel, children }: { d: Dashboard; slot: number; channel: Channel; children: ReactNode }) {
  const { t } = d;
  const name = channelLabel(d, slot, channel);
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent id={`channel-menu-${slot}`} data-slot="channel-menu" aria-label={t('channelActions', { name })} className="w-60">
        <ContextMenuLabel title={name}>{name}</ContextMenuLabel>
        <ContextMenuSub>
          <ContextMenuSubTrigger data-action="disconnect"><Unplug />{t('disconnect')}</ContextMenuSubTrigger>
          <ContextMenuSubContent data-slot="channel-menu-disconnect" className="min-w-44">
            <ContextMenuItem data-action="disconnect-0" onSelect={() => void d.disconnectChannel(slot, 0)}>{t('disconnectNow')}</ContextMenuItem>
            <ContextMenuSeparator />
            {BLOCK_SECONDS.map((seconds) => (
              <ContextMenuItem key={seconds} data-action={`disconnect-${seconds}`} onSelect={() => void d.disconnectChannel(slot, seconds)}>
                {t('disconnectBlock', { seconds })}
              </ContextMenuItem>
            ))}
          </ContextMenuSubContent>
        </ContextMenuSub>
        {channel.banned ? (
          <ContextMenuItem data-action="unban" onSelect={() => void d.setBanned(channel.deviceId, false, name)}><ShieldCheck />{t('unbanDevice')}</ContextMenuItem>
        ) : (
          <ContextMenuItem data-action="ban" variant="destructive" disabled={!channel.deviceId} onSelect={() => void d.setBanned(channel.deviceId, true, name)}><Ban />{t('banDevice')}</ContextMenuItem>
        )}
        {!channel.deviceId && <p className="max-w-56 px-2 pb-1 text-[11px] leading-snug text-muted-foreground" data-slot="channel-menu-no-device">{t('banNeedsDevice')}</p>}
        <ContextMenuSeparator />
        <ContextMenuItem data-action="settings" onSelect={() => d.openChannelSettings(slot)}><SlidersHorizontal />{t('channelMenuSettings')}</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

/** A free slot whose last sender is blocked for a while: who, how long, and Allow back now (also
 *  on right-click). */
function BlockedStrip({ d, slot, cooldown }: { d: Dashboard; slot: number; cooldown: Cooldown }) {
  const { t } = d;
  const label = d.cooldownLabel(cooldown);
  const blocked = t('cooldownBlocked', { seconds: cooldown.seconds });
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          data-slot="channel"
          data-state="blocked"
          id={`channel-${slot}`}
          onKeyDown={openContextMenu}
          className="flex min-h-0 min-w-0 flex-col justify-center gap-1 overflow-hidden rounded-lg border border-dashed border-warn/40 bg-background/30 px-2.5 py-2 short:py-1.5"
        >
          <div className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-muted-foreground">
            <Hourglass className="size-3.5 shrink-0 text-warn" aria-hidden="true" />
            <span className="truncate" dir="auto" title={label}>{label}</span>
          </div>
          <p role="timer" className="truncate text-xs font-medium text-warn tabular-nums" data-slot="channel-blocked" title={blocked}>{blocked}</p>
          <Button type="button" size="xs" variant="outline" className="h-6 max-w-full min-w-0 self-start px-2" data-action="allow-back" title={t('allowBack')} onClick={() => void d.allowBack(cooldown.id)}>
            <DoorOpen />
            <span className="truncate">{t('allowBack')}</span>
          </Button>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent id={`channel-menu-${slot}`} data-slot="channel-menu" aria-label={t('channelActions', { name: label })} className="w-56">
        <ContextMenuLabel title={label}>{`${label} · ${blocked}`}</ContextMenuLabel>
        <ContextMenuItem data-action="allow-back" onSelect={() => void d.allowBack(cooldown.id)}><DoorOpen />{t('allowBack')}</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

const SIGNAL_LABELS: Record<Signal, MessageKey> = { good: 'signalGood', fair: 'signalFair', poor: 'signalPoor' };
const CAUSE_LABELS: Record<Exclude<SignalCause, ''>, MessageKey> = {
  'wifi-lost': 'signalCauseWifiLost', 'wifi-late': 'signalCauseWifiLate', phone: 'signalCausePhone', 'weak-wifi': 'signalCauseWeakWifi',
};

/** What the signal light says (0.8.5): the light, its main cause with what to do (else the general
 *  advice of a red light), and the counts of the last 10 s on a second line of the tooltip. */
export function signalText(d: Dashboard, channel: Channel): { label: string; title: string } {
  const { t } = d;
  const cause = channel.signalCause;
  const label = cause === ''
    ? t(SIGNAL_LABELS[channel.signal])
    : `${t(channel.signal === 'poor' ? 'signalPoorShort' : 'signalFair')} ${t(CAUSE_LABELS[cause], { rssi: channel.link.rssi ?? -75 })}`;
  const { dropouts, lost, recovered, late, paused } = channel.link;
  const stats = t('signalStats', { dropouts, lost, recovered, late, paused });
  return { label, title: `${label}\n${stats}` };
}

/** Signal light (0.8.4): green, yellow or red from the channel's dropouts in the last 10 s; the
 *  cause, what to do and the counts are in its tooltip (0.8.5). */
function SignalLight({ signal, label, title }: { signal: Signal; label: string; title: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      title={title}
      data-slot="channel-signal"
      data-signal={signal}
      className={cn('size-2 shrink-0 rounded-full', signal === 'poor' ? 'bg-danger' : signal === 'fair' ? 'bg-warn' : 'bg-live')}
    />
  );
}

function ChannelStrip({ d, slot, channel }: { d: Dashboard; slot: number; channel?: Channel }) {
  const { t } = d;
  const name = channelLabel(d, slot, channel);
  const cooldown = channel ? null : d.slotCooldown(slot);
  if (!channel && cooldown) return <BlockedStrip d={d} slot={slot} cooldown={cooldown} />;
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
  const howling = channel.kind === 'mic' && channel.feedback && channel.feedbackActive > 0 && !channel.muted && !channel.banned;
  // A music channel with "Lower under voices" while a microphone is heard, or any music channel
  // while the MC's microphone talks (talk-over, 0.8.8).
  const talkedOver = channel.kind === 'music' && d.talkingOver();
  const ducked = channel.kind === 'music' && ((channel.duck && d.ducking()) || talkedOver) && !channel.muted && !channel.banned;
  return (
    <ChannelMenu d={d} slot={slot} channel={channel}>
    <div
      data-slot="channel"
      data-state="connected"
      data-kind={channel.kind}
      data-transport={channel.transport}
      data-muted={channel.muted || undefined}
      data-muted-by={channel.muted ? (channel.mutedBySender ? 'sender' : 'main') : undefined}
      data-feedback={howling || undefined}
      data-ducked={ducked || undefined}
      data-talkover={channel.talkover || undefined}
      data-banned={channel.banned || undefined}
      id={`channel-${slot}`}
      onKeyDown={openContextMenu}
      className={cn(
        'flex min-h-0 min-w-0 flex-col justify-between gap-1 overflow-hidden rounded-lg border bg-secondary/40 px-2.5 py-2 short:py-1.5 narrow:px-2',
        channel.banned ? 'border-danger/50' : channel.muted ? 'border-warn/50' : 'border-s-2 border-s-live/80',
      )}
    >
      <div className="flex min-w-0 items-center gap-1">
        <KindIcon className={cn('size-3.5 shrink-0 narrow:hidden', channel.mutedBySender && 'text-warn')} aria-hidden="true" />
        {/* The name keeps its own direction, so a long Latin name in Arabic is cut at its end ("Karaoke
            tablet…", not "…living rm"); it stays aligned to the start of the card. */}
        <span dir="auto" className={cn('min-w-0 flex-1 truncate text-sm font-semibold narrow:text-[13px]', languageDirection(d.language) === 'rtl' ? 'text-right' : 'text-left')} data-slot="channel-name" data-custom={channel.customName || undefined} title={nameTitle}>{name}</span>
        <SignalLight signal={channel.signal} {...signalText(d, channel)} />
        {channel.plainAudio && (
          // 0.9.1: this phone's app is older, its sound crosses the Wi-Fi unencrypted. An amber open lock
          // beside the transport icon; the words stay for screen readers and as a tooltip.
          <Badge variant="outline" className="h-5 shrink-0 border-warn/50 px-1 text-warn" data-slot="channel-plain" title={`${t('notEncrypted')}\n${t('notEncryptedHelp')}`}>
            <LockOpen aria-hidden="true" />
            <span className="sr-only">{t('notEncrypted')}</span>
          </Badge>
        )}
        {/* Icon-only transport badge: the channel name gets the room; the word stays for screen readers and as a tooltip. */}
        <Badge variant="outline" className="h-5 shrink-0 px-1 text-muted-foreground" data-slot="channel-transport" data-transport={channel.transport} title={transport}>
          <TransportIcon aria-hidden="true" />
          <span className="sr-only">{transport}</span>
        </Badge>
      </div>
      <div className="flex min-w-0 items-center justify-between gap-1 text-xs narrow:gap-0.5" title={kind}>
        {/* One shared mute: when the phone muted itself the kind reads "Mic off" (it is a microphone). */}
        <span className={cn('truncate', channel.mutedBySender ? 'font-medium text-warn' : 'text-foreground/85')} data-slot="channel-kind">
          {/* Banned: never played, whatever its mute says. In place of the kind (the name row's icon shows it). */}
          {channel.banned ? (
            <span className="inline-flex max-w-full items-center gap-0.5 rounded-sm bg-danger/15 px-1 text-[11px] leading-4 font-semibold text-danger" data-slot="channel-banned" title={`${t('bannedTitle')} (${kind})`}>
              <Ban className="size-3 shrink-0" aria-hidden="true" />
              {t('bannedBadge')}
            </span>
          ) : channel.mutedBySender ? <span data-slot="channel-mic-off">{t('channelMicOff')}</span>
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
            : ducked ? (
              <span className="inline-flex max-w-full items-center gap-0.5 rounded-sm bg-secondary px-1 text-[11px] leading-4 font-semibold text-muted-foreground" data-slot="channel-ducked" title={t(talkedOver ? 'talkoverHelp' : 'duckHelp')}>
                <Music className="size-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{t('duckActive')}</span>
              </span>
            )
            : channel.kind === 'music' ? t('kindMusicCard')
            // The MC's microphone (talk-over) says so in place of the kind.
            : channel.talkover ? <span data-slot="channel-talkover-kind">{t('talkoverCard')}</span> : kind}
        </span>
        {channel.stereo && (
          // Narrow windows show an icon: the kind label ("Music & instruments") keeps its full width.
          <span className="flex shrink-0 items-center text-muted-foreground" data-slot="channel-stereo" title={t('channelStereo')}>
            <Headphones className="hidden size-3 narrow:block" aria-hidden="true" />
            <span className="narrow:sr-only">{t('channelStereo')}</span>
          </span>
        )}
        {/* Muted on this PC ("Muted"); an older phone is muted here only, explained in the tooltip. */}
        {channel.muted && !channel.mutedBySender && !channel.banned && (
          <span className="shrink-0 font-medium text-warn" data-slot="channel-muted" data-local={(!channel.synced && channel.kind === 'mic') || undefined}
            title={!channel.synced && channel.kind === 'mic' ? t('channelMutedHere') : undefined}>{t('channelMuted')}</span>
        )}
      </div>
      <div className="flex min-w-0 items-baseline justify-between gap-1">
        <p
          className={cn('min-w-0 truncate text-xs text-muted-foreground', channel.address && 'font-mono narrow:text-[11px]')}
          data-slot="channel-address"
          title={buffer ? `${address} · ${t('micBufferTitle', { ms: channel.bufferMs })}` : address}
        >
          {address}
        </p>
        {channel.opus && (
          // Compressed (Opus, 0.8.3): Save Wi-Fi, or Auto after frequent dropouts. Beside the address
          // (network details), so the kind row keeps room for "Music & instruments" and its badges.
          <span className="shrink-0 text-[11px] font-medium text-muted-foreground" data-slot="channel-opus" title={t('codecOpusTitle')}>{t('codecOpus')}</span>
        )}
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <ClipMeter d={d} channel={channel} muted={muted} />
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
            {/* Numbers with a Latin unit read left to right, also in Arabic. */}
            <bdi dir="ltr">{`${measured} ms`}</bdi>
          </span>
        )}
        {keyText && (
          // ♯ / ♭ and the semitones: short enough for the 900 px card; the word is in the tooltip.
          <span
            className="shrink-0 rounded-sm bg-live/15 px-1 text-[11px] leading-4 font-semibold text-live tabular-nums"
            data-slot="channel-key"
            dir="ltr"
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
        <output className="w-9 shrink-0 text-end text-xs tabular-nums text-muted-foreground narrow:w-8 narrow:text-[11px]" data-slot="channel-gain-value">{percent}%</output>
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
    </ChannelMenu>
  );
}

/** "23s" / "23 วิ" (the full "Blocked 23 s" is the label): the heading has little room. */
function shortSeconds(language: string, seconds: number) {
  try { return new Intl.NumberFormat(intlLocale(language), { style: 'unit', unit: 'second', unitDisplay: 'narrow' }).format(seconds); }
  catch { return `${seconds} s`; }
}

/** Cooldowns whose slot was taken by another sender meanwhile (a free slot shows its own), as
 *  compact chips in the mixer heading: they take no room from the channel cards. */
function CooldownList({ d, slots }: { d: Dashboard; slots: Set<number> }) {
  const { t } = d;
  const list = d.cooldowns().filter((entry) => !slots.has(entry.slot));
  if (!list.length) return null;
  return (
    <div id="cooldowns" role="list" aria-label={t('cooldownsTitle')} title={t('cooldownsTitle')} className="flex min-w-0 items-center gap-1.5 overflow-hidden text-xs" data-slot="cooldowns">
      {list.map((entry) => {
        const label = d.cooldownLabel(entry);
        const blocked = t('cooldownBlocked', { seconds: entry.seconds });
        return (
          <span key={entry.id} role="listitem" data-cooldown={entry.id} className="flex min-w-0 shrink items-center gap-1 rounded-md border border-warn/40 bg-warn/10 py-px ps-1.5 pe-px" title={`${t('cooldownsTitle')}: ${label} · ${blocked}`}>
            <Hourglass className="size-3 shrink-0 text-warn" aria-hidden="true" />
            <span className="min-w-0 truncate" dir="auto" data-slot="cooldown-name">{label}</span>
            <span className="shrink-0 font-medium whitespace-nowrap text-warn tabular-nums" role="timer" aria-label={blocked}>{shortSeconds(d.language, entry.seconds)}</span>
            <Button type="button" size="icon-xs" variant="ghost" className="size-5 shrink-0" data-action="allow-back" aria-label={`${t('allowBack')} · ${label}`} title={t('allowBack')} onClick={() => void d.allowBack(entry.id)}>
              <DoorOpen />
            </Button>
          </span>
        );
      })}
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
        'absolute end-0 bottom-full z-10 mb-2 flex w-max max-w-full min-w-0 items-center gap-2 rounded-lg border bg-popover px-3 py-2 shadow-lg',
        error ? 'border-danger/50' : 'border-live/50',
      )}
    >
      <Icon className={cn('size-4 shrink-0', error ? 'text-danger' : 'text-live')} aria-hidden="true" />
      <div className="min-w-0 flex-1 text-xs leading-snug">
        <p id="recording-notice-text" className={cn('line-clamp-2 break-words select-text', error ? 'text-danger' : 'text-foreground')} title={text}>{text}</p>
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

/** Mutes all microphones at once (a break, an announcement); music keeps playing. */
function MuteMicsButton({ d }: { d: Dashboard }) {
  const { t } = d;
  const mics = d.channels().filter((channel) => channel.kind === 'mic').length;
  const all = d.allMicsMuted();
  const label = t(all ? 'unmuteAllMics' : 'muteAllMics');
  return (
    <Button id="mute-mics" type="button" size="xs" variant={all ? 'secondary' : 'outline'} aria-pressed={all} disabled={mics === 0}
      title={t('muteAllMicsHelp')} className={cn('shrink-0', all && 'border-warn/50 text-warn')} onClick={() => void d.toggleAllMics()}>
      {all ? <MicOff /> : <Mic />}
      <span className="narrow:sr-only short:sr-only">{label}</span>
    </Button>
  );
}

export function MixerCard({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const list = d.channels();
  const slots = Array.from({ length: m.maxMicrophones }, (_, index) => index + 1);
  const rows = Math.max(1, Math.ceil(m.maxMicrophones / 4));
  // Free slots show the cooldown of their last sender themselves.
  const free = new Set(slots.filter((slot) => !list.some((channel) => channel.slot === slot)));
  return (
    <Card className="min-h-0 flex-1 gap-2.5 overflow-hidden px-3.5 py-3 short:gap-2 short:px-3 short:py-2.5" data-section="mixer">
      <div className="flex min-w-0 items-center justify-between gap-3" data-slot="section-heading">
        <div className="flex min-w-0 items-center gap-2 overflow-hidden">
          <h2 className="shrink-0 truncate text-base font-semibold short:text-sm">{t('mixerTitle')}</h2>
          <Badge variant="secondary" id="count" dir="ltr" className="tabular-nums">{`${list.length} / ${m.maxMicrophones}`}</Badge>
          {m.micMuted && <Badge id="muted-badge" className="bg-warn/15 text-warn">{t('mutedBadge')}</Badge>}
          {!d.cooldowns().some((entry) => !free.has(entry.slot))
            ? <span className="truncate text-xs text-muted-foreground short:hidden narrow:hidden">{t('effectsHint')}</span>
            : <CooldownList d={d} slots={free} />}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <MuteMicsButton d={d} />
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
          <output id="master-gain-value" className="w-11 shrink-0 text-end text-sm font-medium tabular-nums">{m.masterGain}%</output>
          <span className="h-5 w-px shrink-0 bg-border" aria-hidden="true" />
          <RecordControls d={d} />
        </div>
      </div>
    </Card>
  );
}
