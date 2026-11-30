import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { messages, LANGUAGES } from './engine/messages.js';

export type Language = keyof typeof messages;
export type MessageKey = keyof (typeof messages)['en'];
export { LANGUAGES };

const STORAGE = 'karaokelink.webLanguage';
const isLanguage = (value: unknown): value is Language => typeof value === 'string' && Object.hasOwn(messages, value);

export function detectLanguage(): Language {
  const browser = navigator.language || 'en';
  let language: string = browser.toLowerCase().startsWith('zh') ? 'zh-CN' : browser.split('-')[0];
  try { language = localStorage.getItem(STORAGE) || language; } catch { /* storage blocked */ }
  return isLanguage(language) ? language : 'en';
}

type I18n = { language: Language; setLanguage: (value: string) => void; t: (key: MessageKey | string) => string };
const Context = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setState] = useState<Language>(detectLanguage);
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  const setLanguage = useCallback((value: string) => {
    const next = isLanguage(value) ? value : 'en';
    try { localStorage.setItem(STORAGE, next); } catch { /* storage blocked */ }
    setState(next);
  }, []);
  const t = useCallback((key: string) => {
    const table = messages[language] as Record<string, string>, fallback = messages.en as Record<string, string>;
    return table[key] || fallback[key] || key;
  }, [language]);
  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useI18n(): I18n {
  const value = useContext(Context);
  if (!value) throw new Error('I18nProvider missing');
  return value;
}
