import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { createMicEngine } from './engine';
import { readRoom } from './engine/room.js';
import { I18nProvider } from './i18n';

// The room fragment is read (and removed from the address bar) and the engine created once,
// outside React, so re-renders and StrictMode never touch pairing or capture state.
const engine = createMicEngine(readRoom());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <App engine={engine} />
    </I18nProvider>
  </StrictMode>,
);
