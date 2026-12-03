import { useEffect, useState } from 'react';
import { ChevronDownIcon } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import type { MicEngine, MicState } from '@/engine';
import { useI18n } from '@/i18n';

// Capture path and per-second timings. Read from the engine once a second, only while open.
// The values (Hz, ms, path names) stay left to right inside Arabic text.
export function Diagnostics({ engine, state }: { engine: MicEngine; state: MicState }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<string[][]>([]);
  useEffect(() => {
    if (!open) return;
    setRows(engine.getDiagnostics());
    const timer = setInterval(() => setRows(engine.getDiagnostics()), 1000);
    return () => clearInterval(timer);
  }, [open, engine, state]);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="w-full">
      <CollapsibleTrigger id="diagnostics-trigger" className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 mx-auto flex min-h-10 items-center gap-1.5 rounded-md px-3 text-xs outline-none focus-visible:ring-[3px]">
        {t('diagnostics')}
        <ChevronDownIcon className={'size-3.5 transition-transform ' + (open ? 'rotate-180' : '')} aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <dl id="diagnostics-body" className="bg-muted/50 mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 rounded-lg border p-3 text-start text-xs tabular-nums">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{t(label)}</dt>
              <dd className="m-0 break-words"><span dir="ltr">{value}</span></dd>
            </div>
          ))}
        </dl>
      </CollapsibleContent>
    </Collapsible>
  );
}
