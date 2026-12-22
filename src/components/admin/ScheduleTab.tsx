"use client";

import { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import type { AdminFacilityDTO, AdminScheduleDTO } from "@/lib/admin-service";
import { buttonClass } from "@/components/ui/button";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { fetchSchedules, jsonRequest, readJson } from "./api";
import { OverrideList } from "./OverrideList";
import type { Notify } from "./types";
import { CARD_CLASS, CheckboxField, Field, FormError, INPUT_CLASS } from "./ui";

interface ScheduleTabProps {
  facilities: AdminFacilityDTO[];
  initialSchedules: AdminScheduleDTO[];
  todayDate: string;
  notify: Notify;
}

const FALLBACK_DEFAULT = { openingTime: "06:00", closingTime: "19:00", slotDuration: 60, isClosed: false };

export function ScheduleTab({ facilities, initialSchedules, todayDate, notify }: ScheduleTabProps) {
  const { t } = usePreferences();
  const uid = useId();
  const [schedules, setSchedules] = useState<AdminScheduleDTO[]>(initialSchedules);
  const [saving, setSaving] = useState<"default" | "override" | null>(null);
  const [defaultError, setDefaultError] = useState<string | null>(null);
  const [overrideError, setOverrideError] = useState<string | null>(null);

  const initialDefault = initialSchedules.find((s) => s.scopeKey === "DEFAULT") ?? FALLBACK_DEFAULT;
  const [defOpen, setDefOpen] = useState(initialDefault.openingTime);
  const [defClose, setDefClose] = useState(initialDefault.closingTime);
  const [defDuration, setDefDuration] = useState(initialDefault.slotDuration);
  const [defClosed, setDefClosed] = useState(initialDefault.isClosed);

  const [ovrFacilityId, setOvrFacilityId] = useState("");
  const [ovrDate, setOvrDate] = useState(todayDate);
  const [ovrOpen, setOvrOpen] = useState("06:00");
  const [ovrClose, setOvrClose] = useState("19:00");
  const [ovrClosed, setOvrClosed] = useState(false);

  async function refreshSchedules() {
    const next = await fetchSchedules();
    if (next) setSchedules(next);
  }

  async function saveSchedule(
    kind: "default" | "override",
    body: Record<string, unknown>,
    setError: (message: string | null) => void,
    fallbackError: string,
    successTitle: string
  ) {
    setSaving(kind);
    setError(null);
    notify(null);
    try {
      const res = await fetch("/api/admin/schedule", jsonRequest("PUT", body));
      const data = await readJson<{ error: string }>(res);
      if (!res.ok) {
        setError(data.error ?? fallbackError);
        return;
      }
      await refreshSchedules();
      notify({ tone: "success", title: successTitle });
    } catch (error) {
      console.error("Saving schedule failed:", error);
      setError(t("common.networkError"));
    } finally {
      setSaving(null);
    }
  }

  function handleSaveDefault(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void saveSchedule(
      "default",
      {
        openingTime: defOpen,
        closingTime: defClose,
        slotDuration: Number(defDuration),
        isClosed: defClosed,
      },
      setDefaultError,
      t("admin.schedule.saveFailed"),
      t("admin.schedule.defaultSaved", { open: defOpen, close: defClose })
    );
  }

  function handleSaveOverride(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void saveSchedule(
      "override",
      {
        facilityId: ovrFacilityId || null,
        operatingDate: ovrDate || null,
        openingTime: ovrOpen,
        closingTime: ovrClose,
        slotDuration: 60,
        isClosed: ovrClosed,
      },
      setOverrideError,
      t("admin.schedule.overrideFailed"),
      t("admin.schedule.overrideSaved")
    );
  }

  const overrides = schedules.filter((s) => s.scopeKey !== "DEFAULT");

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <form
        onSubmit={handleSaveDefault}
        aria-labelledby={`${uid}-def-title`}
        className={`${CARD_CLASS} space-y-4 p-5 sm:p-6`}
      >
        <div>
          <h2 id={`${uid}-def-title`} className="font-display text-2xl font-bold tracking-tight">
            {t("admin.schedule.defaultTitle")}
          </h2>
          <p className="mt-0.5 text-sm text-muted">{t("admin.schedule.defaultLead")}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("admin.field.opening")} htmlFor={`${uid}-def-open`}>
            <input
              id={`${uid}-def-open`}
              type="time"
              required
              value={defOpen}
              onChange={(e) => setDefOpen(e.target.value)}
              className={INPUT_CLASS}
            />
          </Field>
          <Field label={t("admin.field.closing")} htmlFor={`${uid}-def-close`}>
            <input
              id={`${uid}-def-close`}
              type="time"
              required
              value={defClose}
              onChange={(e) => setDefClose(e.target.value)}
              className={INPUT_CLASS}
            />
          </Field>
        </div>
        <Field
          label={t("admin.schedule.slotDuration")}
          htmlFor={`${uid}-def-duration`}
          hint={t("admin.schedule.slotDurationHint")}
        >
          <input
            id={`${uid}-def-duration`}
            type="number"
            min={30}
            max={240}
            step={30}
            value={defDuration}
            onChange={(e) => setDefDuration(Number(e.target.value))}
            className={`${INPUT_CLASS} tabular`}
          />
        </Field>
        <CheckboxField
          id={`${uid}-def-closed`}
          label={t("admin.schedule.closeAll")}
          checked={defClosed}
          onChange={setDefClosed}
        />
        <FormError message={defaultError} />
        <button
          type="submit"
          disabled={saving !== null}
          className={buttonClass("primary", "md", "w-full sm:w-auto")}
        >
          {saving === "default" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {saving === "default" ? t("admin.saving") : t("admin.schedule.saveDefault")}
        </button>
      </form>

      <div className="space-y-6">
        <form
          onSubmit={handleSaveOverride}
          aria-labelledby={`${uid}-ovr-title`}
          className={`${CARD_CLASS} space-y-4 p-5 sm:p-6`}
        >
          <div>
            <h2 id={`${uid}-ovr-title`} className="font-display text-2xl font-bold tracking-tight">
              {t("admin.schedule.overrideTitle")}
            </h2>
            <p className="mt-0.5 text-sm text-muted">{t("admin.schedule.overrideLead")}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("admin.schedule.facilityOptional")} htmlFor={`${uid}-ovr-facility`}>
              <select
                id={`${uid}-ovr-facility`}
                value={ovrFacilityId}
                onChange={(e) => setOvrFacilityId(e.target.value)}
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
            <Field label={t("admin.schedule.dateOptional")} htmlFor={`${uid}-ovr-date`}>
              <input
                id={`${uid}-ovr-date`}
                type="date"
                value={ovrDate}
                onChange={(e) => setOvrDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("admin.field.opening")} htmlFor={`${uid}-ovr-open`}>
              <input
                id={`${uid}-ovr-open`}
                type="time"
                required
                value={ovrOpen}
                onChange={(e) => setOvrOpen(e.target.value)}
                className={INPUT_CLASS}
              />
            </Field>
            <Field label={t("admin.field.closing")} htmlFor={`${uid}-ovr-close`}>
              <input
                id={`${uid}-ovr-close`}
                type="time"
                required
                value={ovrClose}
                onChange={(e) => setOvrClose(e.target.value)}
                className={INPUT_CLASS}
              />
            </Field>
          </div>
          <CheckboxField
            id={`${uid}-ovr-closed`}
            label={t("admin.schedule.markClosed")}
            checked={ovrClosed}
            onChange={setOvrClosed}
          />
          <FormError message={overrideError} />
          <button
            type="submit"
            disabled={saving !== null}
            className={buttonClass("secondary", "md", "w-full sm:w-auto")}
          >
            {saving === "override" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {saving === "override" ? t("admin.saving") : t("admin.schedule.saveOverride")}
          </button>
        </form>

        <OverrideList overrides={overrides} onRemoved={refreshSchedules} notify={notify} />
      </div>
    </div>
  );
}
