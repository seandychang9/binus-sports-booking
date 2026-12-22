"use client";

import Link from "next/link";
import { ArrowRight, CalendarCheck2, Clock3, Timer } from "lucide-react";
import type { DayAvailability } from "@/lib/availability";
import type { FacilityScheduleDTO, ScheduleSlotDTO } from "@/lib/booking-service";
import { formatDate } from "@/lib/format";
import { getSportMeta } from "@/lib/sports";
import { usePreferences } from "@/components/providers/PreferencesProvider";

interface CalendarDeskMenuProps {
  selectedDate: string;
  todayDate: string;
  isDateBookable: boolean;
  facilities: FacilityScheduleDTO[];
  singleCourt: FacilityScheduleDTO | null;
  monthDays: DayAvailability[];
  bookedByYouCount: number;
  busy: boolean;
  onQuickBook: (facility: FacilityScheduleDTO, slot: ScheduleSlotDTO) => void;
  onJumpToDate: (date: string) => void;
}

/**
 * Utility menu mounted beneath MonthCalendar: pairs the month's dot key and real hall hours
 * with an actionable next-slot booking shortcut (or next open day jump) and booking history link.
 */
export function CalendarDeskMenu({
  selectedDate,
  todayDate,
  isDateBookable,
  facilities,
  singleCourt,
  monthDays,
  bookedByYouCount,
  busy,
  onQuickBook,
  onJumpToDate,
}: CalendarDeskMenuProps) {
  const { t, lang } = usePreferences();

  const pool = singleCourt ? [singleCourt] : facilities;
  const openCandidates: { facility: FacilityScheduleDTO; slot: ScheduleSlotDTO }[] = [];
  if (isDateBookable) {
    for (const facility of pool) {
      for (const slot of facility.slots) {
        if (slot.isAvailable && slot.status === "AVAILABLE") {
          openCandidates.push({ facility, slot });
        }
      }
    }
    openCandidates.sort((a, b) => a.slot.startTime.localeCompare(b.slot.startTime));
  }

  const nextSlot = openCandidates[0] ?? null;
  const nextBookableDay = monthDays.find(
    (d) =>
      d.date > selectedDate &&
      d.date >= todayDate &&
      d.level !== "none" &&
      new Date(`${d.date}T00:00:00`).getDay() !== 0
  );

  const nextCourtLabel = nextSlot
    ? (() => {
        const key = getSportMeta(nextSlot.facility.name).labelKey;
        return key ? t(key) : nextSlot.facility.name;
      })()
    : "";

  return (
    <aside
      aria-label={lang === "id" ? "Menu cepat meja hall" : "Hall desk quick menu"}
      className="overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white dark:border-white/10 dark:bg-[#111D2C]"
    >
      {/* Calendar dot legend matching MonthCalendar immediately above */}
      <div className="border-b border-[#EFE8DC] px-4 py-3 dark:border-white/10">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#4A5568] dark:text-[#A6B4C4]">
          {lang === "id" ? "Status tanggal" : "Date status"}
        </p>
        <ul className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-[#111C2D] dark:text-[#E5EAF0]">
          <li className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#0E7A0D]" aria-hidden="true" />
            <span>{t("cal.plenty")}</span>
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#E88D14]" aria-hidden="true" />
            <span>{lang === "id" ? "Terbatas" : "Limited"}</span>
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#94A3B8] dark:bg-slate-500" aria-hidden="true" />
            <span>{lang === "id" ? "Penuh" : "Full"}</span>
          </li>
        </ul>
      </div>

      {/* Concrete hall specifications */}
      <dl className="grid grid-cols-2 divide-x divide-[#EFE8DC] border-b border-[#EFE8DC] text-xs dark:divide-white/10 dark:border-white/10">
        <div className="px-4 py-3">
          <dt className="flex items-center gap-1.5 font-medium text-[#4A5568] dark:text-[#A6B4C4]">
            <Clock3 className="h-3.5 w-3.5 shrink-0 text-[#005F92] dark:text-[#66C2EC]" aria-hidden="true" />
            <span>{lang === "id" ? "Jam buka" : "Hall hours"}</span>
          </dt>
          <dd className="mt-1 font-bold tabular-nums text-[#111C2D] dark:text-[#F5F2EB]">
            06:00 - 19:00 WIB
          </dd>
        </div>
        <div className="px-4 py-3">
          <dt className="flex items-center gap-1.5 font-medium text-[#4A5568] dark:text-[#A6B4C4]">
            <Timer className="h-3.5 w-3.5 shrink-0 text-[#005F92] dark:text-[#66C2EC]" aria-hidden="true" />
            <span>{lang === "id" ? "Durasi sesi" : "Session"}</span>
          </dt>
          <dd className="mt-1 font-bold text-[#111C2D] dark:text-[#F5F2EB]">
            {lang === "id" ? "1 jam per booking" : "1 hour per booking"}
          </dd>
        </div>
      </dl>

      {/* Functional shortcut row driven by real availability state */}
      <div className="space-y-2.5 p-4">
        {nextSlot ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onQuickBook(nextSlot.facility, nextSlot.slot)}
            className="flex min-h-[46px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl bg-[#F3A823] px-3.5 py-2.5 text-left text-[#101A29] transition-colors hover:bg-[#F7B742] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F92] disabled:cursor-not-allowed disabled:opacity-55"
          >
            <span className="min-w-0">
              <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-[#101A29]/75">
                {lang === "id" ? "Pesan Sekarang" : "Book Now"}
              </span>
              <span className="block truncate text-sm font-extrabold tabular-nums">
                {nextCourtLabel} · {nextSlot.slot.startTime} - {nextSlot.slot.endTime}
              </span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        ) : nextBookableDay ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onJumpToDate(nextBookableDay.date)}
            className="flex min-h-[46px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#005F92]/30 bg-[#005F92]/10 px-3.5 py-2.5 text-left text-[#005F92] transition-colors hover:bg-[#005F92] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F92] disabled:cursor-not-allowed disabled:opacity-55 dark:border-[#66C2EC]/30 dark:bg-[#005F92]/25 dark:text-[#9FD8F5] dark:hover:bg-[#005F92] dark:hover:text-white"
          >
            <span className="min-w-0">
              <span className="block text-[11px] font-bold uppercase tracking-[0.08em] opacity-80">
                {lang === "id" ? "Penuh di tanggal ini" : "No slots on this date"}
              </span>
              <span className="block truncate text-sm font-bold">
                {lang === "id"
                  ? `Ke ${formatDate(nextBookableDay.date, lang, "short")}`
                  : `Jump to ${formatDate(nextBookableDay.date, lang, "short")}`}
              </span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        ) : (
          <p className="rounded-xl border border-[#EFE8DC] bg-[#FAF5E8]/60 px-3.5 py-2.5 text-xs font-medium text-[#4A5568] dark:border-white/10 dark:bg-white/[0.04] dark:text-[#A6B4C4]">
            {lang === "id"
              ? "Belum ada slot tersedia pada bulan ini."
              : "No open sessions remain in this month."}
          </p>
        )}

        <Link
          href="/bookings"
          className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-[#E5DDD0] bg-[#FAF5E8]/55 px-3.5 py-2 text-xs font-bold text-[#111C2D] transition-colors hover:border-[#005F92] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F92] dark:border-white/12 dark:bg-white/[0.04] dark:text-[#F5F2EB] dark:hover:border-[#66C2EC] dark:hover:bg-white/[0.08]"
        >
          <span className="inline-flex items-center gap-2">
            <CalendarCheck2 className="h-4 w-4 text-[#005F92] dark:text-[#66C2EC]" aria-hidden="true" />
            <span>{t("nav.bookings")}</span>
          </span>
          {bookedByYouCount > 0 && (
            <span className="tabular-nums rounded-full bg-[#005F92] px-2 py-0.5 text-[11px] font-bold text-white">
              {bookedByYouCount} {lang === "id" ? "hari ini" : "today"}
            </span>
          )}
        </Link>
      </div>
    </aside>
  );
}
