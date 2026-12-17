import React, { createContext, useContext, useEffect, useMemo } from 'react';
import type { LanguageCode } from '../types/app';
import { en, type TranslationKey } from './en';
import { fa } from './fa';

const DICTIONARIES: Record<LanguageCode, Record<TranslationKey, string>> = { en, fa };

export interface I18nContextValue {
  language: LanguageCode;
  dir: 'ltr' | 'rtl';
  isRtl: boolean;
  setLanguage: (lang: LanguageCode) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export interface I18nProviderProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  children: React.ReactNode;
}

export const I18nProvider: React.FC<I18nProviderProps> = ({
  language,
  onChangeLanguage,
  children,
}) => {
  const dir: 'ltr' | 'rtl' = language === 'fa' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = language;
  }, [dir, language]);

  const value = useMemo<I18nContextValue>(() => {
    const dict = DICTIONARIES[language];
    return {
      language,
      dir,
      isRtl: dir === 'rtl',
      setLanguage: onChangeLanguage,
      t: (key, vars) => {
        let template = dict[key] ?? en[key] ?? key;
        if (vars) {
          for (const [k, v] of Object.entries(vars)) {
            template = template.replace(new RegExp(`\\{\\{${k}\\}\\}`, 'g'), String(v));
          }
        }
        return template;
      },
    };
  }, [language, dir, onChangeLanguage]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside I18nProvider');
  }
  return ctx;
}

/**
 * Keeps AFTER FREAM brand name, codecs (H.264/H.265/AV1/NVENC), resolutions (1080p/4K),
 * and FPS untranslated with crisp LTR rendering inside RTL Persian layouts.
 */
export const LtrToken: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <span dir="ltr" className={`inline-block ${className}`}>
    {children}
  </span>
);
