"use client";

import { CalendarDays, Clock3, MapPin, PencilLine, Users } from "lucide-react";
import type { AdminBookingDTO } from "@/lib/admin-service";
import { formatMatchFormatLabel } from "@/lib/booking-rules";
import { buttonClass } from "@/components/ui/button";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { formatAdminDate } from "./format";
import { CARD_CLASS, EmptyState, FacilityChip, StatusBadge, TH_CLASS } from "./ui";

interface BookingListProps {
  bookings: AdminBookingDTO[];
  onEdit: (booking: AdminBookingDTO) => void;
}

const STATUS_DOT = { ACTIVE: "bg-dot-high", COMPLETED: "bg-brand-bright", CANCELLED: "bg-dot-none" } as const;

// One data set, two layouts: a table from md up, BINUSMAYA-style agenda cards on phones.
export function BookingList({ bookings, onEdit }: BookingListProps) {
  const { t, lang } = usePreferences();

  if (bookings.length === 0) {
    return <EmptyState message={t("admin.bookings.empty")} />;
  }

  return (
    <>
      <div className={`${CARD_CLASS} hidden overflow-x-auto md:block`}>
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t("admin.bookings.title")}</caption>
          <thead className="border-b border-line bg-surface-2/60">
            <tr>
              <th scope="col" className={TH_CLASS}>{t("admin.col.bookingId")}</th>
              <th scope="col" className={TH_CLASS}>{t("admin.col.user")}</th>
              <th scope="col" className={TH_CLASS}>{t("admin.col.facility")}</th>
              <th scope="col" className={TH_CLASS}>{t("admin.col.dateTime")}</th>
              <th scope="col" className={TH_CLASS}>{t("admin.col.status")}</th>
              <th scope="col" className={`${TH_CLASS} text-right`}>{t("admin.col.action")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {bookings.map((b) => (
              <tr key={b.id} className="hover:bg-surface-2/50">
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold">
                  {b.bookingCode}
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold">{b.user.fullName}</p>
                  <p className="tabular text-xs text-muted">
                    {b.user.campusId} · {t(`role.${b.user.role}`)}
                  </p>
                  {b.participants.length > 0 && (
                    <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted">
                      <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="font-mono">
                        {b.participants.map((p) => p.nim).join(", ")}
                      </span>
                    </p>
                  )}
                </td>
                <td className="max-w-48 px-4 py-3">
                  <FacilityChip name={b.facility.name} />
                  {b.matchFormat && (
                    <p className="mt-1 text-xs font-medium text-muted">
                      {formatMatchFormatLabel(b.facility.name, b.matchFormat, lang)}
                    </p>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <p>{formatAdminDate(b.bookingDate, lang)}</p>
                  <p className="tabular text-xs text-muted">
                    {b.startTime}–{b.endTime} {t("common.wib")}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={b.status} />
                    {b.status === "CANCELLED" && b.isLateCancel && (
                      <span className="rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-bold text-warn">
                        {t("bookings.lateCancelBadge")}
                      </span>
                    )}
                  </div>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => onEdit(b)}
                    aria-label={t("admin.bookings.editFor", { code: b.bookingCode })}
                    className={buttonClass("secondary", "sm")}
                  >
                    <PencilLine className="h-4 w-4" aria-hidden="true" />
                    {t("admin.bookings.edit")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-3 md:hidden">
        {bookings.map((b) => (
          <li key={b.id} className={`${CARD_CLASS} p-4`}>
            <div className="flex items-start justify-between gap-3">
              <p className="flex min-w-0 items-center gap-2.5 font-bold">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${STATUS_DOT[b.status]}`} aria-hidden="true" />
                <span className="truncate">{b.user.fullName}</span>
              </p>
              <StatusBadge status={b.status} />
            </div>
            <p className="tabular ml-5 text-xs text-muted">
              {b.user.campusId} · {t(`role.${b.user.role}`)} · <span className="font-mono font-bold">{b.bookingCode}</span>
            </p>
            <div className="ml-5 mt-3 space-y-1.5 text-sm text-muted">
              <div className="flex flex-wrap items-center gap-2">
                <FacilityChip name={b.facility.name} />
                {b.matchFormat && (
                  <span className="text-xs font-semibold text-brand">
                    {formatMatchFormatLabel(b.facility.name, b.matchFormat, lang)}
                  </span>
                )}
              </div>
              {b.participants.length > 0 && (
                <p className="flex items-center gap-2 font-mono text-xs">
                  <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {b.participants.map((p) => p.nim).join(", ")}
                </p>
              )}
              <p className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
                {formatAdminDate(b.bookingDate, lang)}
              </p>
              <p className="tabular flex items-center gap-2">
                <Clock3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {b.startTime} - {b.endTime} GMT+7
              </p>
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                {t("agenda.location")}
              </p>
            </div>
            <div className="mt-3 flex justify-end border-t border-line pt-3">
              <button
                type="button"
                onClick={() => onEdit(b)}
                aria-label={t("admin.bookings.editFor", { code: b.bookingCode })}
                className={buttonClass("secondary", "sm", "rounded-full")}
              >
                <PencilLine className="h-4 w-4" aria-hidden="true" />
                {t("admin.bookings.edit")}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
