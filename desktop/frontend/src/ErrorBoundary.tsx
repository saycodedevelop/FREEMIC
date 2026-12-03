import { Component, type ReactNode } from 'react';
import { languageDirection, resolveLanguage, translate } from './i18n';
import { keys, load } from './storage';

/** A render error must not leave an empty window: show the translated startup error instead. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { detail: string | null }> {
  state = { detail: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { detail: String(error instanceof Error ? error.message : error) };
  }
  render() {
    if (this.state.detail === null) return this.props.children;
    const language = resolveLanguage(load(keys.language, 'system'), navigator.language);
    return (
      <div role="alert" id="boot-error-app" lang={language} dir={languageDirection(language)} className="m-6 rounded-lg border border-danger p-4 text-sm text-danger">
        <p className="font-semibold">{translate(language, 'statusError')}</p>
        <p>{translate(language, 'errorStartup', { detail: this.state.detail })}</p>
      </div>
    );
  }
}
