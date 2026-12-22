"use client";

import { useState } from "react";
import type { UserRole } from "@prisma/client";
import type { DailyScheduleDTO, UserBookingDTO } from "@/lib/booking-service";
import type { JakartaNow } from "@/lib/datetime";
import type { HomeStats } from "@/lib/home-stats";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { ActivityCard, Column, MyCalendar, StatusSummary } from "./DashboardColumns";
import { FacilityCards } from "./FacilityCards";
import { HomeBanner } from "./HomeBanner";

interface HomeClientProps {
  user: { fullName: string; campusId: string; role: UserRole };
  now: JakartaNow;
  stats: HomeStats;
  counts: { ACTIVE: number; COMPLETED: number; CANCELLED: number };
  upcoming: UserBookingDTO[];
  days: { today: DailyScheduleDTO; tomorrow: DailyScheduleDTO };
}

type DayTab = "today" | "tomorrow";

function isDayOver(day: DailyScheduleDTO): boolean {
  return day.facilities.every((f) => f.slots.every((s) => s.status === "PAST" || s.status === "CLOSED"));
}

export function HomeClient({ user, now, stats, counts, upcoming, days }: HomeClientProps) {
  const { t } = usePreferences();
  // After closing time "today" has nothing bookable, so start on tomorrow.
  const [tab, setTab] = useState<DayTab>(isDayOver(days.today) ? "tomorrow" : "today");
  const day = days[tab];

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 pt-5 sm:px-6 md:pt-8">
      <HomeBanner user={user} now={now} next={upcoming[0] ?? null} />

      <section aria-labelledby="facilities-title">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 id="facilities-title" className="text-xl font-bold tracking-tight">
            {t("home.colCourts")}
          </h2>
          <div role="tablist" aria-label={t("home.colCourts")} className="flex rounded-full border border-line bg-surface p-1">
            {(["today", "tomorrow"] as const).map((key) => (
              <button
                key={key}
                role="tab"
                type="button"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`h-9 cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors ${
                  tab === key ? "bg-accent text-on-accent" : "text-muted hover:text-ink"
                }`}
              >
                {key === "today" ? t("common.today") : t("home.tabTomorrow")}
              </button>
            ))}
          </div>
        </div>
        <FacilityCards facilities={day.facilities} date={day.date} />
      </section>

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <Column title={t("home.colCalendar")} delay={0}>
          <MyCalendar bookings={upcoming} />
        </Column>
        <Column title={t("home.colActivity")} delay={80}>
          <ActivityCard stats={stats} today={now.date} />
        </Column>
        <Column title={t("home.colStatus")} delay={160}>
          <StatusSummary counts={counts} today={now.date} />
        </Column>
      </div>
    </div>
  );
}
