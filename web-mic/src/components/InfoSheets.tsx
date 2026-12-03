import { useEffect, useState, type ReactNode } from 'react';
import { BookOpenIcon, ExternalLinkIcon, HeartIcon, HistoryIcon, InfoIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { WebMicChangelog } from '@/engine/changelog.js';
import { loadChangelog, prefixed } from '@/engine/info.js';
import { useI18n, withLtr } from '@/i18n';

export type Build = { version: string; commit: string; time: string };
type Release = { version: string; unreleased: boolean; title: string; times: string[]; sections: { heading: string; language: string | null; items: string[] }[] };

const REPOSITORY = 'https://github.com/saycodedevelop/FREEMIC';
const SUPPORT = 'https://github.com/saycodedevelop/FREEMIC/blob/main/docs/SUPPORT.md';

function InfoSheet({ id, label, title, icon, onOpen, children, description }: { id: string; label: string; title: string; icon: ReactNode; onOpen?: () => void; children: ReactNode; description?: ReactNode }) {
  const { t } = useI18n();
  return (
    <Sheet onOpenChange={(open) => { if (open) onOpen?.(); }}>
      <SheetTrigger asChild>
        <Button id={id + '-open'} variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground h-10">
          {icon}
          {label}
        </Button>
      </SheetTrigger>
      <SheetContent id={id} side="bottom" closeLabel={t('close')} className="mx-auto max-h-[88dvh] w-full max-w-lg gap-0 rounded-t-2xl border-x pb-[max(1rem,env(safe-area-inset-bottom))]">
        <SheetHeader className="border-b pe-14">
          <SheetTitle className="text-lg leading-snug">{title}</SheetTitle>
          <SheetDescription className={description ? '' : 'sr-only'}>{description || title}</SheetDescription>
        </SheetHeader>
        <div className="text-muted-foreground grid gap-3 overflow-y-auto p-4 text-sm leading-relaxed break-words">{children}</div>
      </SheetContent>
    </Sheet>
  );
}

export function AboutSheet({ build }: { build: Build }) {
  const { t, language } = useI18n();
  const version = prefixed(build.version) + (build.commit ? ' (' + build.commit + ')' : '');
  return (
    <InfoSheet id="about" label={t('about')} title={t('aboutTitle')} icon={<InfoIcon />}
      description={<><span>{t('version')}</span> <strong id="about-version" dir="ltr" className="text-foreground font-medium">{version}</strong></>}>
      <p className="text-foreground font-medium">{t('developer')}</p>
      <div className="grid gap-1.5">
        <Button asChild variant="outline" className="h-auto min-h-10 w-full whitespace-normal py-2 text-center sm:w-fit">
          <a id="about-support" href={SUPPORT} target="_blank" rel="noopener noreferrer" aria-describedby="about-support-hint">
            <HeartIcon className="text-rose-500" aria-hidden="true" />
            <span className="min-w-0 break-words">{t('support')}</span>
          </a>
        </Button>
        <p id="about-support-hint" className="text-xs">{t('supportHint')}</p>
      </div>
      <p>{t('aboutText')}</p>
      <p>{t('aboutPrivacy')}</p>
      <Separator />
      <ul className="grid gap-1">
        <li><a className="text-foreground inline-flex min-h-10 items-center gap-2 underline-offset-4 hover:underline" href={REPOSITORY} target="_blank" rel="noopener">{t('sourceCode')}<ExternalLinkIcon className="size-3.5 rtl:-scale-x-100" aria-hidden="true" /></a></li>
        <li><a className="text-foreground inline-flex min-h-10 items-center gap-2 underline-offset-4 hover:underline" href={REPOSITORY + '/releases'} target="_blank" rel="noopener">{t('releases')}<ExternalLinkIcon className="size-3.5 rtl:-scale-x-100" aria-hidden="true" /></a></li>
      </ul>
      {/* Static pages on this site (privacy.html, terms.html from docs/PRIVACY.md and docs/TERMS.md), in the current language. */}
      <p className="flex flex-wrap items-center gap-x-1 text-xs">
        <a id="about-privacy" className="text-foreground inline-flex min-h-10 items-center underline underline-offset-4" href={'./privacy.html?lang=' + language} target="_blank" rel="noopener">{t('privacyPolicy')}</a>
        <span aria-hidden="true">·</span>
        <a id="about-terms" className="text-foreground inline-flex min-h-10 items-center underline underline-offset-4" href={'./terms.html?lang=' + language} target="_blank" rel="noopener">{t('termsOfUse')}</a>
      </p>
    </InfoSheet>
  );
}

export function ManualSheet() {
  const { t } = useI18n();
  return (
    <InfoSheet id="manual" label={t('manual')} title={t('manualTitle')} icon={<BookOpenIcon />}>
      <p className="bg-muted/50 text-foreground rounded-lg border p-3">{t('manualRoles')}</p>
      <ol className="grid list-decimal gap-2 ps-5">
        {(['step1', 'step2', 'step3', 'step4', 'step5', 'step6'] as const).map(step => <li key={step}>{t(step)}</li>)}
      </ol>
      <p>{t('manualLimit')}</p>
      <p>{t('manualName')}</p>
      <p>{t('manualMute')}</p>
      <p>{t('manualRejoin')}</p>
      <p>{t('manualReconnect')}</p>
      <p>{t('manualSound')}</p>
      <p>{t('manualIphone')}</p>
      <h3 className="text-foreground mt-2 text-base font-semibold">{t('troubleTitle')}</h3>
      <ul className="grid list-disc gap-2 ps-5">
        <li>{t('troubleLocal')}</li>
        <li>{t('troubleFirewall')}</li>
        <li>{t('troubleRelay')}</li>
      </ul>
    </InfoSheet>
  );
}

let changelogRequest: Promise<Release[]> | null = null;

export function HistorySheet({ build }: { build: Build }) {
  const { t, language } = useI18n();
  const [changelog, setChangelog] = useState<Release[] | null>(null);
  const [wanted, setWanted] = useState(false);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    (changelogRequest ||= loadChangelog() as Promise<Release[]>).then(value => { if (live) setChangelog(value); });
    return () => { live = false; };
  }, [wanted]);
  const releases = (changelog || []).filter(release => release.sections.some(section => section.items.length));
  return (
    <InfoSheet id="changelog" label={t('changelog')} title={t('changelogTitle')} icon={<HistoryIcon />} onOpen={() => setWanted(true)}>
      <div id="changelog-body" className="grid gap-5">
        {!releases.length && <p>{t(changelog ? 'changelogMissing' : 'changelogLoading')}</p>}
        {releases.map((release, index) => {
          // Release time (the running version: the build's commit time) in the UI language and local time zone.
          const times = release.unreleased ? (build.time ? [build.time] : []) : release.times;
          return (
            <section key={release.version + index} className="release grid gap-2">
              <div className="grid gap-0.5">
                <h3 className="text-foreground text-base font-semibold">
                  {release.unreleased ? withLtr(t('latest'), 'version', prefixed(build.version)) : <span dir="ltr">{prefixed(release.version) + (release.title ? ' — ' + release.title : '')}</span>}
                </h3>
                {times.length > 0 && <p className="text-xs"><time dateTime={times[0]}>{WebMicChangelog.formatTimes(times, language)}</time></p>}
              </div>
              {/* The notes keep five languages; Arabic and the other newer languages read the English
                  ones, laid out left to right (dir="auto" follows the text, also for older Thai-only notes). */}
              {(WebMicChangelog.localize(release, language) as Release['sections']).filter(part => part.items.length).map((part, partIndex) => (
                <div key={partIndex} className="grid gap-1.5" dir="auto" lang={part.language ?? undefined}>
                  {part.heading && <h4 className="text-foreground/90 text-sm font-medium">{part.heading}</h4>}
                  <ul className="grid list-disc gap-1.5 ps-5">
                    {part.items.map((item, itemIndex) => <li key={itemIndex}>{item}</li>)}
                  </ul>
                </div>
              ))}
            </section>
          );
        })}
      </div>
    </InfoSheet>
  );
}
