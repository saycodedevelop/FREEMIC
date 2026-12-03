import { useState, type KeyboardEvent } from 'react';
import { AudioWaveform, Ban, ChevronDown, Loader2, Mic, Minus, Music, Plus, RotateCcw, ShieldCheck, Timer, Trash2, Unplug } from 'lucide-react';
import { Direction } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { intlLocale, translateError, type MessageKey } from '@/i18n';
import { cn } from '@/lib/utils';
import { PRESETS, sameSound, type PresetId, type SoundPreset } from '@/presets';
import { AUTO_LEVELS, autoLevel, BLOCK_SECONDS, BUFFER_MODES, bufferMode, EQ_DB, PITCH_MAX, type AutoLevel, type BufferMode, type Channel, type RememberedDevice } from '@/tauri';
import { channelKey, NAME_MAX, type LatencyResult, type useDashboard } from '@/useDashboard';

type Dashboard = ReturnType<typeof useDashboard>;

/** Name shown for a channel: custom name, else the sender's name, else "Channel N". */
export function channelLabel(d: Dashboard, slot: number, channel?: Channel) {
  return channel?.name || d.t('channel', { number: slot });
}

export function formatDb(value: number) {
  const rounded = Math.round(value * 10) / 10;
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded)} dB`;
}

/** Key change as shown: "0", "+2", "−3" (minus sign). */
export function formatKey(semitones: number) {
  const value = Math.round(semitones);
  return value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0';
}
/** Only music channels from Android phones can change key (browser senders are microphones). */
export function canChangeKey(channel: Channel) {
  return channel.kind === 'music' && channel.transport !== 'browser';
}

const failureKeys: Record<string, MessageKey> = {
  quiet: 'latencyQuiet',
  noisy: 'latencyNoisy',
  silent: 'latencySilent',
  channelGone: 'latencyChannelGone',
  timeout: 'latencyTimeout',
};
export function latencyFailureKey(result: LatencyResult): MessageKey {
  return failureKeys[result.reason ?? ''] ?? 'latencyUnknown';
}

function ControlRow({ id, label, value, min, max, valueText, onChange, centered }: {
  id: string; label: string; value: number; min: number; max: number; valueText: string; onChange: (value: number) => void; centered?: boolean;
}) {
  return (
    <div className="grid min-w-0 grid-cols-[6rem_minmax(0,1fr)_3.25rem] items-center gap-2" data-slot="channel-control">
      <span id={`${id}-label`} className="truncate text-sm" title={label}>{label}</span>
      <div className="relative flex min-w-0 items-center">
        {centered && <span aria-hidden="true" className="absolute top-1/2 left-1/2 h-3 w-px -translate-1/2 bg-muted-foreground/50" />}
        <Slider
          min={min}
          max={max}
          step={1}
          value={[value]}
          onValueChange={([next]) => onChange(next)}
          thumbProps={{ id, 'aria-labelledby': `${id}-label`, 'aria-valuetext': valueText }}
        />
      </div>
      {/* "−3 dB", "50%": left to right in every language, at the end of the row. */}
      <output id={`${id}-value`} className="text-end text-xs tabular-nums text-muted-foreground"><bdi dir="ltr">{valueText}</bdi></output>
    </div>
  );
}

function NameEditor({ d, slot, channel }: { d: Dashboard; slot: number; channel: Channel }) {
  const { t } = d;
  const [value, setValue] = useState(channel.customName ? channel.name : '');
  const clean = value.replace(/\s+/g, ' ').trim();
  const unchanged = channel.customName ? clean === channel.name : clean === '';
  return (
    <form
      className="flex min-w-0 flex-col gap-1.5"
      onSubmit={(event) => { event.preventDefault(); if (!unchanged) void d.renameChannel(slot, clean || null); }}
    >
      <label htmlFor="channel-name" className="text-sm font-medium">{t('channelNameLabel')}</label>
      <div className="flex min-w-0 items-center gap-1.5">
        <Input
          id="channel-name"
          value={value}
          maxLength={NAME_MAX}
          autoComplete="off"
          spellCheck={false}
          // A typed name keeps its own direction; the (translated) placeholder follows the UI.
          dir={value ? 'auto' : undefined}
          placeholder={channel.customName || !channel.name ? t('channelNamePlaceholder') : channel.name}
          onChange={(event) => setValue(event.target.value)}
        />
        <Button id="channel-name-save" type="submit" size="sm" variant="secondary" disabled={unchanged}>{t('channelNameSave')}</Button>
      </div>
      <div className="flex min-w-0 items-start justify-between gap-2">
        <p className="min-w-0 text-[11px] leading-snug text-muted-foreground">{t('channelNameHelp')}</p>
        <Button
          id="channel-name-default"
          type="button"
          size="xs"
          variant="ghost"
          className="shrink-0 text-muted-foreground"
          disabled={!channel.customName}
          onClick={() => { setValue(''); void d.renameChannel(slot, null); }}
        >
          <RotateCcw />
          {t('channelNameDefault')}
        </Button>
      </div>
    </form>
  );
}

function LatencySection({ d, slot }: { d: Dashboard; slot: number }) {
  const { t, model: m } = d;
  const busy = d.latencyBusy();
  const run = d.latencyRun(slot);
  const result = run ? null : d.latencyResult(slot);
  const time = result ? new Intl.DateTimeFormat(intlLocale(d.language), { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(result.at) : '';
  let status: { text: string; tone: 'muted' | 'live' | 'warn' | 'strong' } | null = null;
  let detail = '';
  if (run?.state === 'preparing') { status = { text: t('latencyPrepare'), tone: 'strong' }; detail = t('latencyCountdown', { seconds: Math.max(1, run.countdown) }); }
  else if (run) { status = { text: t('latencyMeasuring'), tone: 'strong' }; detail = t('latencyKeepStill'); }
  else if (busy) status = { text: t('latencyOther'), tone: 'muted' };
  else if (result?.state === 'done') {
    status = { text: t('latencyDone', { ms: result.ms ?? 0, time }), tone: 'live' };
    detail = `${t('latencyIncludes')} ${t('latencyConfidence', { percent: Math.round(result.confidence * 100) })}`;
  } else if (result) status = { text: t(latencyFailureKey(result)), tone: 'warn' };
  const percent = run?.state === 'measuring' ? Math.round(run.progress * 100) : 0;
  return (
    <section className="flex min-w-0 flex-col gap-1.5" data-slot="channel-latency-section">
      <h3 className="text-sm font-medium">{t('latencyTitle')}</h3>
      {/* The help gives way to the countdown, the progress or the result's own explanation. */}
      {!run && !result && <p className="text-[11px] leading-snug text-muted-foreground">{t('latencyHelp')}</p>}
      {run ? (
        <Button id="channel-latency-cancel" type="button" size="sm" variant="outline" className="self-start" onClick={() => void d.cancelLatency()}>
          <Loader2 className="animate-spin" />
          {t('cancel')}
        </Button>
      ) : (
        <Button
          id="channel-latency-measure"
          type="button"
          size="sm"
          variant="outline"
          className="self-start"
          disabled={busy || !m.running}
          onClick={() => void d.measureLatency(slot)}
        >
          <Timer />
          {t('latencyMeasure')}
        </Button>
      )}
      <p
        id="channel-latency-status"
        role="status"
        aria-live="polite"
        data-state={run?.state ?? result?.state ?? (busy ? 'busy' : 'idle')}
        className={cn('min-h-4 text-xs leading-snug', status?.tone === 'live' ? 'font-medium text-live' : status?.tone === 'warn' ? 'text-warn' : status?.tone === 'strong' ? 'font-medium' : 'text-muted-foreground')}
      >
        {status?.text ?? ''}
      </p>
      {run?.state === 'measuring' && (
        <div
          id="channel-latency-progress"
          role="progressbar"
          aria-label={t('latencyMeasuring')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-1.5 w-full overflow-hidden rounded-full bg-secondary"
        >
          <div className="h-full rounded-full bg-live transition-[width]" style={{ width: `${percent}%` }} />
        </div>
      )}
      {detail && <p id="channel-latency-detail" className="text-[11px] leading-snug text-muted-foreground">{detail}</p>}
    </section>
  );
}

function KeySection({ d, slot, channel }: { d: Dashboard; slot: number; channel: Channel }) {
  const { t } = d;
  const value = formatKey(channel.pitch);
  return (
    <section className="flex min-w-0 flex-col gap-1.5" data-slot="channel-key" aria-labelledby="channel-key-label">
      <h3 id="channel-key-label" className="text-sm font-medium">{t('channelKey')}</h3>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <div className="flex shrink-0 items-center rounded-md border bg-secondary/30" role="group" aria-labelledby="channel-key-label">
          <Button
            id="channel-key-down"
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t('keyDown')}
            title={t('keyDown')}
            disabled={channel.pitch <= -PITCH_MAX}
            onClick={() => d.setChannelPitch(slot, channel.pitch - 1)}
          >
            <Minus />
          </Button>
          <output
            id="channel-key-value"
            dir="ltr"
            aria-live="polite"
            aria-label={t('keyCard', { value })}
            className={cn('w-9 text-center text-sm font-semibold tabular-nums', channel.pitch !== 0 && 'text-live')}
          >
            {value}
          </output>
          <Button
            id="channel-key-up"
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t('keyUp')}
            title={t('keyUp')}
            disabled={channel.pitch >= PITCH_MAX}
            onClick={() => d.setChannelPitch(slot, channel.pitch + 1)}
          >
            <Plus />
          </Button>
        </div>
        {channel.pitch !== 0 && (
          <Button id="channel-key-reset" type="button" size="xs" variant="ghost" className="text-muted-foreground" onClick={() => d.setChannelPitch(slot, 0)}>
            <RotateCcw />
            {t('keyReset')}
          </Button>
        )}
      </div>
      <p className="text-[11px] leading-snug text-muted-foreground">{t('keyHelp')}</p>
    </section>
  );
}

const bufferKeys: Record<BufferMode, { label: MessageKey; help: MessageKey }> = {
  auto: { label: 'bufferAuto', help: 'bufferAutoHelp' },
  low: { label: 'bufferLow', help: 'bufferLowHelp' },
  stable: { label: 'bufferStable', help: 'bufferStableHelp' },
};
export function bufferLabel(d: Dashboard, mode: BufferMode) { return d.t(bufferKeys[mode].label); }

/** A segmented radio group: arrow keys move the choice; only the checked radio is in the tab order.
 *  Right to left (Arabic) the row is mirrored, so ← moves to the next choice and → back. */
export function Segmented<T extends string>({ id, labelledBy, describedBy, options, value, label, onChoose, className }: {
  id: string; labelledBy: string; describedBy: string; options: readonly T[]; value: T; label: (option: T) => string; onChoose: (option: T) => void; className?: string;
}) {
  const forward = Direction.useDirection() === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
  const back = forward === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft';
  const choose = (option: T) => { if (option !== value) onChoose(option); };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === forward || event.key === 'ArrowDown' ? 1 : event.key === back || event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = options[(options.indexOf(value) + step + options.length) % options.length];
    choose(next);
    document.getElementById(`${id}-${next}`)?.focus();
  };
  return (
    <div
      id={id}
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className={cn('grid min-w-0 grid-cols-3 gap-0.5 rounded-lg bg-muted p-[3px]', className)}
      onKeyDown={onKeyDown}
    >
      {options.map((option) => {
        const active = value === option;
        return (
          <button
            key={option}
            id={`${id}-${option}`}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            data-state={active ? 'on' : 'off'}
            className={cn(
              'min-w-0 rounded-md px-1.5 py-1 text-center text-xs leading-tight font-medium break-words transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
              active ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
            onClick={() => choose(option)}
          >
            {label(option)}
          </button>
        );
      })}
    </div>
  );
}

/** Auto / Low latency / Stable as a segmented radio group (arrow keys move the choice). */
function BufferSection({ d, slot, channel }: { d: Dashboard; slot: number; channel: Channel }) {
  const { t } = d;
  return (
    <section className="flex min-w-0 flex-col gap-1.5" data-slot="channel-buffer-section">
      <h3 id="channel-buffer-label" className="text-sm font-medium" title={t('bufferHelp')}>{t('bufferTitle')}</h3>
      <Segmented
        id="channel-buffer"
        labelledBy="channel-buffer-label"
        describedBy="channel-buffer-help"
        options={BUFFER_MODES}
        value={channel.bufferMode}
        label={(mode) => bufferLabel(d, mode)}
        onChoose={(mode) => void d.setChannelBuffer(slot, mode)}
      />
      <p id="channel-buffer-help" aria-live="polite" className="text-[11px] leading-snug text-muted-foreground">{t(bufferKeys[channel.bufferMode].help)}</p>
    </section>
  );
}

const autoLevelKeys: Record<AutoLevel, MessageKey> = { off: 'autoLevelOff', light: 'autoLevelLight', medium: 'autoLevelMedium' };
export function autoLevelLabel(d: Dashboard, mode: AutoLevel) { return d.t(autoLevelKeys[mode]); }

/** Compact amber status while the PC is notching a howl on the channel (feedbackActive > 0). */
export function FeedbackBadge({ d, className, id }: { d: Dashboard; className?: string; id?: string }) {
  const text = d.t('feedbackActive');
  return (
    <span
      id={id}
      role="status"
      data-slot="channel-feedback"
      title={text}
      className={cn('inline-flex min-w-0 items-center gap-0.5 rounded-sm bg-warn/15 px-1 text-[11px] leading-4 font-semibold text-warn', className)}
    >
      <AudioWaveform className="size-3 shrink-0" aria-hidden="true" />
      <span className="min-w-0 truncate">{text}</span>
    </span>
  );
}

/** Microphone processing on this PC: pop & wind filter, feedback suppression and auto level. */
function VoiceSection({ d, slot, channel }: { d: Dashboard; slot: number; channel: Channel }) {
  const { t } = d;
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-md border bg-secondary/30 px-2.5 py-2" data-slot="channel-voice">
      {/* One card, no separators: the dialog must fit a 900x600 window without scrolling. */}
      <div className="flex min-w-0 flex-col gap-0.5" data-slot="channel-pop-filter">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <label htmlFor="channel-pop-filter" className="min-w-0 cursor-pointer text-sm font-medium">{t('popFilter')}</label>
          <Switch
            id="channel-pop-filter"
            checked={channel.popFilter}
            aria-describedby="channel-pop-filter-help"
            onCheckedChange={(value) => void d.setPopFilter(slot, value)}
            className="data-[state=checked]:bg-live"
          />
        </div>
        <p id="channel-pop-filter-help" className="text-[11px] leading-snug text-muted-foreground">{t('popFilterHelp')}</p>
      </div>
      <div className="flex min-w-0 flex-col gap-0.5" data-slot="channel-feedback-section">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <label htmlFor="channel-feedback" className="min-w-0 cursor-pointer text-sm font-medium">{t('feedback')}</label>
          <Switch
            id="channel-feedback"
            checked={channel.feedback}
            aria-describedby="channel-feedback-help"
            onCheckedChange={(value) => void d.setFeedback(slot, value)}
            className="data-[state=checked]:bg-live"
          />
        </div>
        <p id="channel-feedback-help" className="text-[11px] leading-snug text-muted-foreground">
          {channel.feedback && channel.feedbackActive > 0 && <FeedbackBadge d={d} id="channel-feedback-status" className="me-1 align-bottom" />}
          {t('feedbackHelp')}
        </p>
      </div>
      <div className="flex min-w-0 flex-col gap-0.5" data-slot="channel-autolevel-section">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <span id="channel-autolevel-label" className="min-w-0 text-sm font-medium">{t('autoLevel')}</span>
          <Segmented
            id="channel-autolevel"
            className="min-w-[13rem] flex-1 basis-[13rem] sm:max-w-[16rem]"
            labelledBy="channel-autolevel-label"
            describedBy="channel-autolevel-help"
            options={AUTO_LEVELS}
            value={channel.autoLevel}
            label={(mode) => autoLevelLabel(d, mode)}
            onChoose={(mode) => void d.setAutoLevel(slot, mode)}
          />
        </div>
        <p id="channel-autolevel-help" className="text-[11px] leading-snug text-muted-foreground">{t('autoLevelHelp')}</p>
      </div>
    </div>
  );
}

function DeviceActions({ d, slot, channel }: { d: Dashboard; slot: number; channel: Channel }) {
  const { t } = d;
  const [confirming, setConfirming] = useState(false);
  return (
    <section className="contents" data-slot="channel-device-actions">
      <Button id="channel-reset" type="button" size="sm" variant="outline" title={t('channelResetHelp')} aria-describedby="channel-reset-help" onClick={() => void d.resetChannel(slot)}>
        <RotateCcw />
        {t('channelReset')}
      </Button>
      <p className="sr-only" id="channel-reset-help">{t('channelResetHelp')}</p>
      {channel.deviceId && (confirming ? (
        <div id="channel-forget-confirm" role="alertdialog" aria-labelledby="channel-forget-question" className="flex w-full min-w-0 flex-col gap-1.5 rounded-md border border-danger/40 bg-danger/10 p-2">
          <p id="channel-forget-question" className="text-xs">{t('forgetConfirm')}</p>
          <div className="flex gap-1.5">
            <Button id="channel-forget-yes" type="button" size="xs" variant="destructive" onClick={() => { setConfirming(false); void d.forgetDevice(channel.deviceId); }}>{t('forgetConfirmYes')}</Button>
            <Button id="channel-forget-cancel" type="button" size="xs" variant="outline" onClick={() => setConfirming(false)}>{t('cancel')}</Button>
          </div>
        </div>
      ) : (
        <>
          <Button id="channel-forget" type="button" size="sm" variant="ghost" className="text-danger hover:text-danger" title={t('forgetHelp')} aria-describedby="channel-forget-help" onClick={() => setConfirming(true)}>
            <Trash2 />
            {t('forgetDevice')}
          </Button>
          <p className="sr-only" id="channel-forget-help">{t('forgetHelp')}</p>
        </>
      ))}
    </section>
  );
}

/** Disconnect (Now / Block N s) and Ban / Unban: the same actions as the channel card's
 *  right-click menu. */
function AccessSection({ d, slot, channel }: { d: Dashboard; slot: number; channel: Channel }) {
  const { t } = d;
  const name = channelLabel(d, slot, channel);
  return (
    <section className="contents" data-slot="channel-access" aria-labelledby="channel-access-title">
      {/* The buttons say what they do; the heading is for screen readers (the dialog must fit 900x600). */}
      <h3 id="channel-access-title" className="sr-only">{t('accessTitle')}</h3>
      <>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button id="channel-disconnect" type="button" size="sm" variant="outline" title={t('disconnectHelp')} aria-describedby="channel-disconnect-help">
              <Unplug />
              {t('disconnect')}
              <ChevronDown className="opacity-60" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" id="channel-disconnect-menu" className="min-w-44">
            <DropdownMenuItem data-action="disconnect-0" onSelect={() => void d.disconnectChannel(slot, 0)}>{t('disconnectNow')}</DropdownMenuItem>
            <DropdownMenuSeparator />
            {BLOCK_SECONDS.map((seconds) => (
              <DropdownMenuItem key={seconds} data-action={`disconnect-${seconds}`} onSelect={() => void d.disconnectChannel(slot, seconds)}>
                {t('disconnectBlock', { seconds })}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        {channel.banned ? (
          <Button id="channel-unban" type="button" size="sm" variant="outline" title={t('bannedTitle')} onClick={() => void d.setBanned(channel.deviceId, false, name)}>
            <ShieldCheck />
            {t('unbanDevice')}
          </Button>
        ) : (
          <Button id="channel-ban" type="button" size="sm" variant="ghost" className="text-danger hover:text-danger" disabled={!channel.deviceId} title={t('banHelp')} aria-describedby="channel-ban-help"
            onClick={() => void d.setBanned(channel.deviceId, true, name)}>
            <Ban />
            {t('banDevice')}
          </Button>
        )}
      </>
      {/* The explanations stay one hover (and one screen-reader description) away: the dialog must fit 900x600. */}
      <p className="sr-only" id="channel-disconnect-help">{t('disconnectHelp')}</p>
      <p className="sr-only" id="channel-ban-help">{t('banHelp')}</p>
      {!channel.deviceId && <p className="w-full text-[11px] leading-snug text-muted-foreground" id="channel-access-help">{t('banNeedsDevice')}</p>}
    </section>
  );
}

const presetKeys: Record<PresetId, MessageKey> = {
  natural: 'presetNatural', warm: 'presetWarm', bright: 'presetBright', room: 'presetRoom', hall: 'presetHall', karaoke: 'presetKaraoke',
};
/** One tap sets bass, treble, reverb and echo (microphones); the matching preset is pressed. */
function PresetSection({ d, slot, channel }: { d: Dashboard; slot: number; channel: Channel }) {
  const { t, model: m } = d;
  const current: SoundPreset = { bass: channel.bass, treble: channel.treble, reverb: channel.reverb, echo: channel.echo };
  const mine = m.myPreset;
  const chip = (id: string, label: string, sound: SoundPreset) => {
    const on = sameSound(current, sound);
    return (
      <Button key={id} id={`channel-preset-${id}`} type="button" size="xs" variant={on ? 'secondary' : 'outline'} aria-pressed={on}
        className={cn('min-w-0', on && 'border-live/50 text-live')} onClick={() => d.applyPreset(slot, sound)}>
        <span className="truncate">{label}</span>
      </Button>
    );
  };
  return (
    <section className="flex min-w-0 flex-col gap-1.5" data-slot="channel-presets" aria-labelledby="channel-presets-label">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <h3 id="channel-presets-label" className="text-sm font-medium">{t('presetsTitle')}</h3>
        <Button id="channel-preset-save" type="button" size="xs" variant="ghost" className="text-muted-foreground" title={t('presetSaveHelp')}
          disabled={mine !== null && sameSound(current, mine)} onClick={() => d.saveMyPreset(slot)}>
          {t('presetSave')}
        </Button>
      </div>
      <div className="flex min-w-0 flex-wrap gap-1.5" role="group" aria-labelledby="channel-presets-label">
        {PRESETS.map(({ id, sound }) => chip(id, t(presetKeys[id]), sound))}
        {mine && chip('mine', t('presetMine'), mine)}
      </div>
    </section>
  );
}

/** Tabs of the channel dialog. Helpers holds the microphone processing, or for music "Lower under
 *  voices" (and vocal removal on a stereo channel). */
export type ChannelTab = 'sound' | 'helpers' | 'device';
export function channelTabs(_channel: Channel): ChannelTab[] {
  return ['sound', 'helpers', 'device'];
}
const tabKeys: Record<ChannelTab, MessageKey> = { sound: 'channelTabSound', helpers: 'channelTabHelpers', device: 'channelTabDevice' };

function VocalRemovalSection({ d, slot, channel }: { d: Dashboard; slot: number; channel: Channel }) {
  const { t } = d;
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-md border bg-secondary/30 px-2.5 py-2" data-slot="channel-vocal">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <label htmlFor="channel-vocal-removal" className="min-w-0 cursor-pointer text-sm font-medium">{t('vocalRemoval')}</label>
        <Switch
          id="channel-vocal-removal"
          checked={channel.vocalRemoval}
          onCheckedChange={(value) => void d.setVocalRemoval(slot, value)}
          className="data-[state=checked]:bg-live"
        />
      </div>
      <p className="text-[11px] leading-snug text-muted-foreground">{t('vocalRemovalHelp')}</p>
    </div>
  );
}

/** Music channels: turned down by 10 dB while someone sings or talks into a microphone. */
function DuckSection({ d, slot, channel }: { d: Dashboard; slot: number; channel: Channel }) {
  const { t } = d;
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-md border bg-secondary/30 px-2.5 py-2" data-slot="channel-duck">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <label htmlFor="channel-duck" className="min-w-0 cursor-pointer text-sm font-medium">{t('duck')}</label>
        <Switch
          id="channel-duck"
          checked={channel.duck}
          aria-describedby="channel-duck-help"
          onCheckedChange={(value) => void d.setDuck(slot, value)}
          className="data-[state=checked]:bg-live"
        />
      </div>
      <p id="channel-duck-help" className="text-[11px] leading-snug text-muted-foreground">
        {channel.duck && d.ducking() && <DuckBadge d={d} id="channel-duck-status" className="me-1 align-bottom" />}
        {t('duckHelp')}
      </p>
    </div>
  );
}
/** Microphones (0.8.8): the MC's microphone lowers every music channel by 18 dB while it talks. */
function TalkoverSection({ d, slot, channel }: { d: Dashboard; slot: number; channel: Channel }) {
  const { t } = d;
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-md border bg-secondary/30 px-2.5 py-2" data-slot="channel-talkover">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <label htmlFor="channel-talkover" className="min-w-0 cursor-pointer text-sm font-medium">{t('talkover')}</label>
        <Switch
          id="channel-talkover"
          checked={channel.talkover}
          aria-describedby="channel-talkover-help"
          onCheckedChange={(value) => void d.setTalkover(slot, value)}
          className="data-[state=checked]:bg-live"
        />
      </div>
      <p id="channel-talkover-help" className="text-[11px] leading-snug text-muted-foreground">
        {channel.talkover && d.talkingOver() && <DuckBadge d={d} id="channel-talkover-status" className="me-1 align-bottom" />}
        {t('talkoverHelp')}
      </p>
    </div>
  );
}
/** Compact status while a lowered music channel is turned down under a voice. */
export function DuckBadge({ d, className, id }: { d: Dashboard; className?: string; id?: string }) {
  const text = d.t('duckActive');
  return (
    <span id={id} role="status" data-slot="channel-ducked" title={text}
      className={cn('inline-flex min-w-0 items-center gap-0.5 rounded-sm bg-secondary px-1 text-[11px] leading-4 font-semibold text-muted-foreground', className)}>
      <Music className="size-3 shrink-0" aria-hidden="true" />
      <span className="min-w-0 truncate">{text}</span>
    </span>
  );
}

function SettingsBody({ d, slot, channel }: { d: Dashboard; slot: number; channel: Channel }) {
  const { t, model: m } = d;
  const percent = Math.round(channel.reverb * 100);
  const echo = Math.round(channel.echo * 100);
  const notice = m.channelError ? { text: translateError(d.language, m.channelError), error: true } : m.channelNotice ? { text: t(m.channelNotice.key, m.channelNotice.params), error: false } : null;
  const tabs = channelTabs(channel);
  const [chosen, setChosen] = useState<ChannelTab>('sound');
  const tab = tabs.includes(chosen) ? chosen : 'sound';
  const howling = channel.kind === 'mic' && channel.feedback && channel.feedbackActive > 0;
  return (
    <Tabs value={tab} onValueChange={(value) => setChosen(value as ChannelTab)} className="gap-0" data-slot="channel-settings-tabs">
      <div className="border-b px-4 pt-2.5 pb-2.5">
        <TabsList className="w-full" aria-label={t('channelSettingsTitle', { number: slot })}>
          {tabs.map((value) => (
            <TabsTrigger key={value} value={value} id={`channel-tab-${value}`} data-tab={value}>
              {t(tabKeys[value])}
              {/* A howl is being notched: visible from the other tabs too. */}
              {value === 'helpers' && howling && <AudioWaveform className="size-3.5 text-warn" aria-label={t('feedbackActive')} data-slot="channel-tab-howl" />}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <div className="flex min-w-0 flex-col gap-3 px-4 py-3">
        <TabsContent value="sound" className="flex min-w-0 flex-col gap-3" data-slot="channel-tab-sound">
          {channel.kind === 'mic' && (
            <>
              <PresetSection d={d} slot={slot} channel={channel} />
              <Separator />
            </>
          )}
          <div className="flex min-w-0 flex-col gap-2">
            <ControlRow id="channel-bass" label={t('channelBass')} value={channel.bass} min={-EQ_DB} max={EQ_DB} centered valueText={formatDb(channel.bass)} onChange={(value) => d.setChannelEq(slot, 'bass', value)} />
            <ControlRow id="channel-treble" label={t('channelTreble')} value={channel.treble} min={-EQ_DB} max={EQ_DB} centered valueText={formatDb(channel.treble)} onChange={(value) => d.setChannelEq(slot, 'treble', value)} />
            <ControlRow id="channel-reverb" label={t('channelReverb')} value={percent} min={0} max={100} valueText={`${percent}%`} onChange={(value) => d.setChannelReverb(slot, value)} />
            {/* Echo is for voices: music and instruments have none. */}
            {channel.kind === 'mic' && <ControlRow id="channel-echo" label={t('channelEcho')} value={echo} min={0} max={100} valueText={`${echo}%`} onChange={(value) => d.setChannelEcho(slot, value)} />}
            <p className="text-[11px] leading-snug text-muted-foreground">{t('channelToneHelp')}</p>
          </div>
          {canChangeKey(channel) && (
            <>
              <Separator />
              <KeySection d={d} slot={slot} channel={channel} />
            </>
          )}
        </TabsContent>
        {tabs.includes('helpers') && (
          <TabsContent value="helpers" className="flex min-w-0 flex-col gap-3" data-slot="channel-tab-helpers">
            {channel.kind === 'music' && <DuckSection d={d} slot={slot} channel={channel} />}
            {channel.stereo && <VocalRemovalSection d={d} slot={slot} channel={channel} />}
            {channel.kind === 'mic' && <TalkoverSection d={d} slot={slot} channel={channel} />}
            {channel.kind === 'mic' && <VoiceSection d={d} slot={slot} channel={channel} />}
          </TabsContent>
        )}
        <TabsContent value="device" className="flex min-w-0 flex-col gap-3" data-slot="channel-tab-device">
          {/* Two columns and one row of actions: the tallest tab still fits a 900x600 window. */}
          <div className="grid min-w-0 grid-cols-2 gap-4 narrow:gap-3" data-slot="channel-device-columns">
            <div className="flex min-w-0 flex-col gap-3">
              <NameEditor key={`${channelKey(channel)}|${channel.customName ? channel.name : ''}`} d={d} slot={slot} channel={channel} />
              {channel.kind === 'mic' && <BufferSection d={d} slot={slot} channel={channel} />}
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              {channel.kind === 'mic' ? <LatencySection d={d} slot={slot} /> : <BufferSection d={d} slot={slot} channel={channel} />}
            </div>
          </div>
          <Separator />
          <div className="flex min-w-0 flex-wrap items-center gap-1.5" data-slot="channel-device-row">
            <AccessSection d={d} slot={slot} channel={channel} />
            <DeviceActions key={channelKey(channel)} d={d} slot={slot} channel={channel} />
          </div>
        </TabsContent>
        <p
          id="channel-settings-message"
          role="status"
          aria-live="polite"
          data-state={notice?.error ? 'error' : 'info'}
          className={cn('min-h-4 text-xs leading-snug', notice?.error ? 'text-danger' : 'text-live')}
        >
          {notice?.text ?? ''}
        </p>
      </div>
    </Tabs>
  );
}

export function ChannelSettingsDialog({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const slot = m.channelDialog;
  const channel = slot === null ? undefined : d.channels().find((value) => value.slot === slot);
  const KindIcon = channel?.kind === 'music' ? Music : Mic;
  const details = channel
    ? [t(channel.kind === 'music' ? 'kindMusic' : 'kindMic'), t(channel.transport === 'browser' ? 'transportBrowser' : 'transportAndroid'), channel.stereo ? t('channelStereo') : '', channel.address]
        .filter(Boolean).join(' · ')
    : t('channelGoneDialog');
  return (
    <Dialog open={slot !== null} onOpenChange={(open) => { if (!open) d.openChannelSettings(null); }}>
      <DialogContent
        id="channel-settings"
        showCloseButton={false}
        // Sound / Helpers / Device tabs: each tab fits a 900x600 window without scrolling.
        className="flex max-h-(--dialog-max-h) w-[min(640px,calc(100vw-2rem))] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
      >
        <div className="flex min-w-0 items-center justify-between gap-3 border-b px-4 py-3" data-slot="dialog-header">
          <div className="flex min-w-0 items-center gap-2.5">
            <KindIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0">
              <DialogTitle className="truncate text-base leading-tight" id="channel-settings-title">
                {slot === null ? '' : t('channelSettingsTitle', { number: slot })}
                {channel?.name && <span className="font-normal text-muted-foreground"> · {channel.name}</span>}
              </DialogTitle>
              <DialogDescription className="truncate text-xs" title={details}>
                {channel?.banned && <span className="me-1.5 font-semibold text-danger" id="channel-settings-banned" title={t('bannedTitle')}>{t('bannedBadge')} ·</span>}
                {details}
              </DialogDescription>
            </div>
          </div>
          <Button id="channel-settings-close" variant="outline" size="sm" onClick={() => d.openChannelSettings(null)}>{t('close')}</Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto" data-slot="dialog-body">
          {slot !== null && channel
            ? <SettingsBody key={slot} d={d} slot={slot} channel={channel} />
            : <p className="px-4 py-6 text-sm text-muted-foreground" id="channel-settings-gone">{t('channelGoneDialog')}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function deviceSummary(d: Dashboard, device: RememberedDevice) {
  const number = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
  const summary = d.t('rememberedSummary', {
    gain: Math.round(number(device.gain, 1) * 100),
    bass: formatDb(number(device.bass, 0)).replace(' dB', ''),
    treble: formatDb(number(device.treble, 0)).replace(' dB', ''),
    reverb: Math.round(number(device.reverb, 0) * 100),
  });
  const pitch = Math.round(Math.max(-PITCH_MAX, Math.min(PITCH_MAX, number(device.pitch, 0))));
  // Remembered per kind: "Buffer: Stable (Music & instruments)" for each non-auto mode.
  const buffer = (value: unknown, kind: MessageKey) => {
    const mode = bufferMode(value);
    return mode === 'auto' ? '' : d.t('bufferCard', { mode: `${bufferLabel(d, mode)} (${d.t(kind)})` });
  };
  const echo = Math.round(Math.max(0, Math.min(1, number(device.echo, 0))) * 100);
  return [summary, echo ? d.t('settingCard', { name: d.t('channelEcho'), value: `${echo}%` }) : '', pitch ? d.t('keyCard', { value: formatKey(pitch) }) : '', buffer(device.bufferModeMic, 'kindMic'), buffer(device.bufferModeMusic, 'kindMusic'),
    device.popFilter === false ? d.t('popFilterOff') : '',
    // Microphone defaults (feedback suppression on, auto level light) are not mentioned.
    device.feedback === false ? d.t('settingCard', { name: d.t('feedback'), value: d.t('autoLevelOff') }) : '',
    autoLevel(device.autoLevel) !== 'light' ? d.t('settingCard', { name: d.t('autoLevel'), value: autoLevelLabel(d, autoLevel(device.autoLevel)) }) : '',
    device.duck === true ? d.t('duck') : '',
    device.talkover === true ? d.t('talkoverCard') : '']
    .filter(Boolean).join(' · ');
}

export function RememberedDevicesDialog({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const [confirming, setConfirming] = useState('');
  const list = m.remembered;
  return (
    <Dialog open={m.devicesOpen} onOpenChange={(open) => { setConfirming(''); d.setDevicesOpen(open); }}>
      <DialogContent
        id="remembered-dialog"
        showCloseButton={false}
        className="flex max-h-(--dialog-max-h) w-[min(560px,calc(100vw-2rem))] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
      >
        <div className="flex min-w-0 items-center justify-between gap-3 border-b px-4 py-3" data-slot="dialog-header">
          <div className="min-w-0">
            <DialogTitle className="truncate text-base leading-tight">{t('rememberedTitle')}</DialogTitle>
            <DialogDescription className="text-xs">{t('rememberedHelp')}</DialogDescription>
          </div>
          <Button id="remembered-close" variant="outline" size="sm" onClick={() => d.setDevicesOpen(false)}>{t('close')}</Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto" data-slot="dialog-body">
          <div className="flex flex-col gap-2 px-4 py-3" id="remembered-list">
            {list === null && <p className="text-sm text-muted-foreground">{t('working')}</p>}
            {list?.length === 0 && <p className="text-sm text-muted-foreground" id="remembered-empty">{t('rememberedEmpty')}</p>}
            {list?.map((device) => (
              <div key={device.deviceId} data-device={device.deviceId} className="flex min-w-0 items-center gap-2 rounded-md border bg-secondary/30 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {device.banned === true && (
                      <span className="me-1.5 inline-flex items-center gap-0.5 rounded-sm bg-danger/15 px-1 align-[1px] text-[11px] leading-4 font-semibold text-danger" data-slot="device-banned" title={t('bannedTitle')}>
                        <Ban className="size-3" aria-hidden="true" />
                        {t('bannedBadge')}
                      </span>
                    )}
                    <bdi>{device.name || t('unnamedDevice')}</bdi>
                    <span dir="ltr" className="ms-2 font-mono text-[11px] font-normal text-muted-foreground">{device.deviceId}</span>
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground" title={`${deviceSummary(d, device)}${device.vocalRemoval ? ` · ${t('vocalRemoval')}` : ''}`}>
                    {deviceSummary(d, device)}{device.vocalRemoval ? ` · ${t('vocalRemoval')}` : ''}
                  </p>
                </div>
                {device.banned === true && confirming !== device.deviceId && (
                  <Button type="button" size="xs" variant="outline" className="shrink-0" data-action="unban" aria-label={`${t('unbanDevice')}: ${device.name || device.deviceId}`}
                    onClick={() => void d.setBanned(device.deviceId, false, device.name || '')}>
                    <ShieldCheck />
                    {t('unbanDevice')}
                  </Button>
                )}
                {confirming === device.deviceId ? (
                  <div className="flex shrink-0 gap-1.5">
                    <Button type="button" size="xs" variant="destructive" data-action="forget-yes" onClick={() => { setConfirming(''); void d.forgetDevice(device.deviceId); }}>{t('forgetConfirmYes')}</Button>
                    <Button type="button" size="xs" variant="outline" data-action="forget-cancel" onClick={() => setConfirming('')}>{t('cancel')}</Button>
                  </div>
                ) : (
                  <Button type="button" size="xs" variant="ghost" className="shrink-0 text-danger hover:text-danger" data-action="forget" aria-label={`${t('forgetDevice')}: ${device.name || device.deviceId}`} onClick={() => setConfirming(device.deviceId)}>
                    <Trash2 />
                    {t('forgetConfirmYes')}
                  </Button>
                )}
              </div>
            ))}
            {m.devicesError && <p id="remembered-error" role="status" className="text-xs text-danger">{translateError(d.language, m.devicesError)}</p>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
