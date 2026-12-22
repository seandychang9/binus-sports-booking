"use client";

import { useId, useState } from "react";
import { Loader2, RotateCcw, Search } from "lucide-react";
import type { AdminBookingDTO, AdminFacilityDTO } from "@/lib/admin-service";
import { buttonClass } from "@/components/ui/button";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { BookingEditDialog } from "./BookingEditDialog";
import { BookingList } from "./BookingList";
import type { Notify } from "./types";
import { CARD_CLASS, Field, INPUT_CLASS, SectionHeader } from "./ui";

interface BookingsTabProps {
  facilities: AdminFacilityDTO[];
  initialBookings: AdminBookingDTO[];
  notify: Notify;
}

interface BookingFilters {
  date: string;
  facilityId: string;
  status: string;
  q: string;
}

const EMPTY_FILTERS: BookingFilters = { date: "", facilityId: "", status: "ALL", q: "" };

export function BookingsTab({ facilities, initialBookings, notify }: BookingsTabProps) {
  const { t } = usePreferences();
  const uid = useId();
  const [bookings, setBookings] = useState<AdminBookingDTO[]>(initialBookings);
  const [filters, setFilters] = useState<BookingFilters>(EMPTY_FILTERS);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<AdminBookingDTO | null>(null);

  function updateFilter<K extends keyof BookingFilters>(key: K, value: BookingFilters[K]) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  async function fetchBookings(applied: BookingFilters = filters) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (applied.date) params.set("date", applied.date);
      if (applied.facilityId) params.set("facilityId", applied.facilityId);
      if (applied.status && applied.status !== "ALL") params.set("status", applied.status);
      if (applied.q.trim()) params.set("q", applied.q.trim());

      const res = await fetch(`/api/admin/bookings?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { bookings: AdminBookingDTO[] };
        setBookings(data.bookings);
      }
    } catch (error) {
      console.error("Loading admin bookings failed:", error);
      notify({ tone: "error", title: t("common.networkError") });
    } finally {
      setLoading(false);
    }
  }

  function resetFilters() {
    setFilters(EMPTY_FILTERS);
    void fetchBookings(EMPTY_FILTERS);
  }

  async function handleSaved(bookingCode: string) {
    setEditing(null);
    await fetchBookings();
    notify({ tone: "success", title: t("admin.bookings.updated", { code: bookingCode }) });
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title={t("admin.bookings.title")}
        lead={t("admin.bookings.count", { n: bookings.length })}
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void fetchBookings();
        }}
        aria-label={t("admin.bookings.filters")}
        className={`${CARD_CLASS} grid gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.4fr)]`}
      >
        <Field label={t("admin.field.date")} htmlFor={`${uid}-date`}>
          <input
            id={`${uid}-date`}
            type="date"
            value={filters.date}
            onChange={(e) => updateFilter("date", e.target.value)}
            className={INPUT_CLASS}
          />
        </Field>
        <Field label={t("admin.field.facility")} htmlFor={`${uid}-facility`}>
          <select
            id={`${uid}-facility`}
            value={filters.facilityId}
            onChange={(e) => updateFilter("facilityId", e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="">{t("admin.allFacilities")}</option>
            {facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("admin.field.status")} htmlFor={`${uid}-status`}>
          <select
            id={`${uid}-status`}
            value={filters.status}
            onChange={(e) => updateFilter("status", e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="ALL">{t("admin.allStatuses")}</option>
            <option value="ACTIVE">{t("status.ACTIVE")}</option>
            <option value="COMPLETED">{t("status.COMPLETED")}</option>
            <option value="CANCELLED">{t("status.CANCELLED")}</option>
          </select>
        </Field>
        <Field label={t("admin.field.search")} htmlFor={`${uid}-q`}>
          <input
            id={`${uid}-q`}
            type="search"
            value={filters.q}
            onChange={(e) => updateFilter("q", e.target.value)}
            placeholder={t("admin.bookings.searchPh")}
            className={INPUT_CLASS}
          />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:col-span-2 sm:flex-row sm:justify-end lg:col-span-4">
          <button
            type="button"
            onClick={resetFilters}
            disabled={loading}
            className={buttonClass("ghost", "md")}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t("admin.reset")}
          </button>
          <button type="submit" disabled={loading} className={buttonClass("primary", "md")}>
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-4 w-4" aria-hidden="true" />
            )}
            {loading ? t("admin.bookings.filtering") : t("admin.bookings.apply")}
          </button>
        </div>
      </form>

      <div aria-busy={loading}>
        <BookingList bookings={bookings} onEdit={setEditing} />
      </div>

      {editing && (
        <BookingEditDialog
          key={editing.id}
          booking={editing}
          facilities={facilities}
          onClose={() => setEditing(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}
