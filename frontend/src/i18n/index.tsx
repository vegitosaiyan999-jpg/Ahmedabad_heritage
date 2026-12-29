// Bilingual (English / Gujarati) i18n for Amdavad Heritage Trails.
// Language preference is remembered on the device (localStorage) so it
// survives restarts and works fully offline.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { en, type TranslationKey } from "./en";
import { gu } from "./gu";

export type Language = "en" | "gu";

const STORAGE_KEY = "aheritage-lang";

const dictionaries: Record<Language, Record<TranslationKey, string>> = {
  en: en as Record<TranslationKey, string>,
  gu,
};

interface LanguageContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  /** Translate a key, optionally interpolating {placeholders}. */
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readStoredLang(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "en" || stored === "gu") return stored;
  } catch {
    /* localStorage unavailable (private mode) — fall back to English. */
  }
  return "en";
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(readStoredLang);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore persistence failure */
    }
  }, []);

  useEffect(() => {
    // Keep the document language in sync for screen readers and hyphenation.
    document.documentElement.lang = lang === "gu" ? "gu" : "en";
  }, [lang]);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>): string => {
      let text = dictionaries[lang][key] ?? dictionaries.en[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          text = text.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
        }
      }
      return text;
    },
    [lang],
  );

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used inside <LanguageProvider>");
  return ctx;
}

/** Convenience: pick the right field from a bilingual record. */
export function useBilingual() {
  const { lang } = useLanguage();
  return useCallback(
    <T extends Record<string, unknown>>(record: T, base: keyof T): string | undefined => {
      const guKey = `${String(base)}_gu` as keyof T;
      const enKey = `${String(base)}_en` as keyof T;
      const preferred = lang === "gu" ? record[guKey] : record[enKey];
      const fallback = lang === "gu" ? record[enKey] : record[guKey];
      return (preferred as string) ?? (fallback as string) ?? undefined;
    },
    [lang],
  );
}