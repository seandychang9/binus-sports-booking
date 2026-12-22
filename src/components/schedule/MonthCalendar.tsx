"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, LayoutGrid, List } from "lucide-react";
import { LEVEL_DOT, type AvailabilityLevel, type DayAvailability } from "@/lib/availability";
import { formatMonth } from "@/lib/format";
import { usePreferences } from "@/components/providers/PreferencesProvider";

export type ScheduleView = "grid" | "agenda";

interface MonthCalendarProps {
  month: string; // YYYY-MM
  days: DayAvailability[];
  selected: string;
  today: string;
  busy: boolean;
  view: ScheduleView;
  onView: (view: ScheduleView) => void;
  onSelect: (date: string) => void;
  onMonth: (month: string) => void;
}

const LOCALE = { id: "id-ID", en: "en-GB" } as const;

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

// BINUSMAYA mobile schedule pattern: month dropdown, Today pill, view switch, then a
// Monday-first month grid with a cyan selected circle and an availability dot per day.
export function MonthCalendar(props: MonthCalendarProps) {
  const { month, days, selected, today, busy, view, onView, onSelect, onMonth } = props;
  const { t, lang } = usePreferences();
  const thisMonth = today.slice(0, 7);
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(thisMonth, i));
  if (!months.includes(month)) months.unshift(month);

  const [y, m] = month.split("-").map(Number);
  const leading = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Monday = 0
  const cells: (DayAvailability | null)[] = [...Array<null>(leading).fill(null), ...days];
  while (cells.length % 7) cells.push(null);

  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(LOCALE[lang], { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 5 + i)))
  );

  const legend: { level: AvailabilityLevel; label: string }[] = [
    { level: "high", label: t("cal.plenty") },
    { level: "low", label: t("cal.limited") },
    { level: "none", label: t("cal.none") },
  ];

  const [monthOpen, setMonthOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const monthIndex = months.indexOf(month);
  const canPrev = monthIndex > 0;
  const canNext = monthIndex >= 0 && monthIndex < months.length - 1;

  useEffect(() => {
    if (!monthOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMonthOpen(false);
    }
    function onClick(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setMonthOpen(false);
      }
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [monthOpen]);

  return (
    <section
      className="rounded-2xl border border-[#E5DDD0] bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-[#111D2C]"
      aria-busy={busy}
    >
      <div className="flex items-center justify-between gap-2">
        <div ref={popoverRef} className="relative">
          <button
            type="button"
            disabled={busy}
            aria-expanded={monthOpen}
            aria-haspopup="listbox"
            onClick={() => setMonthOpen((v) => !v)}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-base font-semibold capitalize tracking-tight text-[#111C2D] transition-colors hover:bg-[#F3EDE2] disabled:cursor-default disabled:opacity-50 dark:text-[#F5F2EB] dark:hover:bg-white/10"
          >
            <span>{formatMonth(`${month}-01`, lang)}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-muted transition-transform duration-150 ${monthOpen ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>

          {monthOpen && (
            <div
              role="listbox"
              aria-label={t("schedule.month")}
              className="absolute left-0 top-full z-30 mt-2 w-64 rounded-2xl border border-slate-200/80 bg-white/95 p-3 shadow-lg backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95"
            >
              <div className="grid grid-cols-2 gap-1.5">
                {months.map((mo) => {
                  const active = mo === month;
                  return (
                    <button
                      key={mo}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        onMonth(mo);
                        setMonthOpen(false);
                      }}
                      className={`flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs capitalize transition-colors ${
                        active
                          ? "bg-[#005F92] font-semibold text-white"
                          : "font-medium text-ink hover:bg-[#F3EDE2] dark:hover:bg-white/10"
                      }`}
                    >
                      <span className="truncate">{formatMonth(`${mo}-01`, lang)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelect(today)}
            disabled={busy || selected === today}
            className="h-9 cursor-pointer rounded-lg border border-[#E5DDD0] px-2.5 text-xs font-semibold text-[#111C2D] transition-colors hover:bg-[#F3EDE2] disabled:cursor-default disabled:opacity-50 dark:border-white/12 dark:text-[#F5F2EB] dark:hover:bg-white/10"
          >
            {t("common.today")}
          </button>
          <button
            type="button"
            aria-label="Previous month"
            disabled={busy || !canPrev}
            onClick={() => canPrev && onMonth(months[monthIndex - 1])}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#E5DDD0] text-[#111C2D] transition-colors hover:bg-[#F3EDE2] disabled:cursor-default disabled:opacity-40 dark:border-white/12 dark:text-[#F5F2EB] dark:hover:bg-white/10"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Next month"
            disabled={busy || !canNext}
            onClick={() => canNext && onMonth(months[monthIndex + 1])}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#E5DDD0] text-[#111C2D] transition-colors hover:bg-[#F3EDE2] disabled:cursor-default disabled:opacity-40 dark:border-white/12 dark:text-[#F5F2EB] dark:hover:bg-white/10"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-3 flex justify-end">
        <div role="group" aria-label={t("schedule.view")} className="flex rounded-full border border-[#E5DDD0] bg-[#F7F4EE] p-1 dark:border-white/12 dark:bg-[#0B1420]">
          {(["grid", "agenda"] as const).map((v) => {
            const Icon = v === "grid" ? LayoutGrid : List;
            return (
              <button
                key={v}
                type="button"
                onClick={() => onView(v)}
                aria-pressed={view === v}
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors ${
                  view === v
                    ? "bg-[#E88D14] text-[#111C2D]"
                    : "text-[#4A5568] hover:text-[#111C2D] dark:text-[#A6B4C4] dark:hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {v === "grid" ? t("schedule.viewGrid") : t("schedule.viewAgenda")}
              </button>
            );
          })}
        </div>
      </div>

      <div role="grid" aria-label={formatMonth(`${month}-01`, lang)} className={`mt-4 transition-opacity ${busy ? "opacity-50" : ""}`}>
        <div role="row" className="grid grid-cols-7 text-center text-xs font-semibold uppercase text-muted">
          {weekdays.map((w) => (
            <span role="columnheader" key={w} className="py-2">
              {w}
            </span>
          ))}
        </div>
        {Array.from({ length: cells.length / 7 }, (_, row) => (
          <div role="row" key={row} className="grid grid-cols-7">
            {cells.slice(row * 7, row * 7 + 7).map((day, col) =>
              day ? (
                <span role="gridcell" key={day.date} className="flex justify-center py-1">
                  <button
                    type="button"
                    onClick={() => onSelect(day.date)}
                    disabled={busy}
                    aria-pressed={day.date === selected}
                    aria-label={`${day.date}: ${t(day.level === "high" ? "cal.plenty" : day.level === "low" ? "cal.limited" : "cal.none")}`}
                    className="group flex h-14 w-11 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl sm:w-14"
                  >
                    <span
                      className={`tabular flex h-9 w-9 items-center justify-center rounded-full text-[15px] transition-colors ${
                        day.date === selected
                          ? "bg-[#005F92] font-bold text-white"
                          : day.date === today
                            ? "font-bold text-[#005F92] ring-2 ring-[#005F92]/45 dark:text-[#66C2EC] dark:ring-[#66C2EC]/50"
                            : col === 6 || day.level === "none" || day.date < today
                              ? "text-[#64748B] group-hover:bg-[#F3EDE2] dark:text-[#64748B] dark:group-hover:bg-white/10"
                              : "font-semibold text-[#111C2D] group-hover:bg-[#F3EDE2] dark:text-[#F5F2EB] dark:group-hover:bg-white/10"
                      }`}
                    >
                      {Number(day.date.slice(8))}
                    </span>
                    {col !== 6 ? (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          day.date < today || day.level === "none"
                            ? "bg-[#94A3B8] dark:bg-slate-500"
                            : day.level === "high"
                              ? "bg-[#0E7A0D]"
                              : LEVEL_DOT[day.level]
                        }`}
                        aria-hidden="true"
                      />
                    ) : (
                      <span className="h-1.5 w-1.5" aria-hidden="true" />
                    )}
                  </button>
                </span>
              ) : (
                <span role="gridcell" key={`blank-${row}-${col}`} />
              )
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
