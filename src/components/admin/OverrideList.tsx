"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import type { AdminScheduleDTO } from "@/lib/admin-service";
import { buttonClass } from "@/components/ui/button";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { readJson } from "./api";
import { ConfirmDialog } from "./ConfirmDialog";
import { formatAdminDate } from "./format";
import type { Notify } from "./types";
import { CARD_CLASS, Pill } from "./ui";

interface OverrideListProps {
  overrides: AdminScheduleDTO[];
  onRemoved: () => Promise<void>;
  notify: Notify;
}

export function OverrideList({ overrides, onRemoved, notify }: OverrideListProps) {
  const { t, lang } = usePreferences();
  const [removing, setRemoving] = useState<AdminScheduleDTO | null>(null);
  const [busy, setBusy] = useState(false);

  if (overrides.length === 0) return null;

  function describe(o: AdminScheduleDTO): string {
    const facility = o.facilityName ?? t("admin.allFacilities");
    const date = o.operatingDate ? formatAdminDate(o.operatingDate, lang) : t("admin.schedule.allDates");
    return `${facility} · ${date}`;
  }

  async function handleRemove() {
    if (!removing) return;
    const { scopeKey } = removing;
    notify(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/schedule?scopeKey=${encodeURIComponent(scopeKey)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await readJson<{ error: string }>(res);
        notify({ tone: "error", title: data.error ?? t("admin.schedule.removeFailed") });
        return;
      }
      await onRemoved();
      notify({ tone: "success", title: t("admin.schedule.removed", { scope: scopeKey }) });
    } catch (error) {
      console.error("Removing schedule override failed:", error);
      notify({ tone: "error", title: t("common.networkError") });
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  }

  return (
    <section aria-labelledby="admin-overrides-title" className={`${CARD_CLASS} p-5 sm:p-6`}>
      <h3 id="admin-overrides-title" className="font-display text-xl font-bold tracking-tight">
        {t("admin.schedule.activeOverrides", { n: overrides.length })}
      </h3>
      <ul className="mt-3 space-y-2">
        {overrides.map((o) => (
          <li
            key={o.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface-2 p-3"
          >
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{describe(o)}</p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                {o.isClosed ? (
                  <Pill tone="warn">{t("common.closed")}</Pill>
                ) : (
                  <span className="tabular">
                    {t("admin.schedule.hours", {
                      open: o.openingTime,
                      close: o.closingTime,
                      n: o.slotDuration,
                    })}
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRemoving(o)}
              aria-label={t("admin.schedule.removeFor", { scope: describe(o) })}
              className={buttonClass("dangerSoft", "md")}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t("admin.remove")}
            </button>
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={removing !== null}
        title={t("admin.schedule.confirmRemoveTitle")}
        body={t("admin.schedule.confirmRemoveBody", { scope: removing ? describe(removing) : "" })}
        confirmLabel={t("admin.remove")}
        busyLabel={t("admin.removing")}
        busy={busy}
        onConfirm={handleRemove}
        onClose={() => setRemoving(null)}
      />
    </section>
  );
}
