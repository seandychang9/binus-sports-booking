"use client";

import Link from "next/link";
import { ArrowUpRight, Clock3 } from "lucide-react";
import type { FacilityScheduleDTO } from "@/lib/booking-service";
import { LEVEL_DOT, summarise } from "@/lib/availability";
import { getSportMeta } from "@/lib/sports";
import { Reveal } from "@/components/motion/Reveal";
import { usePreferences } from "@/components/providers/PreferencesProvider";

// Quick-action facility cards: duotone sport badge, name, open-slot and next-free pills.
export function FacilityCards({ facilities, date }: { facilities: FacilityScheduleDTO[]; date: string }) {
  const { t } = usePreferences();
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {facilities.map((facility, i) => {
        const meta = getSportMeta(facility.name);
        const Icon = meta.icon;
        const day = summarise(date, [facility]);
        const nextFree = facility.slots.find((s) => s.status === "AVAILABLE")?.startTime;
        return (
          <Reveal as="li" key={facility.id} delay={i * 60}>
            <Link
              href={`/schedule?date=${date}&court=${encodeURIComponent(facility.id)}`}
              className="group flex h-full flex-col rounded-2xl border border-line bg-surface p-4 shadow-card transition-all hover:-translate-y-0.5 hover:border-brand/40 sm:p-5"
            >
              <span className="flex items-start justify-between gap-2">
                <span className={`flex h-12 w-12 items-center justify-center rounded-xl ${meta.tint}`}>
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <ArrowUpRight className="h-5 w-5 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
              <span className="mt-4 text-lg font-bold leading-tight">{meta.labelKey ? t(meta.labelKey) : facility.name}</span>
              <span className="mt-0.5 text-xs text-muted">{facility.type}</span>
              <span className="mt-4 flex flex-wrap gap-1.5 text-xs font-semibold">
                <span className="tabular inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1">
                  <span className={`h-2 w-2 rounded-full ${LEVEL_DOT[day.level]}`} aria-hidden="true" />
                  {day.open > 0 ? t("common.slotsOpen", { n: day.open, total: day.total }) : t("home.fullyBooked")}
                </span>
                {nextFree && (
                  <span className="tabular inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1">
                    <Clock3 className="h-3 w-3" aria-hidden="true" />
                    {nextFree}
                  </span>
                )}
              </span>
            </Link>
          </Reveal>
        );
      })}
    </ul>
  );
}
