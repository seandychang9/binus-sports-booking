"use client";

import Link from "next/link";
import { AlertTriangle, CircleAlert, Users } from "lucide-react";
import {
  formatMatchFormatLabel,
  LATE_CANCEL_WINDOW_MINUTES,
  MAX_LATE_CANCEL_STRIKES,
  minutesUntilSessionStart,
  type UserPenaltyDTO,
} from "@/lib/booking-rules";
import type { FacilityScheduleDTO, ScheduleSlotDTO } from "@/lib/booking-service";
import { formatDate } from "@/lib/format";
import { getSportMeta } from "@/lib/sports";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { Dialog } from "@/components/ui/Dialog";
import { buttonClass } from "@/components/ui/button";

export interface PickedSlot {
  facility: FacilityScheduleDTO;
  slot: ScheduleSlotDTO;
}

interface BookingDialogProps {
  picked: PickedSlot | null;
  date: string;
  now: { date: string; time: string };
  penalty: UserPenaltyDTO | null;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onCancelBooking: () => void;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-right text-sm font-semibold">{children}</dd>
    </div>
  );
}

export function BookingDialog(props: BookingDialogProps) {
  const { picked, date, now, penalty, submitting, error, onClose } = props;
  const { t, lang } = usePreferences();
  if (!picked) return null;

  const { facility, slot } = picked;
  const meta = getSportMeta(facility.name);
  const courtName = meta.labelKey ? t(meta.labelKey) : facility.name;
  const formatLabel = formatMatchFormatLabel(facility.name, slot.matchFormat, lang);

  const minsUntil = minutesUntilSessionStart(date, slot.startTime, now);
  const isLateWindow = slot.canCancel && minsUntil > 0 && minsUntil <= LATE_CANCEL_WINDOW_MINUTES;
  const currentStrikes = penalty?.activeStrikes ?? 0;
  const nextStrike = Math.min(MAX_LATE_CANCEL_STRIKES, currentStrikes + 1);
  const willSuspend = nextStrike >= MAX_LATE_CANCEL_STRIKES;

  const details = (
    <dl className="divide-y divide-line rounded-2xl bg-surface-2 px-4">
      <Row label={t("schedule.court")}>{courtName}</Row>
      {formatLabel && <Row label={t("bookings.format")}>{formatLabel}</Row>}
      <Row label={t("schedule.date")}>{formatDate(date, lang, "long")}</Row>
      <Row label={t("schedule.slot")}>
        <span className="tabular">
          {slot.startTime}-{slot.endTime} WIB
        </span>
      </Row>
    </dl>
  );

  return (
    <Dialog
      open
      onClose={onClose}
      locked={submitting}
      closeLabel={t("common.close")}
      title={slot.bookingCode ?? t("schedule.yourBooking")}
      eyebrow={
        <span className="inline-flex rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand">
          {t("schedule.yourBooking")}
        </span>
      }
    >
      <div className="space-y-4">
        {details}

        {slot.participants.length > 0 && (
          <div className="rounded-2xl border border-line bg-surface-2/60 p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
              <Users className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
              <span>{t("bookings.teammates", { n: slot.participants.length })}</span>
            </p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {slot.participants.map((p) => (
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

        {isLateWindow && (
          <div
            role="alert"
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${
              willSuspend
                ? "border-danger/35 bg-danger-soft text-ink"
                : "border-warn/35 bg-warn-soft text-ink"
            }`}
          >
            <AlertTriangle
              className={`mt-0.5 h-4 w-4 shrink-0 ${willSuspend ? "text-danger" : "text-warn"}`}
              aria-hidden="true"
            />
            <p className="font-medium">
              {willSuspend
                ? t("penalty.lateCancelFinalWarn", {
                    mins: minsUntil,
                    max: MAX_LATE_CANCEL_STRIKES,
                  })
                : t("penalty.lateCancelWarn", {
                    mins: minsUntil,
                    next: nextStrike,
                    max: MAX_LATE_CANCEL_STRIKES,
                  })}
            </p>
          </div>
        )}

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl bg-danger-soft p-3 text-sm text-danger">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/bookings" className={buttonClass("ghost", "lg")}>
            {t("schedule.openBookings")}
          </Link>
          {slot.canCancel && (
            <button
              type="button"
              onClick={props.onCancelBooking}
              disabled={submitting}
              className={buttonClass("dangerSoft", "lg")}
            >
              {submitting ? t("schedule.cancelling") : t("schedule.cancelBooking")}
            </button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
