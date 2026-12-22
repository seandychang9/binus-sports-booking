"use client";

import { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import type { BookingStatus } from "@prisma/client";
import type { AdminBookingDTO, AdminFacilityDTO } from "@/lib/admin-service";
import { buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/Dialog";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { jsonRequest, readJson } from "./api";
import { Field, FormError, INPUT_CLASS, TEXTAREA_CLASS } from "./ui";

interface BookingEditDialogProps {
  booking: AdminBookingDTO;
  facilities: AdminFacilityDTO[];
  onClose: () => void;
  onSaved: (bookingCode: string) => Promise<void>;
}

// Mounted per booking (keyed by id), so the form starts from that booking's values.
export function BookingEditDialog({ booking, facilities, onClose, onSaved }: BookingEditDialogProps) {
  const { t } = usePreferences();
  const uid = useId();
  const [facilityId, setFacilityId] = useState(booking.facility.id);
  const [date, setDate] = useState(booking.bookingDate);
  const [startTime, setStartTime] = useState(booking.startTime);
  const [status, setStatus] = useState<BookingStatus>(booking.status);
  const [notes, setNotes] = useState(booking.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/bookings/${booking.id}`,
        jsonRequest("PATCH", {
          facilityId,
          bookingDate: date,
          startTime,
          status,
          notes,
        })
      );
      const data = await readJson<{ error: string }>(res);
      if (!res.ok) {
        setError(data.error ?? t("admin.bookings.updateFailed"));
        return;
      }
      await onSaved(booking.bookingCode);
    } catch (err) {
      console.error("Updating booking failed:", err);
      setError(t("common.networkError"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={t("admin.bookings.editTitle")}
      closeLabel={t("common.close")}
      locked={saving}
      eyebrow={
        <span className="font-mono text-xs font-bold text-brand">{booking.bookingCode}</span>
      }
    >
      <p className="-mt-3 mb-5 text-sm text-muted">
        {t("admin.bookings.owner", {
          name: booking.user.fullName,
          campusId: booking.user.campusId,
        })}
      </p>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label={t("admin.field.facility")} htmlFor={`${uid}-facility`}>
          <select
            id={`${uid}-facility`}
            value={facilityId}
            onChange={(e) => setFacilityId(e.target.value)}
            className={INPUT_CLASS}
          >
            {facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.isActive ? f.name : t("admin.facilities.inactiveOption", { name: f.name })}
              </option>
            ))}
          </select>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("admin.field.date")} htmlFor={`${uid}-date`}>
            <input
              id={`${uid}-date`}
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={INPUT_CLASS}
            />
          </Field>
          <Field label={t("admin.field.startTime")} htmlFor={`${uid}-start`}>
            <input
              id={`${uid}-start`}
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className={INPUT_CLASS}
            />
          </Field>
        </div>

        <Field label={t("admin.field.status")} htmlFor={`${uid}-status`}>
          <select
            id={`${uid}-status`}
            value={status}
            onChange={(e) => setStatus(e.target.value as BookingStatus)}
            className={INPUT_CLASS}
          >
            <option value="ACTIVE">{t("status.ACTIVE")}</option>
            <option value="COMPLETED">{t("status.COMPLETED")}</option>
            <option value="CANCELLED">{t("status.CANCELLED")}</option>
          </select>
        </Field>

        <Field label={t("admin.field.notes")} htmlFor={`${uid}-notes`}>
          <textarea
            id={`${uid}-notes`}
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={TEXTAREA_CLASS}
          />
        </Field>

        <FormError message={error} />

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className={buttonClass("secondary", "md")}
          >
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={saving} className={buttonClass("primary", "md")}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {saving ? t("admin.saving") : t("admin.saveChanges")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
