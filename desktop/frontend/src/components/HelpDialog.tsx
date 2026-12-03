import { ExternalLink, Heart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BUILD_TIME, entries, formatTimes } from '@/changelog';
import { styleNonce } from '@/csp';
import type { MessageKey } from '@/i18n';
import { cn } from '@/lib/utils';
import { linkKeys, type useDashboard } from '@/useDashboard';
import { Logo } from './Logo';
import { UpdateAbout } from './Update';

type Dashboard = ReturnType<typeof useDashboard>;

const links: Record<(typeof linkKeys)[number], { label: MessageKey; url: string }> = {
  project: { label: 'linkProject', url: 'github.com/saycodedevelop/FREEMIC' },
  releases: { label: 'linkReleases', url: 'github.com/saycodedevelop/FREEMIC/releases' },
  webMic: { label: 'linkWebMic', url: 'saycodedevelop.github.io/FREEMIC' },
};
const manualSteps: MessageKey[] = ['manualStep1', 'manualStep2', 'manualStep3', 'manualStep4', 'manualStep5', 'manualStep6', 'manualStep7', 'manualStep8', 'manualStep9', 'manualStep10', 'manualStep11', 'manualStep12', 'manualStep14', 'manualStep15', 'manualStep16', 'manualStep18', 'manualStep19', 'manualStep17', 'manualStep13', 'manualWindow'];

function Changelog({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  const releases = m.changelogText ? entries(m.changelogText, d.language, BUILD_TIME) : [];
  if (!releases.length) return <p className="text-sm text-muted-foreground">{m.changelogText === null ? t('working') : t('changelogEmpty')}</p>;
  // Text nodes only: the changelog is never rendered as HTML.
  return (
    <div id="changelog-list" className="flex flex-col gap-4">
      {releases.map((release, index) => (
        <section key={index} className="release" data-latest={release.latest || undefined}>
          <h3 className={cn('text-sm font-semibold', release.latest && 'text-live', !release.times.length && 'mb-1.5')}>
            {release.latest ? t('changelogLatest', { version: m.appVersion || '?' }) : `v${release.version}${release.suffix ? ` ${release.suffix}` : ''}`}
          </h3>
          {/* Release time (the running version: build time) in the UI language and local time zone. */}
          {release.times.length > 0 && (
            <p className="mb-1.5 text-xs text-muted-foreground" data-slot="release-time">
              <time dateTime={release.times[0]}>{formatTimes(release.times, d.language)}</time>
            </p>
          )}
          {/* Notes keep their own direction: Arabic shows the English notes left to right. */}
          {release.groups.map((group, groupIndex) => (
            <div key={groupIndex} dir="auto" data-slot="release-notes">
              {group.heading && <h4 className="mt-2 mb-1 text-xs font-semibold text-muted-foreground">{group.heading}</h4>}
              <ul className="list-disc space-y-1 ps-5 text-sm leading-relaxed break-words">
                {group.items.map((item, itemIndex) => <li key={itemIndex}>{item}</li>)}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

export function HelpDialog({ d }: { d: Dashboard }) {
  const { t, model: m } = d;
  return (
    <Dialog open={m.helpOpen} onOpenChange={(open) => d.setHelpOpen(open)}>
      <DialogContent

        showCloseButton={false}
        className="flex h-[min(600px,var(--dialog-max-h))] w-[min(700px,calc(100vw-2rem))] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
      >
        <Tabs value={m.helpTab} onValueChange={(tab) => void d.showHelpTab(tab)} className="flex min-h-0 flex-1 flex-col gap-0">
          <div className="flex min-w-0 items-center justify-between gap-3 border-b px-4 py-3" data-slot="dialog-header">
            <DialogTitle className="sr-only">{t('helpButton')}</DialogTitle>
            <DialogDescription className="sr-only">KaraokeLink</DialogDescription>
            <TabsList className="min-w-0">
              <TabsTrigger data-tab="about" value="about">{t('tabAbout')}</TabsTrigger>
              <TabsTrigger data-tab="manual" value="manual">{t('tabManual')}</TabsTrigger>
              <TabsTrigger data-tab="changelog" value="changelog">{t('tabChangelog')}</TabsTrigger>
            </TabsList>
            <Button id="help-close" variant="outline" size="sm" onClick={() => d.setHelpOpen(false)}>{t('close')}</Button>
          </div>
          <ScrollArea className="min-h-0 flex-1" nonce={styleNonce}>
            <div className="px-5 py-4 text-sm leading-relaxed">
              <TabsContent value="about" data-pane="about" className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <Logo className="size-12" />
                  <div>
                    <h3 className="text-lg font-semibold">KaraokeLink PC</h3>
                    <p id="about-version" className="text-xs text-muted-foreground select-text">{t('aboutVersion', { version: m.appVersion || '?' })}</p>
                    <p className="text-xs text-muted-foreground" id="about-developer">{t('aboutDeveloper')}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" data-slot="support">
                  <Button id="link-support" variant="outline" size="sm" onClick={() => void d.openLink('support')}>
                    <Heart className="size-3.5 text-danger" aria-hidden="true" />{t('linkSupport')}
                  </Button>
                  <p id="support-hint" className="min-w-0 flex-1 basis-60 text-xs text-muted-foreground">{t('supportHint')}</p>
                </div>
                <p>{t('aboutDescription')}</p>
                <p className="rounded-lg border border-s-2 border-s-live bg-secondary/40 px-3 py-2">{t('aboutPrivacy')}</p>
                <div className="grid grid-cols-3 gap-2" data-slot="links">
                  {linkKeys.map((key) => (
                    <Button
                      key={key}
                      id={`link-${key}`}
                      variant="outline"
                      className="h-auto min-w-0 flex-col items-start gap-0.5 px-3 py-2 text-start whitespace-normal"
                      onClick={() => void d.openLink(key)}
                    >
                      <span className="flex items-center gap-1.5 font-semibold"><ExternalLink className="size-3.5" />{t(links[key].label)}</span>
                      <small className="text-[11px] font-normal break-all text-muted-foreground">{links[key].url}</small>
                    </Button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground" data-slot="legal">
                  <Button id="link-privacy" variant="link" size="sm" className="h-auto px-1 py-0.5 text-xs" onClick={() => void d.openLink(`privacy:${d.language}`)}>{t('linkPrivacy')}</Button>
                  <span aria-hidden="true">·</span>
                  <Button id="link-terms" variant="link" size="sm" className="h-auto px-1 py-0.5 text-xs" onClick={() => void d.openLink(`terms:${d.language}`)}>{t('linkTerms')}</Button>
                </div>
                <UpdateAbout d={d} />
                {m.helpMessage && <p id="help-message" role="status" className="text-xs text-danger">{m.helpMessage}</p>}
              </TabsContent>
              <TabsContent value="manual" data-pane="manual" className="flex flex-col gap-3">
                <p className="rounded-lg border bg-secondary/40 px-3 py-2">{t('manualRoles')}</p>
                <ol className="list-decimal space-y-2 ps-5 marker:font-semibold marker:text-muted-foreground">
                  {manualSteps.map((key) => <li key={key}>{t(key)}</li>)}
                </ol>
                <p className="rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-warn">{t('manualTip')}</p>
              </TabsContent>
              <TabsContent value="changelog" data-pane="changelog">
                <Changelog d={d} />
              </TabsContent>
            </div>
          </ScrollArea>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
