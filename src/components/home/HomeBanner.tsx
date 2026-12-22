"use client";

import Link from "next/link";
import { useRef } from "react";
import { ArrowRight, CalendarPlus, Clock3, MapPin } from "lucide-react";
import type { UserRole } from "@prisma/client";
import type { UserBookingDTO } from "@/lib/booking-service";
import type { JakartaNow } from "@/lib/datetime";
import { formatDate, greetingKey } from "@/lib/format";
import { getSportMeta } from "@/lib/sports";
import { usePointerTilt } from "@/components/motion/hooks";
import { usePreferences } from "@/components/providers/PreferencesProvider";

interface HomeBannerProps {
  user: { fullName: string; campusId: string; role: UserRole };
  now: JakartaNow;
  next: UserBookingDTO | null;
}

function firstName(fullName: string): string {
  return fullName.replace(/^(dr|prof)\.?\s+/i, "").split(/\s+/)[0] ?? fullName;
}

// Greeting banner: BINUS navy to cyan to gold, greeting and role on the left,
// next session on the right. A faint court circle drifts with the pointer.
export function HomeBanner({ user, now, next }: HomeBannerProps) {
  const { t, lang } = usePreferences();
  const ref = useRef<HTMLElement>(null);
  usePointerTilt(ref);
  const sport = next ? getSportMeta(next.facility.name) : null;
  const SportIcon = sport?.icon;

  return (
    <section
      ref={ref}
      className="relative isolate overflow-hidden rounded-3xl bg-[linear-gradient(115deg,#0b4f6c_0%,#0077b6_42%,#0095d9_68%,#f2a922_104%)] p-6 text-white shadow-card sm:p-8"
    >
      <svg
        viewBox="0 0 400 400"
        aria-hidden="true"
        className="parallax-layer pointer-events-none absolute -right-24 -top-28 -z-10 h-[420px] w-[420px] text-white/15 [--depth:30px]"
      >
        <circle cx="200" cy="200" r="150" fill="none" stroke="currentColor" strokeWidth="3" />
        <circle cx="200" cy="200" r="40" fill="none" stroke="currentColor" strokeWidth="3" />
        <line x1="200" y1="0" x2="200" y2="400" stroke="currentColor" strokeWidth="3" />
      </svg>

      <div className="grid gap-6 lg:grid-cols-[1fr_minmax(0,24rem)] lg:items-center">
        <div>
          <p className="text-sm text-white/80">{formatDate(now.date, lang, "long")}</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
            {t(greetingKey(now.time)).replace(/,$/, "")}, {firstName(user.fullName)}!
          </h1>
          <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/25">
              {t(`role.${user.role}`)} • BINUS @Malang
            </span>
            <span className="tabular inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/25">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              Multipurpose Hall • 06:00–19:00
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-surface p-5 text-ink shadow-xl">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">{t("home.next")}</p>
          {next && sport && SportIcon ? (
            <>
              <div className="mt-3 flex items-center gap-3">
                <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${sport.tint}`}>
                  <SportIcon className="h-6 w-6" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-lg font-bold leading-tight">{sport.labelKey ? t(sport.labelKey) : next.facility.name}</p>
                  <p className="tabular mt-0.5 flex items-center gap-1.5 text-sm text-muted">
                    <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatDate(next.bookingDate, lang)} · {next.startTime}–{next.endTime}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-dashed border-line pt-3">
                <span className="tabular font-mono text-sm font-bold">{next.bookingCode}</span>
                <Link
                  href="/bookings"
                  className="group inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-bold text-on-accent"
                >
                  {t("home.open")}
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              </div>
            </>
          ) : (
            <>
              <p className="mt-2 font-semibold">{t("home.nextNone")}</p>
              <Link
                href="/schedule?book=1"
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-accent px-5 text-sm font-bold text-on-accent"
              >
                <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                {t("home.bookNow")}
              </Link>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
