import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { Direction } from 'radix-ui';
import { messages, LANGUAGES, pickLanguage } from './engine/messages.js';
import { textDirection } from './engine/locale.js';

export type Language = keyof typeof messages;
export type MessageKey = keyof (typeof messages)['en'];
export type TextDirection = 'ltr' | 'rtl';
export { LANGUAGES };

const STORAGE = 'karaokelink.webLanguage';
const isLanguage = (value: unknown): value is Language => typeof value === 'string' && Object.hasOwn(messages, value);

export function detectLanguage(): Language {
  let language: string = pickLanguage(navigator.languages?.length ? navigator.languages : [navigator.language]);
  try { language = localStorage.getItem(STORAGE) || language; } catch { /* storage blocked */ }
  return isLanguage(language) ? language : 'en';
}

type I18n = { language: Language; dir: TextDirection; setLanguage: (value: string) => void; t: (key: MessageKey | string) => string };
const Context = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setState] = useState<Language>(detectLanguage);
  const dir: TextDirection = textDirection(language);
  // Before the first paint, so Arabic is laid out right to left from the start.
  useLayoutEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = dir;
  }, [language, dir]);
  const setLanguage = useCallback((value: string) => {
    const next = isLanguage(value) ? value : 'en';
    try { localStorage.setItem(STORAGE, next); } catch { /* storage blocked */ }
    setState(next);
  }, []);
  const t = useCallback((key: string) => {
    const table = messages[language] as Record<string, string>, fallback = messages.en as Record<string, string>;
    return table[key] || fallback[key] || key;
  }, [language]);
  const value = useMemo(() => ({ language, dir, setLanguage, t }), [language, dir, setLanguage, t]);
  // Radix components (the sliders) follow the reading direction too.
  return <Context.Provider value={value}><Direction.Provider dir={dir}>{children}</Direction.Provider></Context.Provider>;
}

export function useI18n(): I18n {
  const value = useContext(Context);
  if (!value) throw new Error('I18nProvider missing');
  return value;
}

/**
 * A translated text with {name} filled in by a number, time or version that keeps reading left to
 * right inside right-to-left text (an isolated dir="ltr" run). The text content stays the same.
 */
export function withLtr(text: string, name: string, value: string): ReactNode {
  const [before, ...after] = text.split('{' + name + '}');
  if (!after.length) return text;
  return <>{before}<span dir="ltr">{value}</span>{after.join(value)}</>;
}
