"use client";

import type { FacilityScheduleDTO, ScheduleSlotDTO } from "@/lib/booking-service";
import { getSportMeta } from "@/lib/sports";
import { Ball } from "@/components/landing/court/Balls";
import type { SportId } from "@/components/landing/court/sports";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { isSlotClickable, SLOT_STYLE } from "./slotStyles";

function sportIdFromName(name: string): SportId | null {
  const lower = name.toLowerCase();
  if (lower.includes("basketball")) return "basketball";
  if (lower.includes("volleyball")) return "volleyball";
  if (lower.includes("badminton")) return "badminton";
  if (lower.includes("futsal")) return "futsal";
  return null;
}

interface SlotMatrixProps {
  facilities: FacilityScheduleDTO[];
  currentHour: string | null; // "HH" of campus time when viewing today
  busy: boolean;
  onPick: (facility: FacilityScheduleDTO, slot: ScheduleSlotDTO) => void;
}

// Rows are times, columns are courts: one glance answers "what's free at 16:00?".
// Courts can have different hours (overrides), so rows are the union of all start times.
export function SlotMatrix({ facilities, currentHour, busy, onPick }: SlotMatrixProps) {
  const { t } = usePreferences();
  const times = [...new Set(facilities.flatMap((f) => f.slots.map((s) => s.startTime)))].sort();
  const lookup = new Map(
    facilities.map((f) => [f.id, new Map(f.slots.map((s) => [s.startTime, s]))])
  );

  if (times.length === 0) {
    return (
      <p className="rounded-3xl border border-dashed border-line p-10 text-center text-sm text-muted">
        {t("schedule.noSlots")}
      </p>
    );
  }

  const columns = `3.5rem repeat(${facilities.length}, minmax(4.25rem, 1fr))`;

  return (
    <div
      role="grid"
      aria-busy={busy}
      aria-label={t("schedule.title")}
      className={`overflow-clip rounded-2xl border border-[#E5DDD0] bg-white transition-opacity dark:border-white/10 dark:bg-[#111D2C] ${
        busy ? "opacity-60" : ""
      }`}
    >
      <div
        role="row"
        className="sticky top-[76px] z-10 grid gap-1.5 border-b border-[#E5DDD0] bg-white/95 p-2 backdrop-blur-sm sm:gap-2 sm:p-3 dark:border-white/10 dark:bg-[#111D2C]/95"
        style={{ gridTemplateColumns: columns }}
      >
        <span role="columnheader" className="self-end pb-1 text-xs font-semibold text-muted">
          {t("schedule.time")}
        </span>
        {facilities.map((facility) => {
          const meta = getSportMeta(facility.name);
          const Icon = meta.icon;
          const sport = sportIdFromName(facility.name);
          return (
            <span
              role="columnheader"
              key={facility.id}
              className="group flex min-w-0 flex-col items-center gap-1.5 text-center"
            >
              {sport ? (
                <span className="h-12 w-12 shrink-0 sm:h-14 sm:w-14" aria-hidden="true">
                  <Ball sport={sport} />
                </span>
              ) : (
                <span className={`flex h-8 w-8 items-center justify-center rounded-full ${meta.tint}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              )}
              <span className="w-full truncate text-xs font-bold sm:text-sm">
                {meta.labelKey ? t(meta.labelKey) : facility.name}
              </span>
            </span>
          );
        })}
      </div>

      <div className="divide-y divide-line/60">
        {times.map((time) => {
          const isNow = currentHour !== null && time.startsWith(currentHour);
          return (
            <div
              role="row"
              key={time}
              className={`grid gap-1.5 px-2 py-1.5 sm:gap-2 sm:px-3 ${isNow ? "bg-accent-soft/60" : ""}`}
              style={{ gridTemplateColumns: columns }}
            >
              <span role="rowheader" className="tabular flex items-center font-display text-lg font-bold">
                {time}
              </span>
              {facilities.map((facility) => {
                const slot = lookup.get(facility.id)?.get(time);
                if (!slot) {
                  return <span role="gridcell" key={facility.id} className="h-11" aria-hidden="true" />;
                }
                const clickable = isSlotClickable(slot.status);
                const name = getSportMeta(facility.name).labelKey;
                return (
                  <span role="gridcell" key={facility.id}>
                    <button
                      type="button"
                      disabled={!clickable || busy}
                      onClick={() => onPick(facility, slot)}
                      title={slot.status === "USER_CONFLICT" ? t("schedule.conflictHint") : undefined}
                      aria-label={`${name ? t(name) : facility.name} ${slot.startTime}-${slot.endTime}: ${t(`schedule.state.${slot.status}`)}`}
                      className={`flex h-11 w-full items-center justify-center rounded-xl border px-1 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F92] ${SLOT_STYLE[slot.status]}`}
                    >
                      <span className="truncate">{t(`schedule.state.${slot.status}`)}</span>
                    </button>
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
