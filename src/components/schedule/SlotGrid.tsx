"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { FacilityScheduleDTO, ScheduleSlotDTO } from "@/lib/booking-service";
import { getSportMeta } from "@/lib/sports";
import { Ball } from "@/components/landing/court/Balls";
import type { SportId } from "@/components/landing/court/sports";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { isSlotClickable, SLOT_STYLE } from "./slotStyles";

interface SlotGridProps {
  facility: FacilityScheduleDTO;
  busy: boolean;
  onPick: (facility: FacilityScheduleDTO, slot: ScheduleSlotDTO) => void;
}

function sportIdFromName(name: string): SportId | null {
  const lower = name.toLowerCase();
  if (lower.includes("basketball")) return "basketball";
  if (lower.includes("volleyball")) return "volleyball";
  if (lower.includes("badminton")) return "badminton";
  if (lower.includes("futsal")) return "futsal";
  return null;
}

// Single-court view: warm card with 3D-rendered sport icon and tactile staggered time-slot cards.
export function SlotGrid({ facility, busy, onPick }: SlotGridProps) {
  const { t } = usePreferences();
  const prefersReduced = useReducedMotion();
  const meta = getSportMeta(facility.name);
  const Icon = meta.icon;
  const sport = sportIdFromName(facility.name);
  const open = facility.slots.filter((s) => s.isAvailable).length;

  return (
    <section
      className={`overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white dark:border-white/10 dark:bg-[#111D2C] ${busy ? "opacity-60" : ""}`}
      aria-busy={busy}
    >
      <div className="group flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DDD0] px-4 py-3.5 sm:px-5 dark:border-white/10">
        <div className="flex items-center gap-3.5">
          {sport ? (
            <span className="h-14 w-14 shrink-0 sm:h-16 sm:w-16" aria-hidden="true">
              <Ball sport={sport} />
            </span>
          ) : (
            <Icon className="h-7 w-7 text-muted" aria-hidden="true" />
          )}
          <div>
            <h2 className="text-base font-bold tracking-tight text-[#111C2D] dark:text-[#F5F2EB]">
              {meta.labelKey ? t(meta.labelKey) : facility.name}
            </h2>
            <p className="text-xs text-[#4A5568] dark:text-[#A6B4C4]">
              {facility.openingTime} - {facility.closingTime} WIB
            </p>
          </div>
        </div>
        {!facility.isClosed && (
          <span className="tabular-nums rounded-full bg-[#EBF5EE] px-2.5 py-1 text-xs font-semibold text-[#14532D] dark:bg-[#0F2922] dark:text-[#A7F3D0]">
            {t("common.slotsOpen", { n: open, total: facility.slots.length })}
          </span>
        )}
      </div>

      {facility.slots.length === 0 ? (
        <p className="p-8 text-center text-sm text-[#4A5568] dark:text-[#A6B4C4]">
          {facility.isClosed ? t("schedule.closedDay") : t("schedule.noSlots")}
        </p>
      ) : (
        <motion.ul
          key={`${facility.id}-${facility.slots[0]?.startTime ?? ""}`}
          initial={prefersReduced ? false : "hidden"}
          animate="show"
          variants={{
            hidden: {},
            show: { transition: { staggerChildren: 0.018 } },
          }}
          className="grid grid-cols-1 gap-2.5 p-4 min-[420px]:grid-cols-2 sm:grid-cols-3 sm:p-5"
        >
          {facility.slots.map((slot) => {
            const clickable = isSlotClickable(slot.status) && !busy;
            return (
              <motion.li
                key={slot.startTime}
                variants={{
                  hidden: { opacity: 0, y: 8 },
                  show: {
                    opacity: 1,
                    y: 0,
                    transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
                  },
                }}
              >
                <button
                  type="button"
                  disabled={!clickable}
                  onClick={() => onPick(facility, slot)}
                  title={slot.status === "USER_CONFLICT" ? t("schedule.conflictHint") : undefined}
                  className={`flex min-h-[58px] w-full flex-col items-start justify-center rounded-xl border px-3.5 py-2.5 text-left tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F92] ${
                    clickable ? "hover:-translate-y-0.5 active:translate-y-0" : ""
                  } ${SLOT_STYLE[slot.status]}`}
                >
                  <span className="text-sm font-bold">
                    {slot.startTime} - {slot.endTime}
                  </span>
                  <span className="mt-0.5 text-xs font-medium">
                    {t(`schedule.state.${slot.status}`)}
                  </span>
                </button>
              </motion.li>
            );
          })}
        </motion.ul>
      )}
    </section>
  );
}
