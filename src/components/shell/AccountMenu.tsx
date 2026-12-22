"use client";

import { LogOut, Moon, Sun } from "lucide-react";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { Dialog } from "@/components/ui/Dialog";
import { buttonClass } from "@/components/ui/button";
import { LanguageSwitch } from "./PreferenceControls";
import type { ShellUser } from "./AppShell";
import { useSignOut } from "./useSignOut";

export function Avatar({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const initials = name
    .replace(/^(dr|prof)\.?\s+/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  const box = size === "lg" ? "h-14 w-14 text-lg" : "h-9 w-9 text-sm";
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-night font-bold text-white ring-2 ring-accent/70 ${box}`}
    >
      {initials}
    </span>
  );
}

export function AccountMenu({
  user,
  open,
  onClose,
}: {
  user: ShellUser;
  open: boolean;
  onClose: () => void;
}) {
  const { t, theme, toggleTheme } = usePreferences();
  const { signOut, signingOut } = useSignOut();

  async function handleSignOut() {
    onClose();
    await signOut();
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={user.fullName}
      closeLabel={t("common.close")}
      locked={signingOut}
      eyebrow={
        <span className="inline-flex rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand">
          {t(`role.${user.role}`)}
        </span>
      }
    >
      <div className="flex items-center gap-4 rounded-2xl bg-surface-2 p-4">
        <Avatar name={user.fullName} size="lg" />
        <div className="min-w-0 text-sm">
          <p className="tabular font-semibold">{user.campusId}</p>
          <p className="truncate text-muted">{user.email}</p>
        </div>
      </div>

      <div className="mt-4 divide-y divide-line rounded-2xl border border-line">
        <div className="flex items-center justify-between gap-4 p-4">
          <span className="text-sm font-semibold">{t("nav.language")}</span>
          <LanguageSwitch />
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="flex w-full cursor-pointer items-center justify-between gap-4 p-4 text-left text-sm font-semibold hover:bg-surface-2"
        >
          {theme === "dark" ? t("nav.theme.light") : t("nav.theme.dark")}
          {theme === "dark" ? (
            <Sun className="h-5 w-5 text-muted" aria-hidden="true" />
          ) : (
            <Moon className="h-5 w-5 text-muted" aria-hidden="true" />
          )}
        </button>
      </div>

      <button
        type="button"
        onClick={handleSignOut}
        disabled={signingOut}
        className={buttonClass("dangerSoft", "lg", "mt-5 w-full")}
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        {signingOut ? t("nav.signingOut") : t("nav.signOut")}
      </button>
    </Dialog>
  );
}
