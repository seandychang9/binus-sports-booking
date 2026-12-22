"use client";

import { Moon, Sun } from "lucide-react";
import type { Lang } from "@/i18n/dictionaries";
import { usePreferences } from "@/components/providers/PreferencesProvider";

const LANGS: Lang[] = ["id", "en"];

// Segmented ID | EN switch, modelled on BINUS Maya's header control.
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const { lang, setLang, t } = usePreferences();
  return (
    <div
      role="group"
      aria-label={t("nav.language")}
      className={`flex h-9 items-center rounded-full border border-line bg-surface p-0.5 text-xs font-bold ${className}`}
    >
      {LANGS.map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => setLang(code)}
          aria-pressed={lang === code}
          className={`h-full min-w-10 cursor-pointer rounded-full px-2.5 uppercase transition-colors ${
            lang === code ? "bg-accent text-on-accent" : "text-muted hover:text-ink"
          }`}
        >
          {code}
        </button>
      ))}
    </div>
  );
}

export function ThemeButton({ className = "" }: { className?: string }) {
  const { theme, toggleTheme, t } = usePreferences();
  const label = theme === "dark" ? t("nav.theme.light") : t("nav.theme.dark");
  const Icon = theme === "dark" ? Sun : Moon;
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={`h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-muted hover:text-ink ${
        className || "inline-flex"
      }`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
