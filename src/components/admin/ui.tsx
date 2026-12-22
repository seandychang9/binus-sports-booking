"use client";

import { CircleAlert } from "lucide-react";
import type { BookingStatus } from "@prisma/client";
import { getSportMeta } from "@/lib/sports";
import { Ball } from "@/components/landing/court/Balls";
import type { SportId } from "@/components/landing/court/sports";
import { usePreferences } from "@/components/providers/PreferencesProvider";

export const INPUT_CLASS =
  "h-11 w-full min-w-0 rounded-xl border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted/70 disabled:opacity-55";

export const TEXTAREA_CLASS =
  "w-full min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-muted/70";

export const CARD_CLASS = "rounded-3xl border border-line bg-surface shadow-card";

export const TH_CLASS = "px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted";

interface FieldProps {
  label: string;
  htmlFor: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}

export function Field({ label, htmlFor, hint, className = "", children }: FieldProps) {
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-ink">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

interface CheckboxFieldProps {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function CheckboxField({ id, label, checked, onChange }: CheckboxFieldProps) {
  return (
    <label
      htmlFor={id}
      className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm font-medium"
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-5 w-5 shrink-0 cursor-pointer accent-brand"
      />
      {label}
    </label>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-sm text-ink"
    >
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
      {message}
    </p>
  );
}

const STATUS_TONE: Record<BookingStatus, string> = {
  ACTIVE: "bg-ok-soft text-ok",
  COMPLETED: "bg-brand-soft text-brand",
  CANCELLED: "bg-surface-2 text-muted",
};

const STATUS_DOT: Record<BookingStatus, string> = {
  ACTIVE: "bg-ok",
  COMPLETED: "bg-brand",
  CANCELLED: "bg-muted",
};

export function StatusBadge({ status }: { status: BookingStatus }) {
  const { t } = usePreferences();
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_TONE[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} aria-hidden="true" />
      {t(`status.${status}`)}
    </span>
  );
}

interface PillProps {
  tone: "ok" | "muted" | "danger" | "warn";
  children: React.ReactNode;
}

const PILL_TONE: Record<PillProps["tone"], string> = {
  ok: "bg-ok-soft text-ok",
  muted: "bg-surface-2 text-muted",
  danger: "bg-danger-soft text-danger",
  warn: "bg-warn-soft text-warn",
};

export function Pill({ tone, children }: PillProps) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${PILL_TONE[tone]}`}
    >
      {children}
    </span>
  );
}

function sportIdFromName(name: string): SportId | null {
  const lower = name.toLowerCase();
  if (lower.includes("basketball") || lower.includes("basket")) return "basketball";
  if (lower.includes("volleyball") || lower.includes("voli")) return "volleyball";
  if (lower.includes("badminton") || lower.includes("bulu")) return "badminton";
  if (lower.includes("futsal")) return "futsal";
  return null;
}

// Facility names are admin-editable, so the chip shows the stored name with the sport ball/shuttle.
export function FacilityChip({ name }: { name: string }) {
  const meta = getSportMeta(name);
  const sport = sportIdFromName(name);
  const Icon = meta.icon;
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      {sport ? (
        <span className="h-7 w-7 shrink-0" aria-hidden="true">
          <Ball sport={sport} />
        </span>
      ) : (
        <span
          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${meta.tint}`}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </span>
      )}
      <span className="truncate font-medium">{name}</span>
    </span>
  );
}

interface SectionHeaderProps {
  id?: string;
  title: string;
  lead?: string;
  action?: React.ReactNode;
}

export function SectionHeader({ id, title, lead, action }: SectionHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 id={id} className="font-display text-2xl font-bold tracking-tight">
          {title}
        </h2>
        {lead && <p className="mt-0.5 text-sm text-muted">{lead}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return <p className="rounded-2xl bg-surface-2 p-6 text-center text-sm text-muted">{message}</p>;
}
