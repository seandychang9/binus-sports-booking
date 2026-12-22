"use client";

import type { FacilityScheduleDTO, ScheduleSlotDTO } from "@/lib/booking-service";
import { Ball } from "@/components/landing/court/Balls";
import type { SportId } from "@/components/landing/court/sports";
import { getSportMeta } from "@/lib/sports";
import { usePreferences } from "@/components/providers/PreferencesProvider";

function sportIdFromName(name: string): SportId | null {
  const lower = name.toLowerCase();
  if (lower.includes("basketball")) return "basketball";
  if (lower.includes("volleyball")) return "volleyball";
  if (lower.includes("badminton")) return "badminton";
  if (lower.includes("futsal")) return "futsal";
  return null;
}

interface AgendaListProps {
  facilities: FacilityScheduleDTO[];
  busy: boolean;
  onPick: (facility: FacilityScheduleDTO, slot: ScheduleSlotDTO) => void;
}

interface AgendaEntry {
  facility: FacilityScheduleDTO;
  slot: ScheduleSlotDTO;
}

interface AgendaSection {
  key: string;
  title: string;
  subtitle?: string;
  items: AgendaEntry[];
}

function daypartKey(startTime: string): "morning" | "midday" | "afternoon" {
  const hour = Number(startTime.slice(0, 2));
  if (hour < 11) return "morning";
  if (hour < 15) return "midday";
  return "afternoon";
}

/**
 * Antislop-crafted schedule ledger:
 * - Multi-court view groups courts inside shared hourly sections so the same time isn't repeated 4x.
 * - Single-court view groups hours into Morning / Midday / Late Afternoon sections.
 */
export function AgendaList({ facilities, busy, onPick }: AgendaListProps) {
  const { t, lang } = usePreferences();

  const rows: AgendaEntry[] = facilities.flatMap((facility) =>
    facility.slots.filter((s) => s.status !== "PAST").map((slot) => ({ facility, slot }))
  );
  rows.sort((a, b) => a.slot.startTime.localeCompare(b.slot.startTime));

  if (rows.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-[#DFD7C8] p-10 text-center text-sm text-[#4A5568] dark:border-white/15 dark:text-[#A6B4C4]">
        {t("agenda.empty")}
      </p>
    );
  }

  const singleCourt = facilities.length === 1;
  const sections: AgendaSection[] = [];

  if (singleCourt) {
    const labels = {
      morning: {
        title: lang === "id" ? "Pagi" : "Morning",
        subtitle: "06:00 - 11:00 WIB",
      },
      midday: {
        title: lang === "id" ? "Siang" : "Midday",
        subtitle: "11:00 - 15:00 WIB",
      },
      afternoon: {
        title: lang === "id" ? "Sore" : "Late afternoon",
        subtitle: "15:00 - 19:00 WIB",
      },
    } as const;

    const map = new Map<string, AgendaSection>();
    for (const entry of rows) {
      const key = daypartKey(entry.slot.startTime);
      let section = map.get(key);
      if (!section) {
        section = { key, title: labels[key].title, subtitle: labels[key].subtitle, items: [] };
        map.set(key, section);
        sections.push(section);
      }
      section.items.push(entry);
    }
  } else {
    const map = new Map<string, AgendaSection>();
    for (const entry of rows) {
      const key = entry.slot.startTime;
      let section = map.get(key);
      if (!section) {
        section = {
          key,
          title: `${entry.slot.startTime} - ${entry.slot.endTime} WIB`,
          items: [],
        };
        map.set(key, section);
        sections.push(section);
      }
      section.items.push(entry);
    }
  }

  return (
    <div className={`space-y-4 ${busy ? "opacity-60" : ""}`} aria-busy={busy}>
      {sections.map((section) => {
        const openCount = section.items.filter((i) => i.slot.status === "AVAILABLE").length;
        return (
          <section
            key={section.key}
            aria-label={section.title}
            className="overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white dark:border-white/10 dark:bg-[#111D2C]"
          >
            {/* Section anchor header */}
            <header className="flex items-center justify-between gap-3 border-b border-[#EFE8DC] bg-[#FAF5E8]/65 px-4 py-2.5 dark:border-white/10 dark:bg-white/[0.03]">
              <div className="flex items-baseline gap-2">
                <h3 className="text-sm font-extrabold tracking-tight tabular-nums text-[#101A29] dark:text-[#F5F2EB]">
                  {section.title}
                </h3>
                {section.subtitle && (
                  <span className="text-xs font-medium tabular-nums text-[#4A5568] dark:text-[#A6B4C4]">
                    {section.subtitle}
                  </span>
                )}
              </div>
              <span
                className={`tabular-nums rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  openCount > 0
                    ? "bg-[#EBF5EE] text-[#14532D] dark:bg-[#0F2922] dark:text-[#A7F3D0]"
                    : "bg-[#F1ECE2] text-[#4A5568] dark:bg-white/10 dark:text-[#A6B4C4]"
                }`}
              >
                {openCount > 0
                  ? lang === "id"
                    ? `${openCount} tersedia`
                    : `${openCount} open`
                  : lang === "id"
                    ? "Penuh"
                    : "Full"}
              </span>
            </header>

            {/* Hairline-divided rows inside the section */}
            <ul className="divide-y divide-[#EFE8DC] dark:divide-white/10">
              {section.items.map(({ facility, slot }) => {
                const meta = getSportMeta(facility.name);
                const sport = sportIdFromName(facility.name);
                const name = meta.labelKey ? t(meta.labelKey) : facility.name;
                const actionable = slot.status === "AVAILABLE" || slot.status === "BOOKED_BY_YOU";

                const primaryLabel = singleCourt
                  ? `${slot.startTime} - ${slot.endTime}`
                  : name;

                const subLabel =
                  slot.status === "BOOKED_BY_YOU" && slot.bookingCode
                    ? slot.bookingCode
                    : slot.status === "AVAILABLE"
                      ? lang === "id"
                        ? "Tersedia"
                        : "Available"
                      : t(`schedule.state.${slot.status}`);

                return (
                  <li
                    key={`${facility.id}-${slot.startTime}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#FAF5E8]/45 dark:hover:bg-white/[0.02]"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      {sport && (
                        <span className="h-9 w-9 shrink-0" aria-hidden="true">
                          <Ball sport={sport} />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-bold leading-snug tabular-nums text-[#101A29] dark:text-[#F5F2EB]">
                          {primaryLabel}
                        </p>
                        <p className="mt-0.5 truncate text-xs font-medium text-[#4A5568] dark:text-[#A6B4C4]">
                          {subLabel}
                        </p>
                      </div>
                    </div>

                    {actionable ? (
                      <button
                        type="button"
                        onClick={() => onPick(facility, slot)}
                        disabled={busy}
                        className={`min-h-[44px] shrink-0 cursor-pointer rounded-xl px-4 text-xs font-bold transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F92] ${
                          slot.status === "AVAILABLE"
                            ? "bg-[#005F92] text-white hover:bg-[#004A73] dark:bg-[#F3A823] dark:text-[#101A29] dark:hover:bg-[#F7B742]"
                            : "border border-[#005F92]/35 text-[#005F92] hover:bg-[#005F92]/10 dark:border-[#F3A823]/40 dark:text-[#F3A823]"
                        }`}
                      >
                        {slot.status === "AVAILABLE" ? t("agenda.book") : t("agenda.manage")}
                      </button>
                    ) : (
                      <span className="shrink-0 rounded-lg bg-[#F1ECE2] px-2.5 py-1.5 text-xs font-semibold text-[#4A5568] dark:bg-white/10 dark:text-[#A6B4C4]">
                        {t(`schedule.state.${slot.status}`)}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
