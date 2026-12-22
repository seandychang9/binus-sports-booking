"use client";

import { useState } from "react";
import { PencilLine, Plus, Trash2 } from "lucide-react";
import type { AdminFacilityDTO } from "@/lib/admin-service";
import { getSportMeta } from "@/lib/sports";
import { Ball } from "@/components/landing/court/Balls";
import type { SportId } from "@/components/landing/court/sports";
import { buttonClass } from "@/components/ui/button";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { readJson } from "./api";
import { ConfirmDialog } from "./ConfirmDialog";
import { FacilityDialog, type FacilityDialogMode } from "./FacilityDialog";
import { formatCount } from "./format";
import type { Notify } from "./types";
import { CARD_CLASS, EmptyState, Pill, SectionHeader } from "./ui";

interface FacilitiesTabProps {
  facilities: AdminFacilityDTO[];
  canAddFacility: boolean;
  refreshFacilities: () => Promise<void>;
  notify: Notify;
}

export function FacilitiesTab({
  facilities,
  canAddFacility,
  refreshFacilities,
  notify,
}: FacilitiesTabProps) {
  const { t, lang } = usePreferences();
  const [dialog, setDialog] = useState<FacilityDialogMode | null>(null);
  // Bumped on every open so the dialog remounts with fresh form values.
  const [dialogKey, setDialogKey] = useState(0);
  const [removing, setRemoving] = useState<AdminFacilityDTO | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);

  function openDialog(mode: FacilityDialogMode) {
    setDialogKey((k) => k + 1);
    setDialog(mode);
  }

  async function handleSaved(name: string, isEdit: boolean) {
    setDialog(null);
    await refreshFacilities();
    notify({
      tone: "success",
      title: t(isEdit ? "admin.facilities.updated" : "admin.facilities.added", { name }),
    });
  }

  async function handleRemove() {
    if (!removing) return;
    const f = removing;
    notify(null);
    setRemoveBusy(true);
    try {
      const res = await fetch(`/api/admin/facilities/${f.id}`, { method: "DELETE" });
      const data = await readJson<{ mode: "deleted" | "deactivated"; error: string }>(res);
      if (!res.ok) {
        notify({ tone: "error", title: data.error ?? t("admin.facilities.removeFailed") });
        return;
      }
      await refreshFacilities();
      notify({
        tone: "success",
        title: t(
          data.mode === "deactivated" ? "admin.facilities.deactivated" : "admin.facilities.deleted",
          { name: f.name }
        ),
      });
    } catch (error) {
      console.error("Removing facility failed:", error);
      notify({ tone: "error", title: t("common.networkError") });
    } finally {
      setRemoveBusy(false);
      setRemoving(null);
    }
  }

  const removeHasHistory = (removing?.bookingCount ?? 0) > 0;

  return (
    <div className="space-y-4">
      <SectionHeader
        title={t("admin.facilities.title")}
        lead={t("admin.facilities.count", { n: facilities.length })}
        action={
          canAddFacility ? (
            <button
              type="button"
              onClick={() => openDialog({ mode: "create" })}
              className={buttonClass("primary", "md")}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("admin.facilities.add")}
            </button>
          ) : undefined
        }
      />

      {facilities.length === 0 ? (
        <EmptyState message={t("admin.facilities.empty")} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {facilities.map((f) => {
            const meta = getSportMeta(f.name);
            const Icon = meta.icon;
            const hasHistory = f.bookingCount > 0;
            const lower = f.name.toLowerCase();
            const sport: SportId | null =
              lower.includes("basketball") || lower.includes("basket")
                ? "basketball"
                : lower.includes("volleyball") || lower.includes("voli")
                  ? "volleyball"
                  : lower.includes("badminton") || lower.includes("bulu")
                    ? "badminton"
                    : lower.includes("futsal")
                      ? "futsal"
                      : null;
            return (
              <li key={f.id} className={`${CARD_CLASS} flex flex-col p-5`}>
                <div className="flex items-start gap-3">
                  {sport ? (
                    <span className="h-12 w-12 shrink-0" aria-hidden="true">
                      <Ball sport={sport} />
                    </span>
                  ) : (
                    <span
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${meta.tint}`}
                      aria-hidden="true"
                    >
                      <Icon className="h-6 w-6" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-xs font-semibold text-muted">{f.code}</p>
                    <h3 className="truncate font-display text-2xl font-bold leading-tight tracking-tight">
                      {f.name}
                    </h3>
                    <p className="truncate text-sm text-muted">{f.type}</p>
                  </div>
                  <Pill tone={f.isActive ? "ok" : "muted"}>
                    {f.isActive ? t("admin.facilities.active") : t("admin.facilities.inactive")}
                  </Pill>
                </div>
                <p className="mt-3 flex-1 text-sm text-muted">
                  {f.description || t("admin.facilities.noDescription")}
                </p>
                <p className="mt-3 text-sm">
                  <span className="tabular font-display text-xl font-bold">
                    {formatCount(f.bookingCount, lang)}
                  </span>{" "}
                  <span className="text-muted">{t("admin.facilities.bookingsLabel")}</span>
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4">
                  <button
                    type="button"
                    onClick={() => openDialog({ mode: "edit", target: f })}
                    aria-label={t("admin.facilities.editFor", { name: f.name })}
                    className={buttonClass("secondary", "md")}
                  >
                    <PencilLine className="h-4 w-4" aria-hidden="true" />
                    {t("admin.edit")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRemoving(f)}
                    aria-label={t(
                      hasHistory ? "admin.facilities.deactivateFor" : "admin.facilities.deleteFor",
                      { name: f.name }
                    )}
                    className={buttonClass("dangerSoft", "md")}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    {hasHistory ? t("admin.facilities.deactivate") : t("admin.delete")}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <FacilityDialog
        key={dialogKey}
        mode={dialog}
        onClose={() => setDialog(null)}
        onSaved={handleSaved}
      />

      <ConfirmDialog
        open={removing !== null}
        title={t(
          removeHasHistory ? "admin.facilities.confirmDeactivateTitle" : "admin.facilities.confirmDeleteTitle",
          { name: removing?.name ?? "" }
        )}
        body={t(
          removeHasHistory ? "admin.facilities.confirmDeactivateBody" : "admin.facilities.confirmDeleteBody",
          { n: removing?.bookingCount ?? 0 }
        )}
        confirmLabel={removeHasHistory ? t("admin.facilities.deactivate") : t("admin.delete")}
        busyLabel={t("admin.removing")}
        busy={removeBusy}
        onConfirm={handleRemove}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
