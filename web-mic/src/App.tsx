import { useEffect, useState, useSyncExternalStore } from 'react';
import { MicIcon, MicOffIcon, SquareIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { Diagnostics } from '@/components/Diagnostics';
import { AboutSheet, HistorySheet, ManualSheet, type Build } from '@/components/InfoSheets';
import { LevelMeter } from '@/components/LevelMeter';
import { NameField } from '@/components/NameField';
import { Logo, MicGlyph } from '@/components/Logo';
import type { MicEngine, MicState } from '@/engine';
import { loadBuild } from '@/engine/info.js';
import { loadMyPreset, normalized, PRESETS, sameSound, saveMyPreset } from '@/engine/presets.js';
import { cn } from '@/lib/utils';
import { LANGUAGES, useI18n, withLtr } from '@/i18n';

// Status colours only for state (docs/MIXER.md): live green, muted/connecting amber, error red.
function tone(state: MicState) {
  if (state.status === 'live') return state.muted ? 'warning' : 'live';
  if (state.status === 'connecting' || state.status === 'rejoin' || state.status === 'reconnecting') return 'warning';
  if (state.status === 'offline') return 'danger';
  return 'idle';
}
// The shared channel controls (docs/PROTOCOL.md "STATE / SET"); values as the PC applies them.
const percent = (value: number) => Math.round(value * 100) + '%';
const decibels = (value: number) => (value > 0 ? '+' : '') + (Math.round(value * 10) / 10) + ' dB';
const CONTROLS = [
  { key: 'gain', min: 0, max: 2, step: 0.01, format: percent },
  { key: 'bass', min: -12, max: 12, step: 0.5, format: decibels },
  { key: 'treble', min: -12, max: 12, step: 0.5, format: decibels },
  { key: 'reverb', min: 0, max: 1, step: 0.01, format: percent },
  { key: 'echo', min: 0, max: 1, step: 0.01, format: percent },
] as const;
type Sound = { bass: number; treble: number; reverb: number; echo: number };
const PRESET_KEYS = { natural: 'presetNatural', warm: 'presetWarm', bright: 'presetBright', room: 'presetRoom', hall: 'presetHall', karaoke: 'presetKaraoke' } as const;

/** Presets for this channel on the PC (0.8.1): one tap asks for bass, treble, reverb and echo together. */
function Presets({ current, onApply, t }: { current: Sound; onApply: (sound: Sound) => void; t: (key: string) => string }) {
  const [mine, setMine] = useState<Sound | null>(() => loadMyPreset());
  const [saved, setSaved] = useState(false);
  const chip = (id: string, label: string, sound: Sound) => {
    const on = sameSound(current, sound);
    return (
      <Button key={id} id={'preset-' + id} size="sm" variant={on ? 'secondary' : 'outline'} aria-pressed={on}
        className={cn('min-w-0 whitespace-normal h-auto min-h-9 py-1.5', on && 'border-live/60 text-live')} onClick={() => onApply(normalized(sound))}>
        {label}
      </Button>
    );
  };
  return (
    <div id="presets" className="grid gap-2" role="group" aria-labelledby="presets-label">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span id="presets-label" className="text-muted-foreground">{t('presetsTitle')}</span>
        <Button id="preset-save" size="sm" variant="ghost" className="h-auto min-h-9 whitespace-normal py-1 text-end" disabled={mine !== null && sameSound(current, mine)}
          onClick={() => { setMine(saveMyPreset(current)); setSaved(true); }}>
          {t('presetSave')}
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {PRESETS.map(({ id, sound }) => chip(id, t(PRESET_KEYS[id as keyof typeof PRESET_KEYS]), sound))}
        {mine && chip('mine', t('presetMine'), mine)}
      </div>
      {saved && <p id="preset-saved" role="status" className="text-live text-start text-xs">{t('presetSaved')}</p>}
    </div>
  );
}
const DOT = { live: 'bg-live', warning: 'bg-warning', danger: 'bg-danger', idle: 'bg-muted-foreground' } as const;
const RING = { live: 'border-live', warning: 'border-warning', danger: 'border-danger', idle: 'border-border' } as const;

export function App({ engine }: { engine: MicEngine }) {
  const state = useSyncExternalStore(engine.subscribe, engine.getState);
  const { t, language, setLanguage } = useI18n();
  const [build, setBuild] = useState<Build>({ version: 'dev', commit: '', time: '' });
  useEffect(() => { loadBuild().then(setBuild).catch(() => {}); }, []);
  const status = state.muted && state.status === 'live' ? 'muted' : state.status;
  const kind = tone(state);
  // The PC disconnected this microphone: a live countdown until the page pairs again by itself
  // (the seconds stay a left-to-right number inside Arabic text).
  const statusText = state.status === 'rejoin' ? withLtr(t('rejoin'), 'seconds', String(state.rejoinIn ?? 0)) : t(status);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-4 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Logo className="size-9" />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-base font-semibold tracking-tight">KaraokeLink</div>
            <div className="text-muted-foreground truncate text-xs">{t('brandTagline')}</div>
          </div>
        </div>
        <label className="shrink-0">
          <span className="sr-only">{t('language')}</span>
          <NativeSelect id="language" value={language} onChange={(event) => setLanguage(event.target.value)} className="h-10 max-w-40">
            {LANGUAGES.map(([code, name]) => <NativeSelectOption key={code} value={code}>{name}</NativeSelectOption>)}
          </NativeSelect>
        </label>
      </header>

      <main className="flex flex-1 flex-col">
        <Card className="flex-1 justify-center gap-5 py-5">
          <CardContent className="flex flex-col items-center gap-4 px-5 text-center">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Badge variant="outline" className="h-auto min-h-7 max-w-full gap-2 rounded-2xl px-3 py-1 text-center text-sm leading-snug font-normal whitespace-normal">
                <span className={cn('size-2 shrink-0 rounded-full', DOT[kind], kind === 'warning' && (state.status === 'connecting' || state.status === 'reconnecting') && 'animate-pulse')} aria-hidden="true" />
                <span id="status">{statusText}</span>
              </Badge>
              <Badge variant="secondary" className="h-auto min-h-7 max-w-full rounded-2xl px-3 py-1 text-center text-xs leading-snug font-normal whitespace-normal">{t('roleSender') + ' · ' + t('roleMic')}</Badge>
            </div>

            <NameField engine={engine} name={state.name} />

            <div className={cn('bg-muted/60 grid size-24 place-items-center rounded-full border-2 transition-colors', RING[kind])}>
              <svg viewBox="0 0 108 108" aria-hidden="true" className="size-16"><MicGlyph /></svg>
            </div>

            <div className="grid gap-1.5">
              <h1 className="text-2xl leading-tight font-semibold tracking-tight text-balance">{t('title')}</h1>
              <p className="text-muted-foreground text-sm text-balance">{t('subtitle')}</p>
            </div>

            <LevelMeter engine={engine} label={t('level')} />

            {state.mutedByHost && state.status === 'live' ? (
              <p id="muted-by-host" role="status" aria-live="polite" className="border-warning/50 bg-warning/10 w-full rounded-lg border p-3 text-start text-sm leading-relaxed break-words">
                {t('mutedByHost')}
              </p>
            ) : null}

            {state.status === 'rejoin' ? (
              <p id="rejoin-hint" role="status" aria-live="polite" className="border-warning/50 bg-warning/10 w-full rounded-lg border p-3 text-start text-sm leading-relaxed break-words">
                {t('rejoinHint')}
              </p>
            ) : null}

            {/* 0.8.6: the link to the PC dropped; the page pairs again by itself for up to 2 minutes. */}
            {state.status === 'reconnecting' ? (
              <p id="reconnect-hint" role="status" aria-live="polite" className="border-warning/50 bg-warning/10 w-full rounded-lg border p-3 text-start text-sm leading-relaxed break-words">
                {t('reconnectHint')}
              </p>
            ) : null}

            {state.measuring && state.status === 'live' ? (
              <p id="measuring" role="status" aria-live="polite" className="border-warning/50 bg-warning/10 w-full rounded-lg border p-3 text-start text-sm leading-relaxed break-words">
                {t('measuring')}
              </p>
            ) : null}

            {state.active ? (
              <div className="grid w-full grid-cols-2 gap-3">
                <Button id="mute" size="xl" variant={state.muted ? 'default' : 'secondary'} disabled={state.status !== 'live'} aria-pressed={state.muted} onClick={() => engine.toggleMute()} className="min-w-0 h-auto min-h-14 whitespace-normal py-2 px-3 text-sm has-[>svg]:px-3">
                  {state.muted ? <MicIcon /> : <MicOffIcon />}
                  <span className="min-w-0 break-words text-center leading-tight">{t(state.muted ? 'unmute' : 'mute')}</span>
                </Button>
                <Button id="stop" size="xl" variant="outline" onClick={() => engine.stop()} className="min-w-0 h-auto min-h-14 whitespace-normal py-2 px-3 text-sm has-[>svg]:px-3">
                  <SquareIcon className="fill-current" />
                  <span className="min-w-0 break-words text-center leading-tight">{t('stop')}</span>
                </Button>
              </div>
            ) : (
              <Button id="start" size="xl" className="w-full" disabled={!state.validRoom} onClick={() => engine.start()}>
                <MicIcon className="size-5" />
                <span className="truncate">{t('start')}</span>
              </Button>
            )}

            {state.status === 'live' ? (
              // This channel's settings on the PC (processed there): shown and changed here.
              <div id="channel" className="grid w-full gap-3 pt-1">
                <p id="channel-hint" className="text-muted-foreground text-start text-xs leading-relaxed">{t(state.channel ? 'channelHint' : 'adjustOnMain')}</p>
                {/* Presets need the echo: only a 0.8 or newer PC. */}
                {state.channel && state.channel.echo !== null ? (
                  <Presets t={t} current={{ bass: state.channel.bass, treble: state.channel.treble, reverb: state.channel.reverb, echo: state.channel.echo }}
                    onApply={(sound) => engine.setChannel(sound)} />
                ) : null}
                {/* A PC before 0.8 has no echo (null): that control is left out. */}
                {state.channel ? CONTROLS.filter(({ key }) => state.channel![key] !== null).map(({ key, min, max, step, format }) => (
                  <div key={key} className="grid gap-2">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="text-muted-foreground" id={key + '-label'}>{t(key)}</span>
                      <output id={key + '-value'} dir="ltr" className="tabular-nums">{format(state.channel![key]!)}</output>
                    </div>
                    <Slider id={key} min={min} max={max} step={step} value={[state.channel![key]!]} aria-label={t(key)}
                      onValueChange={([value]) => engine.setChannel({ [key]: value })} />
                  </div>
                )) : null}
              </div>
            ) : null}

            <p id="message" role="status" aria-live="polite" className={cn('w-full text-sm leading-relaxed break-words', state.problem ? 'border-danger/40 bg-danger/10 text-foreground rounded-lg border p-3 text-start' : 'sr-only')}>
              {state.problem ? t(state.problem) : ''}
            </p>
          </CardContent>
        </Card>
      </main>

      <footer className="grid gap-3 text-center">
        <p className="text-sm">{t('foreground')}</p>
        <p className="text-muted-foreground text-xs leading-relaxed">{t('privacy')}</p>
        <Separator />
        <nav className="flex flex-wrap items-center justify-center gap-x-1 gap-y-0">
          <AboutSheet build={build} />
          <ManualSheet />
          <HistorySheet build={build} />
        </nav>
        <Diagnostics engine={engine} state={state} />
      </footer>
    </div>
  );
}
