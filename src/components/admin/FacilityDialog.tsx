"use client";

import { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import type { AdminFacilityDTO } from "@/lib/admin-service";
import { buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/Dialog";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { jsonRequest, readJson } from "./api";
import { CheckboxField, Field, FormError, INPUT_CLASS, TEXTAREA_CLASS } from "./ui";

export type FacilityDialogMode = { mode: "create" } | { mode: "edit"; target: AdminFacilityDTO };

interface FacilityDialogProps {
  mode: FacilityDialogMode | null;
  onClose: () => void;
  onSaved: (name: string, isEdit: boolean) => Promise<void>;
}

// The parent remounts this (new key) on every open, so initial state reflects the target.
export function FacilityDialog({ mode, onClose, onSaved }: FacilityDialogProps) {
  const { t } = usePreferences();
  const uid = useId();
  const target = mode?.mode === "edit" ? mode.target : null;
  const [code, setCode] = useState("");
  const [name, setName] = useState(target?.name ?? "");
  const [type, setType] = useState(target?.type ?? "Indoor Court");
  const [description, setDescription] = useState(target?.description ?? "");
  const [isActive, setIsActive] = useState(target?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = target
        ? await fetch(
            `/api/admin/facilities/${target.id}`,
            jsonRequest("PATCH", { name, type, description, isActive })
          )
        : await fetch(
            "/api/admin/facilities",
            jsonRequest("POST", { code, name, type, description })
          );
      const data = await readJson<{ error: string }>(res);
      if (!res.ok) {
        setError(data.error ?? t("admin.facilities.saveFailed"));
        return;
      }
      await onSaved(name, target !== null);
    } catch (err) {
      console.error("Saving facility failed:", err);
      setError(t("common.networkError"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={mode !== null}
      onClose={onClose}
      title={target ? t("admin.facilities.editTitle") : t("admin.facilities.addTitle")}
      closeLabel={t("common.close")}
      locked={saving}
      eyebrow={
        target && <span className="font-mono text-xs font-bold text-brand">{target.code}</span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {!target && (
          <Field
            label={t("admin.facilities.code")}
            htmlFor={`${uid}-code`}
            hint={t("admin.facilities.codeHint")}
          >
            <input
              id={`${uid}-code`}
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="FAC-TENNIS"
              className={INPUT_CLASS}
            />
          </Field>
        )}

        <Field label={t("admin.facilities.name")} htmlFor={`${uid}-name`}>
          <input
            id={`${uid}-name`}
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={INPUT_CLASS}
          />
        </Field>

        <Field label={t("admin.facilities.type")} htmlFor={`${uid}-type`}>
          <input
            id={`${uid}-type`}
            type="text"
            required
            value={type}
            onChange={(e) => setType(e.target.value)}
            className={INPUT_CLASS}
          />
        </Field>

        <Field label={t("admin.facilities.description")} htmlFor={`${uid}-desc`}>
          <textarea
            id={`${uid}-desc`}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={TEXTAREA_CLASS}
          />
        </Field>

        {target && (
          <CheckboxField
            id={`${uid}-active`}
            label={t("admin.facilities.activeLabel")}
            checked={isActive}
            onChange={setIsActive}
          />
        )}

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
            {saving ? t("admin.saving") : t("admin.save")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
