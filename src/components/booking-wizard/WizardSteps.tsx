"use client";

import Link from "next/link";
import { Check, Users } from "lucide-react";
import { formatMatchFormatLabel } from "@/lib/booking-rules";
import type { FacilityScheduleDTO, UserBookingDTO } from "@/lib/booking-service";
import { shiftDateString } from "@/lib/datetime";
import { formatDate } from "@/lib/format";
import { getSportMeta } from "@/lib/sports";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { buttonClass } from "@/components/ui/button";

export function CourtStep({
  facilities,
  selected,
  onSelect,
}: {
  facilities: FacilityScheduleDTO[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const { t } = usePreferences();
  return (
    <ul className="grid grid-cols-2 gap-3">
      {facilities.map((f) => {
        const meta = getSportMeta(f.name, 500);
        const active = selected === f.id;
        const open = f.slots.filter((s) => s.isAvailable).length;
        return (
          <li key={f.id}>
            <button
              type="button"
              onClick={() => onSelect(f.id)}
              aria-pressed={active}
              className={`group relative block aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-xl text-left ring-offset-2 ring-offset-surface transition-all ${
                active ? "ring-[3px] ring-[#0098DB]" : "hover:-translate-y-0.5"
              }`}
            >
              {meta.photo && (
                /* eslint-disable-next-line @next/next/no-img-element -- remote stock photo */
                <img
                  src={meta.photo}
                  alt=""
                  width={500}
                  height={375}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              )}
              <span className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
              <span className="absolute inset-x-0 bottom-0 p-3 text-white">
                <span className="block font-bold">{meta.labelKey ? t(meta.labelKey) : f.name}</span>
                <span className="tabular block text-xs text-white/85">{t("common.slotsOpen", { n: open, total: f.slots.length })}</span>
              </span>
              {active && (
                <span className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#0098DB] text-white">
                  <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function TimeStep({
  today,
  date,
  onDate,
  facility,
  time,
  onTime,
  loading,
}: {
  today: string;
  date: string;
  onDate: (date: string) => void;
  facility: FacilityScheduleDTO | null;
  time: string | null;
  onTime: (time: string) => void;
  loading: boolean;
}) {
  const { t, lang } = usePreferences();
  const days = Array.from({ length: 8 }, (_, i) => shiftDateString(today, i));
  const slots = facility?.slots ?? [];
  const anyFree = slots.some((s) => s.status === "AVAILABLE");

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2.5 text-sm font-semibold">{t("wizard.s2Date")}</p>
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {days.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => onDate(d)}
              aria-pressed={d === date}
              className={`flex h-[68px] w-14 shrink-0 cursor-pointer flex-col items-center justify-center rounded-xl border text-center transition-colors ${
                d === date
                  ? "border-[#0066A4] bg-[#0066A4] text-white dark:border-[#0098DB] dark:bg-[#0098DB] dark:text-[#04121A]"
                  : "border-line bg-surface hover:border-[#0098DB]/60"
              }`}
            >
              <span className="text-[10px] font-semibold uppercase opacity-80">{formatDate(d, lang, "weekday")}</span>
              <span className="tabular text-xl font-bold leading-tight">{formatDate(d, lang, "day")}</span>
            </button>
          ))}
        </div>
      </div>

      <div aria-busy={loading} className={loading ? "opacity-50" : ""}>
        <p className="mb-2.5 text-sm font-semibold">
          {t("wizard.s2Time")} <span className="font-normal text-muted">· {formatDate(date, lang, "long")}</span>
        </p>
        {!anyFree && !loading ? (
          <p className="rounded-xl bg-surface-2 p-4 text-sm text-muted">{t("wizard.noFree")}</p>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {slots.map((slot) => {
              const free = slot.status === "AVAILABLE";
              const active = time === slot.startTime;
              return (
                <button
                  key={slot.startTime}
                  type="button"
                  disabled={!free || loading}
                  onClick={() => onTime(slot.startTime)}
                  aria-pressed={active}
                  title={free ? undefined : t(`schedule.state.${slot.status}`)}
                  className={`tabular h-11 cursor-pointer rounded-lg border text-sm font-semibold transition-colors disabled:cursor-not-allowed ${
                    active
                      ? "border-[#0066A4] bg-[#0066A4] text-white dark:border-[#0098DB] dark:bg-[#0098DB] dark:text-[#04121A]"
                      : free
                        ? "border-line bg-surface hover:border-[#0098DB]"
                        : "border-transparent bg-surface-2 text-muted/60 line-through"
                  }`}
                >
                  {slot.startTime}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function DoneStep({ booking, onClose }: { booking: UserBookingDTO; onClose: () => void }) {
  const { t, lang } = usePreferences();
  const meta = getSportMeta(booking.facility.name);
  const formatLabel = formatMatchFormatLabel(booking.facility.name, booking.matchFormat, lang);

  return (
    <div className="flex w-full max-w-md flex-col items-center py-6 text-center">
      <span className="anim-sheet flex h-16 w-16 items-center justify-center rounded-full bg-[#0066A4] text-white dark:bg-[#0098DB] dark:text-[#04121A]">
        <Check className="h-8 w-8" strokeWidth={3} aria-hidden="true" />
      </span>
      <p className="mt-5 text-2xl font-bold">{t("wizard.doneTitle")}</p>
      <p className="mt-1 text-sm text-muted">{t("wizard.doneLead")}</p>
      <p className="tabular mt-5 rounded-xl border-2 border-dashed border-line px-6 py-4 font-mono text-2xl font-bold tracking-wider">
        {booking.bookingCode}
      </p>
      <p className="tabular mt-3 text-sm font-medium text-ink">
        {meta.labelKey ? t(meta.labelKey) : booking.facility.name}
        {formatLabel ? ` · ${formatLabel}` : ""} · {formatDate(booking.bookingDate, lang, "long")} ·{" "}
        {booking.startTime}-{booking.endTime} WIB
      </p>

      {booking.participants.length > 0 && (
        <div className="mt-4 w-full rounded-xl border border-line bg-surface-2/60 p-3.5 text-left">
          <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
            <Users className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
            <span>{t("bookings.teammates", { n: booking.participants.length })}</span>
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {booking.participants.map((p) => (
              <li
                key={p.nim}
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink"
              >
                <span className="font-mono font-bold">{p.nim}</span>
                {p.fullName && <span className="text-muted">({p.fullName})</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-7 flex flex-col gap-2 sm:flex-row">
        <Link href="/bookings" className={buttonClass("secondary", "lg", "rounded-full")}>
          {t("schedule.openBookings")}
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-12 cursor-pointer items-center justify-center rounded-full bg-[#0066A4] px-7 font-semibold text-white transition-colors hover:bg-[#004E89] dark:bg-[#0098DB] dark:text-[#04121A] dark:hover:bg-[#29ABE2]"
        >
          {t("wizard.done")}
        </button>
      </div>
    </div>
  );
}
