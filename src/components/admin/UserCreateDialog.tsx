"use client";

import { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import type { UserRole } from "@prisma/client";
import { buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/Dialog";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { jsonRequest, readJson } from "./api";
import { Field, FormError, INPUT_CLASS } from "./ui";

const ROLES: UserRole[] = ["STUDENT", "LECTURER", "STAFF", "ADMIN", "FACILITY_MANAGER"];
const BINUS_EMAIL = /^[^\s@]+@binus\.ac\.id$/i;

interface UserCreateDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: (name: string) => Promise<void>;
}

// Stays mounted while closed so a cancelled draft is still there on reopen, as before.
export function UserCreateDialog({ open, onClose, onCreated }: UserCreateDialogProps) {
  const { t } = usePreferences();
  const uid = useId();
  const [fullName, setFullName] = useState("");
  const [campusId, setCampusId] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("STUDENT");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleClose() {
    setError(null);
    onClose();
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!BINUS_EMAIL.test(email.trim())) {
      setError(t("admin.users.emailInvalid"));
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        "/api/admin/users",
        jsonRequest("POST", { fullName, campusId, email, role, password })
      );
      const data = await readJson<{ error: string }>(res);
      if (!res.ok) {
        setError(data.error ?? t("admin.users.createFailed"));
        return;
      }
      const createdName = fullName;
      setFullName("");
      setCampusId("");
      setEmail("");
      setPassword("");
      await onCreated(createdName);
    } catch (err) {
      console.error("Creating user failed:", err);
      setError(t("common.networkError"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={t("admin.users.createTitle")}
      closeLabel={t("common.close")}
      locked={saving}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label={t("admin.users.fullName")} htmlFor={`${uid}-name`}>
          <input
            id={`${uid}-name`}
            type="text"
            required
            autoComplete="off"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className={INPUT_CLASS}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("admin.users.campusId")} htmlFor={`${uid}-campus`}>
            <input
              id={`${uid}-campus`}
              type="text"
              required
              inputMode="numeric"
              autoComplete="off"
              value={campusId}
              onChange={(e) => setCampusId(e.target.value)}
              placeholder="2702100099"
              className={`${INPUT_CLASS} tabular`}
            />
          </Field>
          <Field label={t("admin.users.role")} htmlFor={`${uid}-role`}>
            <select
              id={`${uid}-role`}
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className={INPUT_CLASS}
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {t(`role.${r}`)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label={t("admin.users.email")} htmlFor={`${uid}-email`} hint={t("admin.users.emailHint")}>
          <input
            id={`${uid}-email`}
            type="email"
            required
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t("admin.users.emailPh")}
            className={INPUT_CLASS}
          />
        </Field>
        <Field label={t("admin.users.password")} htmlFor={`${uid}-password`} hint={t("admin.users.passwordHint")}>
          <input
            id={`${uid}-password`}
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={INPUT_CLASS}
          />
        </Field>

        <FormError message={error} />

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <button type="button" onClick={handleClose} disabled={saving} className={buttonClass("secondary", "md")}>
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={saving} className={buttonClass("primary", "md")}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {saving ? t("admin.users.creating") : t("admin.users.create")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
