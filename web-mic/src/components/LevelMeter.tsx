import { useEffect, useRef } from 'react';
import type { MicEngine } from '@/engine';

// The engine calls the meter sink at most once per animation frame; the bar is scaled through
// the CSSOM directly, so a meter update never re-renders React.
export function LevelMeter({ engine, label }: { engine: MicEngine; label: string }) {
  const track = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let shown = -1;
    engine.setMeter((level: number) => {
      const value = Math.round(level * 100) / 100;
      if (value === shown) return;
      shown = value;
      if (bar.current) bar.current.style.transform = 'scaleX(' + value + ')';
      track.current?.setAttribute('aria-valuenow', String(Math.round(value * 100)));
    });
    return () => engine.setMeter(null);
  }, [engine]);
  return (
    <div ref={track} id="level" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} className="bg-secondary relative h-2 w-full overflow-hidden rounded-full">
      <div ref={bar} className="level-bar bg-primary h-full w-full rounded-full" />
    </div>
  );
}
