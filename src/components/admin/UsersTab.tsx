"use client";

import { useState } from "react";
import { Plus, ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import type { AdminUserDTO } from "@/lib/admin-service";
import { buttonClass } from "@/components/ui/button";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { jsonRequest, readJson } from "./api";
import { ConfirmDialog } from "./ConfirmDialog";
import { formatCount } from "./format";
import type { Notify } from "./types";
import { UserCreateDialog } from "./UserCreateDialog";
import { CARD_CLASS, EmptyState, Pill, SectionHeader, TH_CLASS } from "./ui";

interface UsersTabProps {
  adminId: string;
  users: AdminUserDTO[];
  refreshUsers: () => Promise<void>;
  notify: Notify;
}

export function UsersTab({ adminId, users, refreshUsers, notify }: UsersTabProps) {
  const { t, lang } = usePreferences();
  const [createOpen, setCreateOpen] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<AdminUserDTO | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  async function handleCreated(name: string) {
    setCreateOpen(false);
    await refreshUsers();
    notify({ tone: "success", title: t("admin.users.created", { name }) });
  }

  async function handleToggleVerified(u: AdminUserDTO) {
    notify(null);
    setPendingId(u.id);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, jsonRequest("PATCH", { isVerified: !u.isVerified }));
      const data = await readJson<{ error: string }>(res);
      if (!res.ok) {
        notify({ tone: "error", title: data.error ?? t("admin.users.verifyFailed") });
        return;
      }
      await refreshUsers();
      notify({
        tone: "success",
        title: t(u.isVerified ? "admin.users.nowUnverified" : "admin.users.nowVerified", {
          name: u.fullName,
        }),
      });
    } catch (error) {
      console.error("Updating verification failed:", error);
      notify({ tone: "error", title: t("common.networkError") });
    } finally {
      setPendingId(null);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    const u = deleting;
    notify(null);
    setDeleteBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, { method: "DELETE" });
      const data = await readJson<{ error: string }>(res);
      if (!res.ok) {
        notify({ tone: "error", title: data.error ?? t("admin.users.deleteFailed") });
        return;
      }
      await refreshUsers();
      notify({ tone: "success", title: t("admin.users.deleted", { name: u.fullName }) });
    } catch (error) {
      console.error("Deleting user failed:", error);
      notify({ tone: "error", title: t("common.networkError") });
    } finally {
      setDeleteBusy(false);
      setDeleting(null);
    }
  }

  function renderActions(u: AdminUserDTO, size: "sm" | "md", extra = "") {
    const isSelf = u.id === adminId;
    const hasHistory = u.bookingCount > 0;
    const VerifyIcon = u.isVerified ? ShieldOff : ShieldCheck;
    return (
      <>
        <button
          type="button"
          disabled={isSelf || pendingId === u.id}
          onClick={() => handleToggleVerified(u)}
          aria-label={t(u.isVerified ? "admin.users.unverifyFor" : "admin.users.verifyFor", { name: u.fullName })}
          className={buttonClass("secondary", size, extra)}
        >
          <VerifyIcon className="h-4 w-4" aria-hidden="true" />
          {u.isVerified ? t("admin.users.unverify") : t("admin.users.verify")}
        </button>
        <button
          type="button"
          disabled={isSelf || hasHistory}
          title={hasHistory ? t("admin.users.deleteBlocked") : undefined}
          onClick={() => setDeleting(u)}
          aria-label={t("admin.users.deleteFor", { name: u.fullName })}
          className={buttonClass("dangerSoft", size, extra)}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {t("admin.delete")}
        </button>
      </>
    );
  }

  const verificationPill = (u: AdminUserDTO) => (
    <Pill tone={u.isVerified ? "ok" : "danger"}>
      {u.isVerified ? t("admin.users.verified") : t("admin.users.unverified")}
    </Pill>
  );

  const selfTag = <Pill tone="muted">{t("admin.users.you")}</Pill>;

  return (
    <div className="space-y-4">
      <SectionHeader
        title={t("admin.users.title")}
        lead={t("admin.users.count", { n: users.length })}
        action={
          <button type="button" onClick={() => setCreateOpen(true)} className={buttonClass("primary", "md")}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("admin.users.add")}
          </button>
        }
      />

      {users.length === 0 ? (
        <EmptyState message={t("admin.users.empty")} />
      ) : (
        <>
          <div className={`${CARD_CLASS} hidden overflow-x-auto md:block`}>
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{t("admin.users.title")}</caption>
              <thead className="border-b border-line bg-surface-2/60">
                <tr>
                  <th scope="col" className={TH_CLASS}>{t("admin.col.name")}</th>
                  <th scope="col" className={TH_CLASS}>{t("admin.col.email")}</th>
                  <th scope="col" className={TH_CLASS}>{t("admin.col.role")}</th>
                  <th scope="col" className={TH_CLASS}>{t("admin.col.verification")}</th>
                  <th scope="col" className={`${TH_CLASS} text-right`}>{t("admin.col.bookings")}</th>
                  <th scope="col" className={`${TH_CLASS} text-right`}>{t("admin.col.actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-surface-2/50">
                    <td className="px-4 py-3">
                      <p className="flex items-center gap-2 font-semibold">
                        {u.fullName}
                        {u.id === adminId && selfTag}
                      </p>
                      <p className="tabular font-mono text-xs text-muted">{u.campusId}</p>
                    </td>
                    <td className="max-w-60 truncate px-4 py-3 text-muted">{u.email}</td>
                    <td className="whitespace-nowrap px-4 py-3">{t(`role.${u.role}`)}</td>
                    <td className="px-4 py-3">{verificationPill(u)}</td>
                    <td className="tabular px-4 py-3 text-right">{formatCount(u.bookingCount, lang)}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex justify-end gap-2">{renderActions(u, "sm")}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {users.map((u) => (
              <li key={u.id} className={`${CARD_CLASS} p-4`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {u.fullName}
                      {u.id === adminId && selfTag}
                    </p>
                    <p className="truncate text-sm text-muted">{u.email}</p>
                  </div>
                  {verificationPill(u)}
                </div>
                <p className="tabular mt-2 text-xs text-muted">
                  {u.campusId} · {t(`role.${u.role}`)} ·{" "}
                  {t("admin.users.bookingCount", { n: formatCount(u.bookingCount, lang) })}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">{renderActions(u, "md", "w-full")}</div>
              </li>
            ))}
          </ul>
        </>
      )}

      <UserCreateDialog open={createOpen} onClose={() => setCreateOpen(false)} onCreated={handleCreated} />

      <ConfirmDialog
        open={deleting !== null}
        title={t("admin.users.confirmDeleteTitle", { name: deleting?.fullName ?? "" })}
        body={t("admin.users.confirmDeleteBody", { email: deleting?.email ?? "" })}
        confirmLabel={t("admin.delete")}
        busyLabel={t("admin.removing")}
        busy={deleteBusy}
        onConfirm={handleDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
