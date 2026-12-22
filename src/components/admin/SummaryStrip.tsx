"use client";

import { CalendarCheck, CheckCheck, LandPlot, Users } from "lucide-react";
import type { AdminFacilityDTO, AdminReportDTO, AdminUserDTO } from "@/lib/admin-service";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { formatCount } from "./format";

interface SummaryStripProps {
  todayReport: AdminReportDTO;
  facilities: AdminFacilityDTO[];
  users: AdminUserDTO[];
}

// Today's numbers come from the report rendered with the page; facility and user counts
// follow the live lists so they update after edits in the other tabs.
export function SummaryStrip({ todayReport, facilities, users }: SummaryStripProps) {
  const { t, lang } = usePreferences();
  const activeFacilities = facilities.filter((f) => f.isActive).length;
  const unverified = users.filter((u) => !u.isVerified).length;

  const tiles = [
    {
      icon: CalendarCheck,
      label: t("admin.summary.activeToday"),
      value: formatCount(todayReport.totalActive, lang),
      unit: "",
      hint: t("admin.summary.activeTodayHint", { n: todayReport.totalBookings }),
      tone: "bg-accent-soft",
      iconTone: "text-accent-ink",
    },
    {
      icon: CheckCheck,
      label: t("admin.summary.completedToday"),
      value: formatCount(todayReport.totalCompleted, lang),
      unit: "",
      hint: t("admin.summary.cancelledHint", { n: todayReport.totalCancelled }),
      tone: "bg-brand-soft",
      iconTone: "text-brand",
    },
    {
      icon: LandPlot,
      label: t("admin.summary.facilities"),
      value: formatCount(activeFacilities, lang),
      unit: `/ ${formatCount(facilities.length, lang)}`,
      hint: t("admin.summary.facilitiesHint"),
      tone: "bg-ok-soft",
      iconTone: "text-ok",
    },
    {
      icon: Users,
      label: t("admin.summary.users"),
      value: formatCount(users.length, lang),
      unit: "",
      hint: t("admin.summary.unverifiedHint", { n: unverified }),
      tone: "border border-line bg-surface",
      iconTone: "text-muted",
    },
  ];

  return (
    <section aria-labelledby="admin-summary-title">
      <h2 id="admin-summary-title" className="sr-only">
        {t("admin.summary.title")}
      </h2>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(({ icon: Icon, label, value, unit, hint, tone, iconTone }) => (
          <li key={label} className={`min-w-0 rounded-2xl p-4 ${tone}`}>
            <Icon className={`h-5 w-5 ${iconTone}`} aria-hidden="true" />
            <p className="mt-3 text-sm text-muted">{label}</p>
            <p className="tabular mt-0.5 truncate text-3xl font-bold leading-none">
              {value}
              {unit && <span className="ml-1 text-lg font-semibold text-muted">{unit}</span>}
            </p>
            <p className="mt-1 truncate text-xs text-muted">{hint}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
