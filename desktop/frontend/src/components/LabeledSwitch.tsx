import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

/** A shadcn Switch inside a pill with its label and an On/Off state word. */
export function LabeledSwitch({ id, label, checked, onChange, disabled, busy, onText, offText, tone = 'live', className }: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  busy?: boolean;
  onText: string;
  offText: string;
  /** "live": On is the good state (green). "warn": Off is a warning (amber). */
  tone?: 'live' | 'warn';
  className?: string;
}) {
  const warnOff = tone === 'warn' && !checked;
  return (
    <div
      data-slot="labeled-switch"
      className={cn(
        'flex h-9 shrink-0 items-center gap-2 rounded-full border bg-background/60 pr-2.5 pl-3.5 short:h-8',
        checked && tone === 'live' && 'border-live/40',
        warnOff && 'border-warn/50 bg-warn/10',
        className,
      )}
    >
      <label htmlFor={id} id={`${id}-label`} className="max-w-44 cursor-pointer truncate text-sm font-medium narrow:max-w-36">
        {label}
      </label>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        aria-busy={busy || undefined}
        aria-labelledby={`${id}-label`}
        className={cn('h-5 w-9 data-[state=checked]:bg-live [&_[data-slot=switch-thumb]]:size-4', warnOff && 'data-[state=unchecked]:bg-warn/60')}
      />
      <span
        id={`${id}-state`}
        aria-hidden="true"
        className={cn('min-w-7 text-xs font-semibold', checked && tone === 'live' ? 'text-live' : warnOff ? 'text-warn' : 'text-muted-foreground')}
      >
        {checked ? onText : offText}
      </span>
    </div>
  );
}
