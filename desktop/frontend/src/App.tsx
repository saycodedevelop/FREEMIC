import { useEffect } from 'react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ChannelSettingsDialog, RememberedDevicesDialog } from '@/components/ChannelSettings';
import { HelpDialog } from '@/components/HelpDialog';
import { HotspotDialog } from '@/components/Hotspot';
import { MixerCard } from '@/components/Mixer';
import { QuitDialog, TitleBar } from '@/components/TitleBar';
import { Footer, Header, HostCard, SettingsCard, WebMicCard } from '@/components/Panels';
import { UpdateDialog } from '@/components/Update';
import { useDashboard } from '@/useDashboard';

export function App() {
  const d = useDashboard();
  const language = d.language;
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = d.t('appTitle');
  }, [language, d]);
  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-full w-full flex-col" data-slot="window">
        <TitleBar d={d} />
        <main className="grid min-h-0 w-full flex-1 grid-rows-[auto_minmax(0,1fr)_auto] gap-3 overflow-hidden px-4 pt-3.5 pb-2.5 short:gap-2 short:px-3 short:pt-2.5 short:pb-2" data-slot="app-shell">
          <Header d={d} />
          <div className="grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)_272px] gap-3 short:gap-2 narrow:grid-cols-[minmax(0,1fr)_240px]">
            <div className="flex min-h-0 min-w-0 flex-col gap-3 short:gap-2">
              <HostCard d={d} />
              <MixerCard d={d} />
            </div>
            <aside className="flex min-h-0 min-w-0 flex-col gap-3 short:gap-2">
              <WebMicCard d={d} />
              <SettingsCard d={d} />
            </aside>
          </div>
          <Footer d={d} />
        </main>
      </div>
      <HelpDialog d={d} />
      <UpdateDialog d={d} />
      <ChannelSettingsDialog d={d} />
      <RememberedDevicesDialog d={d} />
      <HotspotDialog d={d} />
      <QuitDialog d={d} />
    </TooltipProvider>
  );
}
