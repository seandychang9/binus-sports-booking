"use client";

import { CalendarDays, Clock3, Hash, MapPin, StickyNote, Users } from "lucide-react";
import type { BookingStatus } from "@prisma/client";
import { formatMatchFormatLabel } from "@/lib/booking-rules";
import type { UserBookingDTO } from "@/lib/booking-service";
import { formatDate } from "@/lib/format";
import { getSportMeta } from "@/lib/sports";
import { usePreferences } from "@/components/providers/PreferencesProvider";

export const STATUS_BADGE: Record<BookingStatus, string> = {
  ACTIVE: "bg-ok-soft text-ok",
  COMPLETED: "bg-brand-soft text-brand",
  CANCELLED: "bg-surface-2 text-muted",
};

const STATUS_DOT: Record<BookingStatus, string> = {
  ACTIVE: "bg-dot-high",
  COMPLETED: "bg-brand-bright",
  CANCELLED: "bg-dot-none",
};

// BINUSMAYA mobile agenda card: status dot + bold title + status pill, then
// icon-and-text rows (including match format and teammates' NIMs), then the action.
export function BookingTicket({
  booking,
  onCancel,
}: {
  booking: UserBookingDTO;
  onCancel: (booking: UserBookingDTO) => void;
}) {
  const { t, lang } = usePreferences();
  const meta = getSportMeta(booking.facility.name);
  const dimmed = booking.status === "CANCELLED";
  const formatLabel = formatMatchFormatLabel(booking.facility.name, booking.matchFormat, lang);

  const rows = [
    { icon: CalendarDays, label: t("schedule.date"), value: formatDate(booking.bookingDate, lang, "long") },
    { icon: Clock3, label: t("schedule.slot"), value: `${booking.startTime} - ${booking.endTime} GMT+7`, tabular: true },
    { icon: MapPin, label: t("agenda.location"), value: t("agenda.location") },
    { icon: Hash, label: t("bookings.code"), value: booking.bookingCode, mono: true },
  ];

  return (
    <article className="flex h-full flex-col rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h3 className={`flex items-center gap-2.5 text-lg font-bold leading-tight ${dimmed ? "text-muted" : ""}`}>
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${STATUS_DOT[booking.status]}`} aria-hidden="true" />
            <span>{meta.labelKey ? t(meta.labelKey) : booking.facility.name}</span>
          </h3>
          {formatLabel && (
            <p className="ml-5 mt-0.5 text-xs font-semibold text-brand">
              {formatLabel}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {booking.status === "CANCELLED" && booking.isLateCancel && (
            <span className="rounded-full bg-warn-soft px-2.5 py-1 text-xs font-bold text-warn">
              {t("bookings.lateCancelBadge")}
            </span>
          )}
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_BADGE[booking.status]}`}>
            {t(`status.${booking.status}`)}
          </span>
        </div>
      </div>

      <dl className="mt-3 space-y-1.5 text-sm">
        {rows.map(({ icon: RowIcon, label, value, tabular, mono }) => (
          <div key={label} className="flex items-center gap-2.5 text-muted">
            <RowIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <dt className="sr-only">{label}</dt>
            <dd className={`${tabular ? "tabular" : ""} ${mono ? "font-mono text-xs font-bold text-ink" : ""}`}>{value}</dd>
          </div>
        ))}

        {booking.participants.length > 0 && (
          <div className="flex items-start gap-2.5 pt-1 text-muted">
            <Users className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <dt className="sr-only">{t("bookings.teammates", { n: booking.participants.length })}</dt>
            <dd className="flex flex-wrap gap-1.5">
              {booking.participants.map((p) => (
                <span
                  key={p.nim}
                  className="inline-flex items-center gap-1 rounded-md border border-line bg-surface-2/60 px-2 py-0.5 text-xs text-ink"
                >
                  <span className="font-mono font-bold">{p.nim}</span>
                  {p.fullName && <span className="text-muted">({p.fullName})</span>}
                </span>
              ))}
            </dd>
          </div>
        )}

        {booking.notes && (
          <div className="flex items-start gap-2.5 text-muted">
            <StickyNote className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <dt className="sr-only">{t("schedule.notes")}</dt>
            <dd>{booking.notes}</dd>
          </div>
        )}
      </dl>

      {(booking.canCancel || booking.status === "ACTIVE") && (
        <div className="mt-auto pt-4">
          <div className="flex justify-end border-t border-line pt-3">
            {booking.canCancel ? (
              <button
                type="button"
                onClick={() => onCancel(booking)}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-danger/35 bg-danger-soft px-5 text-sm font-bold text-danger transition-colors hover:border-danger/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger"
              >
                {t("bookings.cancel")}
              </button>
            ) : (
              <span className="text-xs text-muted">{t("bookings.started")}</span>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
