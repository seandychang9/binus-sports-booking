"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import {
  dictionaries,
  translate,
  type DictKey,
  type Lang,
} from "@/i18n/dictionaries";

type Theme = "light" | "dark";

interface PreferencesValue {
  lang: Lang;
  theme: Theme;
  setLang: (lang: Lang) => void;
  toggleTheme: () => void;
  t: (key: DictKey, vars?: Record<string, string | number>) => string;
}

const PreferencesContext = createContext<PreferencesValue | null>(null);

const ONE_YEAR = 60 * 60 * 24 * 365;

function writeCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
}

export function PreferencesProvider({
  initialLang,
  initialTheme,
  children,
}: {
  initialLang: Lang;
  initialTheme: Theme;
  children: React.ReactNode;
}) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const [theme, setTheme] = useState<Theme>(initialTheme);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    writeCookie("lang", next);
    document.documentElement.lang = next;
  }, []);

  const toggleTheme = useCallback(() => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    writeCookie("theme", next);
    document.documentElement.classList.toggle("dark", next === "dark");
  }, [theme]);

  const value = useMemo<PreferencesValue>(() => {
    const dict = dictionaries[lang];
    return {
      lang,
      theme,
      setLang,
      toggleTheme,
      t: (key, vars) => translate(dict, key, vars),
    };
  }, [lang, theme, setLang, toggleTheme]);

  return (
    <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesValue {
  const value = useContext(PreferencesContext);
  if (!value) {
    throw new Error("usePreferences must be used inside <PreferencesProvider>.");
  }
  return value;
}
