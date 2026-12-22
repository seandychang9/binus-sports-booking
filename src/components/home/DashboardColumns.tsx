"use client";

import Link from "next/link";
import { ChevronRight, Info } from "lucide-react";
import type { UserBookingDTO } from "@/lib/booking-service";
import { formatDate, formatMonth } from "@/lib/format";
import type { HomeStats } from "@/lib/home-stats";
import { getSportMeta } from "@/lib/sports";
import { Reveal } from "@/components/motion/Reveal";
import { usePreferences } from "@/components/providers/PreferencesProvider";

// Maya pattern: a plain title above each white card, four across on desktop.
function Column({ title, delay, children }: { title: string; delay: number; children: React.ReactNode }) {
  return (
    <Reveal as="section" delay={delay} className="flex flex-col">
      <h2 className="mb-3 text-xl font-bold tracking-tight text-ink">{title}</h2>
      <div className="flex-1 rounded-2xl border border-line bg-surface shadow-card">{children}</div>
    </Reveal>
  );
}

// Timeline like Maya's Administration Calendar: date headings on a dotted rail.
export function MyCalendar({ bookings }: { bookings: UserBookingDTO[] }) {
  const { t, lang } = usePreferences();
  if (bookings.length === 0) {
    return (
      <div className="flex h-full flex-col items-start justify-center gap-3 p-6">
        <p className="text-muted">{t("home.nextNone")}</p>
        <Link href="/schedule" className="text-sm font-semibold text-brand hover:underline">
          {t("home.bookNow")}
        </Link>
      </div>
    );
  }
  const byDate = bookings.reduce<Record<string, UserBookingDTO[]>>(
    (groups, b) => ({ ...groups, [b.bookingDate]: [...(groups[b.bookingDate] ?? []), b] }),
    {}
  );
  return (
    <ol className="relative max-h-[360px] overflow-y-auto p-5 pl-11">
      <span className="absolute bottom-6 left-[27px] top-7 w-px bg-line" aria-hidden="true" />
      {Object.entries(byDate).map(([date, items]) => (
        <li key={date} className="relative mb-5 last:mb-0">
          <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-line ring-4 ring-surface" aria-hidden="true" />
          <p className="mb-2.5 font-bold">{formatDate(date, lang, "long")}</p>
          <ul className="space-y-2.5">
            {items.map((b) => {
              const meta = getSportMeta(b.facility.name);
              return (
                <li key={b.id}>
                  <Link href="/bookings" className="group flex items-center gap-3 rounded-md border border-line p-3 transition-colors hover:border-accent/60">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{meta.labelKey ? t(meta.labelKey) : b.facility.name}</span>
                      <span className="tabular block text-sm text-muted">{b.startTime}–{b.endTime} WIB</span>
                      <span className="tabular block font-mono text-xs text-muted">{b.bookingCode}</span>
                    </span>
                    <ChevronRight className="h-5 w-5 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );
}

export function ActivityCard({ stats, today }: { stats: HomeStats; today: string }) {
  const { t, lang } = usePreferences();
  const fav = stats.favourite ? getSportMeta(stats.favourite.name) : null;
  return (
    <div className="space-y-4 p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-lg font-semibold">{formatMonth(today, lang)}</p>
        <span className="tabular rounded-md bg-brand px-2.5 py-1 text-sm font-bold text-on-brand">
          {t("home.statFavHint", { n: stats.totalSessions })}
        </span>
      </div>
      <p className="flex items-start gap-3 rounded-lg bg-brand-soft p-4 text-[15px] text-ink">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
        {t("login.rule3")}
      </p>
      <dl className="grid grid-cols-2 divide-x divide-line rounded-lg border border-line">
        <div className="p-3.5">
          <dt className="text-xs font-bold uppercase tracking-wide text-muted">{t("home.statHours")}</dt>
          <dd className="tabular mt-1 text-xl font-bold">{stats.courtHoursThisMonth} {lang === "id" ? "jam" : "h"}</dd>
        </div>
        <div className="p-3.5">
          <dt className="text-xs font-bold uppercase tracking-wide text-muted">{t("home.statFav")}</dt>
          <dd className="mt-1 text-xl">{fav?.labelKey ? t(fav.labelKey) : (stats.favourite?.name ?? t("home.statFavNone"))}</dd>
        </div>
      </dl>
    </div>
  );
}

// Like Maya's Attendance Summary: a period line, then status boxes.
export function StatusSummary({
  counts,
  today,
}: {
  counts: { ACTIVE: number; COMPLETED: number; CANCELLED: number };
  today: string;
}) {
  const { t, lang } = usePreferences();
  const boxes = [
    { key: "ACTIVE" as const, tone: "text-ok" },
    { key: "COMPLETED" as const, tone: "text-brand" },
    { key: "CANCELLED" as const, tone: "text-accent-ink" },
  ];
  return (
    <div className="p-5">
      <p className="text-sm font-bold uppercase tracking-wide text-muted">{t("home.period")}</p>
      <p className="mt-1 text-xl font-semibold">{formatMonth(today, lang)}</p>
      <div className="mt-5 border-t border-line pt-5">
        <p className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">{t("home.statusLabel")}</p>
        <ul className="grid grid-cols-2 gap-3">
          {boxes.map(({ key, tone }) => (
            <li key={key} className="rounded-md border border-line">
              <Link href="/bookings" className="block p-3 transition-colors hover:bg-surface-2">
                <span className={`block border-b border-line pb-2 font-bold ${tone}`}>{t(`status.${key}`)}</span>
                <span className="tabular mt-2 block text-2xl font-bold">{counts[key]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export { Column };
