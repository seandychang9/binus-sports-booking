"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { LanguageSwitch } from "@/components/shell/PreferenceControls";
import { BinusSportLogo } from "@/components/brand/BinusSportLogo";

// Floating pill bar, as in the reference video.
export function LandingNav() {
  const { t } = usePreferences();
  return (
    <header className="fixed inset-x-0 top-3 z-50 px-3 sm:top-5">
      <nav
        aria-label="Main"
        className="mx-auto flex h-14 max-w-5xl items-center gap-2 rounded-full border border-line/80 bg-surface/85 pl-5 pr-2 shadow-[0_8px_30px_rgb(20_30_45/0.08)] backdrop-blur-xl"
      >
        <Link href="/" className="shrink-0">
          <BinusSportLogo height={24} />
        </Link>
        <div className="ml-6 hidden items-center gap-1 md:flex">
          <Link href="/login" className="rounded-full px-3.5 py-2 text-sm text-muted hover:text-ink">
            {t("landing.nav.how")}
          </Link>
          <Link href="/login?next=%2Fschedule" className="rounded-full px-3.5 py-2 text-sm text-muted hover:text-ink">
            {t("landing.nav.courts")}
          </Link>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <LanguageSwitch className="hidden sm:flex" />
          <Link href="/login" className="hidden h-10 items-center rounded-full px-4 text-sm font-semibold text-ink hover:bg-surface-2 sm:inline-flex">
            {t("landing.nav.signIn")}
          </Link>
          <Link
            href="/login?next=%2Fschedule%3Fbook%3D1"
            className="group inline-flex h-10 items-center gap-2 rounded-full bg-[#1b1d21] pl-4 pr-3 text-sm font-semibold text-white dark:bg-accent dark:text-on-accent"
          >
            {t("landing.nav.book")}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </div>
      </nav>
    </header>
  );
}
