"use client";

import type { FacilityScheduleDTO } from "@/lib/booking-service";
import { formatDate } from "@/lib/format";
import { getSportMeta, HALL_PHOTO } from "@/lib/sports";
import { usePreferences } from "@/components/providers/PreferencesProvider";

interface WizardSidebarProps {
  facility: FacilityScheduleDTO | null;
  date: string;
  time: string | null;
  endTime: string | null;
  matchFormatLabel?: string | null;
  playersSummary?: string | null;
}

// BINUS Maya blue summary rail: hall/court photo, brand heading, and running booking summary.
export function WizardSidebar({
  facility,
  date,
  time,
  endTime,
  matchFormatLabel,
  playersSummary,
}: WizardSidebarProps) {
  const { t, lang } = usePreferences();
  const meta = facility ? getSportMeta(facility.name, 700) : null;
  const photo = meta?.photo ?? HALL_PHOTO(700);

  const summary = [
    { label: t("wizard.s1"), value: facility ? (meta?.labelKey ? t(meta.labelKey) : facility.name) : null },
    ...(matchFormatLabel
      ? [
          {
            label: t("wizard.formatLabel"),
            value: playersSummary ? `${matchFormatLabel} · ${playersSummary}` : matchFormatLabel,
          },
        ]
      : []),
    { label: t("schedule.date"), value: formatDate(date, lang, "short") },
    { label: t("wizard.s2Time"), value: time && endTime ? `${time} - ${endTime} WIB` : null },
  ];

  return (
    <aside className="flex shrink-0 flex-col gap-3 bg-[linear-gradient(160deg,#0098DB_0%,#0066A4_52%,#003B73_100%)] px-5 py-4 text-white md:w-[268px] md:gap-6 md:p-6">
      <div className="hidden aspect-[4/3] overflow-hidden rounded-xl ring-1 ring-white/20 md:block">
        {/* eslint-disable-next-line @next/next/no-img-element -- remote stock photo */}
        <img
          key={photo}
          src={photo}
          alt=""
          width={700}
          height={525}
          className="anim-fade h-full w-full object-cover"
        />
      </div>

      <div>
        <p className="inline-flex items-center gap-[0.35em] text-[11px] font-extrabold uppercase tracking-[0.18em]">
          <span className="text-white/90">BINUS</span>
          <span className="text-[#F3A823]">SPORT</span>
        </p>
        <p className="mt-1 text-2xl font-bold tracking-tight">{t("schedule.title")}</p>
        <p className="mt-1 text-xs text-white/80">Multipurpose Hall BINUS @Malang</p>
      </div>

      <dl className="mt-auto space-y-3 border-t border-white/20 pt-5">
        {summary.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-2 md:block">
            <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/80">{row.label}</dt>
            <dd className="tabular mt-0.5 text-sm font-semibold text-white">{row.value ?? "-"}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
