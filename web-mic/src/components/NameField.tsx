import { useState, type KeyboardEvent } from 'react';
import { PencilIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { MicEngine } from '@/engine';
import { defaultName, deviceId, limitNameInput } from '@/engine/identity.js';
import { useI18n } from '@/i18n';

// "Your name on the PC": shown under the role chip, edited inline. The engine stores the cleaned
// name (identity.js) and re-sends hello at once while live, so the PC mixer renames the channel.
export function NameField({ engine, name }: { engine: MicEngine; name: string }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<string | null>(null);
  const fallback = defaultName(deviceId());
  const cancel = () => setDraft(null);
  const save = () => { engine.setName(draft ?? ''); setDraft(null); };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return; // Thai/Chinese IME confirming a word
    if (event.key === 'Enter') { event.preventDefault(); save(); }
    if (event.key === 'Escape') { event.preventDefault(); cancel(); }
  };

  if (draft === null) {
    return (
      <div id="name-row" className="flex w-full flex-wrap items-center justify-center gap-x-1.5 text-sm">
        <span className="text-muted-foreground">{t('nameLabel')}</span>
        <span className="flex max-w-full min-w-0 items-center">
          <strong id="mic-name" dir="auto" className="truncate font-medium">{name}</strong>
          <Button id="name-edit" variant="ghost" size="icon" className="text-muted-foreground size-10 shrink-0" aria-label={t('nameEdit')} title={t('nameEdit')}
            onClick={() => setDraft(name === fallback ? '' : name)}>
            <PencilIcon />
          </Button>
        </span>
      </div>
    );
  }
  return (
    <div className="grid w-full gap-1.5 text-start">
      <label htmlFor="name-input" className="text-muted-foreground text-sm">{t('nameLabel')}</label>
      <div className="flex min-w-0 gap-2">
        <Input id="name-input" dir="auto" autoFocus value={draft} placeholder={fallback} autoComplete="off" spellCheck={false} enterKeyHint="done" aria-describedby="name-hint"
          className="h-10" onChange={(event) => setDraft(limitNameInput(event.target.value))} onKeyDown={onKeyDown} />
        <Button id="name-save" className="h-10 shrink-0" onClick={save}>{t('nameSave')}</Button>
        <Button id="name-cancel" variant="ghost" size="icon" className="size-10 shrink-0" aria-label={t('nameCancel')} title={t('nameCancel')} onClick={cancel}>
          <XIcon />
        </Button>
      </div>
      <p id="name-hint" className="text-muted-foreground text-xs">{t('nameHint')}</p>
    </div>
  );
}
