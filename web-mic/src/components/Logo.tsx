import { cn } from '@/lib/utils';

// docs/brand/logo.svg: white microphone on near-black, monochrome.
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 108 108" aria-hidden="true" className={cn('shrink-0', className)}>
      <rect width="108" height="108" rx="24" fill="#09090b" />
      <rect x="0.75" y="0.75" width="106.5" height="106.5" rx="23.25" fill="none" stroke="#27272a" strokeWidth="1.5" />
      <MicGlyph />
    </svg>
  );
}

export function MicGlyph() {
  return (
    <>
      <path fill="currentColor" className="text-foreground" d="M54,24a10,10 0,0 0,-10,10v20a10,10 0,0 0,20,0v-20a10,10 0,0 0,-10,-10z" />
      <path fill="none" stroke="currentColor" className="text-foreground" strokeWidth="5" strokeLinecap="round" d="M35,51v3a19,19 0,0 0,38,0v-3M54,73v11M44,84h20" />
    </>
  );
}
