import { PanelBottomClose } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { useDashboard } from '@/useDashboard';
import { Logo } from './Logo';

type Dashboard = ReturnType<typeof useDashboard>;

/** Thin 10×10 caption glyphs like the Windows title bar (1 px strokes). */
function Glyph({ kind }: { kind: 'minimize' | 'maximize' | 'restore' | 'close' }) {
  return (
    <svg viewBox="0 0 10 10" aria-hidden="true" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1" shapeRendering="crispEdges">
      {kind === 'minimize' && <path d="M0 5.5h10" />}
      {kind === 'maximize' && <rect x="0.5" y="0.5" width="9" height="9" />}
      {kind === 'restore' && <><rect x="0.5" y="2.5" width="7" height="7" /><path d="M2.5 2.5v-2h7v7h-2" /></>}
      {kind === 'close' && <path d="M0.5 0.5l9 9M9.5 0.5l-9 9" shapeRendering="geometricPrecision" />}
    </svg>
  );
}

function CaptionButton({ id, label, hint, danger, onClick, children }: { id: string; label: string; hint?: string; danger?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      id={id}
      type="button"
      aria-label={label}
      title={hint ? `${label}\n${hint}` : label}
      data-slot="caption-button"
      onClick={onClick}
      className={cn(
        'grid h-full w-[46px] place-items-center text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
        danger ? 'hover:bg-[#c42b1c] hover:text-white active:bg-[#c42b1c]/80' : 'hover:bg-white/10 active:bg-white/5',
      )}
    >
      {children}
    </button>
  );
}

/** The window's own title bar (the system frame is off, tauri.conf.json `decorations: false`).
 *  Dragging it moves the window and a double-click maximizes (data-tauri-drag-region); the
 *  buttons are excluded from dragging because they are buttons. In Arabic it mirrors like a
 *  right-to-left Windows title bar: the title on the right, the buttons on the left with × at the
 *  far left. */
export function TitleBar({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  return (
    <div
      data-slot="title-bar"
      data-tauri-drag-region="deep"
      // A modal dialog sets pointer-events: none on <body>; the window controls stay usable.
      style={{ pointerEvents: 'auto' }}
      className="relative z-[60] flex h-(--title-bar) shrink-0 items-stretch border-b border-border/70 bg-background"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 ps-3" data-slot="title-bar-title">
        <Logo className="size-4" />
        <span id="window-title" className="truncate text-xs text-muted-foreground">{t('appTitle')}</span>
      </div>
      <div className="flex shrink-0" data-slot="caption-buttons">
        <CaptionButton id="window-minimize" label={t('windowMinimize')} onClick={() => void d.minimizeWindow()}>
          <Glyph kind="minimize" />
        </CaptionButton>
        <CaptionButton id="window-tray" label={t('windowHide')} hint={t('windowHideHint')} onClick={() => void d.hideToTray()}>
          <PanelBottomClose className="size-3.5" strokeWidth={1.5} aria-hidden="true" />
        </CaptionButton>
        <CaptionButton id="window-maximize" label={t(m.maximized ? 'windowRestore' : 'windowMaximize')} onClick={() => void d.toggleMaximize()}>
          <Glyph kind={m.maximized ? 'restore' : 'maximize'} />
        </CaptionButton>
        <CaptionButton id="window-close" label={t('windowClose')} danger onClick={() => void d.requestClose()}>
          <Glyph kind="close" />
        </CaptionButton>
      </div>
    </div>
  );
}

/** "Quit KaraokeLink?" when quitting would disconnect senders or end a recording. */
export function QuitDialog({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const { senders, recording } = d.activity();
  return (
    <Dialog open={m.quitOpen} onOpenChange={(open) => d.setQuitOpen(open)}>
      <DialogContent id="quit-dialog" showCloseButton={false} className="w-[min(460px,calc(100vw-2rem))] max-w-none gap-3 sm:max-w-none">
        <DialogTitle>{t('quitTitle')}</DialogTitle>
        <DialogDescription asChild>
          <div className="flex flex-col gap-1.5">
            {(senders > 0 || !recording) && <p id="quit-senders">{t('quitSenders', { count: senders })}</p>}
            {recording && <p id="quit-recording">{t('quitRecording')}</p>}
          </div>
        </DialogDescription>
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button id="quit-cancel" variant="ghost" size="sm" onClick={() => d.setQuitOpen(false)}>{t('cancel')}</Button>
          <Button id="quit-hide" variant="outline" size="sm" onClick={() => void d.hideToTray()}>
            <PanelBottomClose aria-hidden="true" />
            {t('quitHide')}
          </Button>
          <Button id="quit-confirm" variant="destructive" size="sm" onClick={() => void d.quit()}>{t('quitConfirm')}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
