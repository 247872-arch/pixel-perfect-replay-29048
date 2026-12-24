import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { DICT, type DictKey } from "./i18n-dict";

export type Lang = "en" | "ar";
export type Translate = (key: DictKey, vars?: Record<string, string | number>) => string;

type I18n = { lang: Lang; dir: "ltr" | "rtl"; setLang: (lang: Lang) => void; t: Translate };

const STORAGE_KEY = "pavedesign.lang";
const I18nContext = createContext<I18n | null>(null);

export function translate(lang: Lang, key: DictKey, vars?: Record<string, string | number>): string {
  const entry = DICT[key];
  let text: string = lang === "ar" ? entry[1] : entry[0];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) text = text.split(`{${k}}`).join(String(v));
  }
  return text;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  // The server always renders English; the saved choice is applied after hydration.
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "ar") setLangState("ar");
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    window.localStorage.setItem(STORAGE_KEY, next);
  }, []);

  const value = useMemo<I18n>(
    () => ({
      lang,
      dir: lang === "ar" ? "rtl" : "ltr",
      setLang,
      t: (key, vars) => translate(lang, key, vars),
    }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}
