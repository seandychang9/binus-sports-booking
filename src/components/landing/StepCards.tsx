"use client";

import { Check, MapPin } from "lucide-react";
import { getSportMeta } from "@/lib/sports";
import { usePreferences } from "@/components/providers/PreferencesProvider";

const SPORTS = ["Basketball", "Futsal", "Volleyball", "Badminton"] as const;
const CARD = "w-full max-w-sm rounded-2xl border border-line bg-surface p-4 shadow-[0_18px_40px_rgb(20_30_45/0.12)]";

// One small piece of real product UI per journey step, in place of a paragraph.
export function StepCard({ step }: { step: 1 | 2 | 3 | 4 }) {
  const { t } = usePreferences();

  if (step === 1) {
    return (
      <div className={`${CARD} grid grid-cols-2 gap-2`} aria-hidden="true">
        {SPORTS.map((name, i) => {
          const meta = getSportMeta(name);
          const Icon = meta.icon;
          return (
            <span
              key={name}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold ${
                i === 0 ? "border-accent bg-accent-soft" : "border-line"
              }`}
            >
              <Icon className="h-4 w-4" />
              {meta.labelKey ? t(meta.labelKey) : name}
            </span>
          );
        })}
      </div>
    );
  }

  if (step === 2) {
    const times = ["06:00", "07:00", "08:00", "09:00", "10:00", "11:00"];
    return (
      <div className={CARD} aria-hidden="true">
        <div className="grid grid-cols-3 gap-2">
          {times.map((time, i) => (
            <span
              key={time}
              className={`tabular rounded-lg border py-2 text-center text-sm font-semibold ${
                i === 1
                  ? "border-[#1b1d21] bg-[#1b1d21] text-white dark:border-accent dark:bg-accent dark:text-on-accent"
                  : i === 3
                    ? "border-line text-muted line-through"
                    : "border-line"
              }`}
            >
              {time}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (step === 3) {
    return (
      <div className={`${CARD} flex items-center gap-4`} aria-hidden="true">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent">
          <Check className="h-6 w-6" strokeWidth={3} />
        </span>
        <span>
          <span className="block text-xs font-bold uppercase tracking-wider text-muted">{t("bookings.code")}</span>
          <span className="tabular block font-mono text-xl font-bold">BK-20261211-03E6</span>
        </span>
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-sm items-center justify-between gap-4 rounded-2xl bg-[#0b4a78] p-4 text-white shadow-[0_18px_40px_rgb(20_30_45/0.12)]" aria-hidden="true">
      <span className="flex items-center gap-3">
        <MapPin className="h-5 w-5 text-accent" />
        <span>
          <span className="block text-sm font-semibold">Multipurpose Hall</span>
          <span className="tabular block text-xs text-white/70">07:00–08:00 WIB</span>
        </span>
      </span>
      <span className="rounded-full bg-ok px-3 py-1 text-xs font-bold text-white">{t("status.ACTIVE")}</span>
    </div>
  );
}
