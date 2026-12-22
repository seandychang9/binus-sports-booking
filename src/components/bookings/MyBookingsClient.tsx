"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, CalendarPlus, Lock, Search, ShieldCheck } from "lucide-react";
import type { BookingStatus, UserRole } from "@prisma/client";
import {
  formatJakartaDateTime,
  LATE_CANCEL_WINDOW_MINUTES,
  MAX_LATE_CANCEL_STRIKES,
  minutesUntilSessionStart,
  type UserPenaltyDTO,
} from "@/lib/booking-rules";
import type { CancelBookingResultDTO, UserBookingDTO } from "@/lib/booking-service";
import { formatDate, formatMonth } from "@/lib/format";
import { computeHomeStats, upcomingBookings } from "@/lib/home-stats";
import { getSportMeta } from "@/lib/sports";
import { usePageTransition } from "@/components/providers/PageTransitionProvider";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { Dialog } from "@/components/ui/Dialog";
import { Notice } from "@/components/ui/Notice";
import { buttonClass } from "@/components/ui/button";
import { BookingTicket } from "./BookingTicket";

type Filter = "ALL" | BookingStatus;

function getLiveJakartaTime(): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const hour = pick("hour") === "24" ? "00" : pick("hour");
  return {
    date: `${pick("year")}-${pick("month")}-${pick("day")}`,
    time: `${hour}:${pick("minute")}`,
  };
}

interface MyBookingsClientProps {
  initialBookings: UserBookingDTO[];
  initialPenalty: UserPenaltyDTO;
  now: { date: string; time: string };
  user: { fullName: string; role: UserRole; campusId: string };
}

function greetingKey(time: string): "home.greeting.morning" | "home.greeting.afternoon" | "home.greeting.evening" {
  const hour = Number(time.slice(0, 2));
  if (hour < 12) return "home.greeting.morning";
  if (hour < 17) return "home.greeting.afternoon";
  return "home.greeting.evening";
}

export function MyBookingsClient({
  initialBookings,
  initialPenalty,
  now,
  user,
}: MyBookingsClientProps) {
  const { t, lang } = usePreferences();
  const { notifyBookingsReady } = usePageTransition();
  const prefersReduced = useReducedMotion();

  useLayoutEffect(() => {
    notifyBookingsReady();
  }, [notifyBookingsReady]);

  const [bookings, setBookings] = useState(initialBookings);
  const [penalty, setPenalty] = useState<UserPenaltyDTO>(initialPenalty);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [search, setSearch] = useState("");
  const [target, setTarget] = useState<UserBookingDTO | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [banner, setBanner] = useState<{
    tone: "success" | "warning" | "error";
    message: string;
    detail?: string;
  } | null>(null);
  const [liveNow, setLiveNow] = useState(now);

  useEffect(() => {
    const sync = () => setLiveNow(getLiveJakartaTime());
    sync();
    const id = window.setInterval(sync, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const sportName = (name: string) => {
    const key = getSportMeta(name).labelKey;
    return key ? t(key) : name;
  };

  async function refresh() {
    try {
      const response = await fetch("/api/bookings", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as {
        bookings: UserBookingDTO[];
        penalty?: UserPenaltyDTO;
      };
      setBookings(data.bookings);
      if (data.penalty) setPenalty(data.penalty);
    } catch (error) {
      console.error("Refreshing bookings failed", error);
    }
  }

  async function confirmCancel() {
    if (!target) return;
    setCancelling(true);
    setBanner(null);
    try {
      const response = await fetch(`/api/bookings/${encodeURIComponent(target.id)}/cancel`, {
        method: "POST",
      });
      const data = (await response.json()) as Partial<CancelBookingResultDTO> & {
        error?: string;
      };
      if (!response.ok || !data.booking) {
        setBanner({ tone: "error", message: data.error ?? t("bookings.cancelFailed") });
      } else {
        if (data.penalty) setPenalty(data.penalty);
        if (data.triggeredSuspension && data.penalty?.suspendedUntil) {
          setBanner({
            tone: "error",
            message: t("penalty.cancelledSuspendedMsg", {
              code: data.booking.bookingCode,
              until: formatJakartaDateTime(data.penalty.suspendedUntil, lang),
            }),
          });
        } else if (data.isLateCancel && data.penalty) {
          setBanner({
            tone: "warning",
            message: t("penalty.cancelledLateMsg", {
              code: data.booking.bookingCode,
              strikes: data.penalty.activeStrikes,
              max: data.penalty.maxStrikes,
            }),
            detail: t("penalty.strikesBody", { max: data.penalty.maxStrikes }),
          });
        } else {
          setBanner({
            tone: "success",
            message: t("bookings.cancelledMsg", { code: data.booking.bookingCode }),
          });
        }
      }
      setTarget(null);
      await refresh();
    } catch {
      setBanner({ tone: "error", message: t("common.networkError") });
    } finally {
      setCancelling(false);
    }
  }

  const counts: Record<Filter, number> = {
    ALL: bookings.length,
    ACTIVE: bookings.filter((b) => b.status === "ACTIVE").length,
    COMPLETED: bookings.filter((b) => b.status === "COMPLETED").length,
    CANCELLED: bookings.filter((b) => b.status === "CANCELLED").length,
  };

  const stats = computeHomeStats(bookings, liveNow.date);
  const upcoming = upcomingBookings(bookings, liveNow.date, liveNow.time);
  const nextSession = upcoming[0] ?? null;
  const periodLabel = formatMonth(liveNow.date, lang);
  const favLabel = stats.favourite ? sportName(stats.favourite.name) : t("home.statFavNone");

  const query = search.trim().toLowerCase();
  const visible = bookings.filter((b) => {
    if (filter !== "ALL" && b.status !== filter) return false;
    if (!query) return true;
    const participantFields = b.participants.flatMap((p) =>
      p.fullName ? [p.nim, p.fullName] : [p.nim]
    );
    return [
      b.bookingCode,
      b.facility.name,
      sportName(b.facility.name),
      b.bookingDate,
      ...participantFields,
    ].some((field) => field.toLowerCase().includes(query));
  });

  const statusTiles: { key: BookingStatus; label: string; count: number; labelClass: string }[] = [
    { key: "ACTIVE", label: t("status.ACTIVE"), count: counts.ACTIVE, labelClass: "text-[#14532D] dark:text-[#A7F3D0]" },
    { key: "COMPLETED", label: t("status.COMPLETED"), count: counts.COMPLETED, labelClass: "text-[#005F92] dark:text-[#66C2EC]" },
    { key: "CANCELLED", label: t("status.CANCELLED"), count: counts.CANCELLED, labelClass: "text-[#92400E] dark:text-[#FDE68A]" },
  ];

  const targetMinsUntil = target
    ? minutesUntilSessionStart(target.bookingDate, target.startTime, liveNow)
    : 0;
  const targetIsLateCancel =
    Boolean(target) && targetMinsUntil > 0 && targetMinsUntil <= LATE_CANCEL_WINDOW_MINUTES;
  const nextStrikeIfCancelled = Math.min(MAX_LATE_CANCEL_STRIKES, penalty.activeStrikes + 1);
  const willSuspendOnCancel = nextStrikeIfCancelled >= MAX_LATE_CANCEL_STRIKES;

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReduced ? 0.01 : 0.36, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      {/* Active 7-day booking suspension banner */}
      {penalty.isSuspended && penalty.suspendedUntil && (
        <Notice
          tone="error"
          title={t("penalty.suspendedTitle")}
          detail={t("penalty.suspendedBody", {
            until: formatJakartaDateTime(penalty.suspendedUntil, lang),
          })}
        />
      )}

      {/* BINUS Maya-style Greeting Banner (Role card left, greeting center, next session right) */}
      <section
        data-bookings-banner
        aria-label={t("bookings.title")}
        className="overflow-hidden rounded-3xl bg-[linear-gradient(108deg,#004E89_0%,#006BA6_40%,#7C6231_78%,#B8761A_100%)] p-5 text-white shadow-card sm:p-6"
      >
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[240px_1fr_290px] lg:items-center">
          {/* Left Role & Campus Card */}
          <div className="rounded-2xl bg-[#022B59]/88 p-4 ring-1 ring-white/15">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/75">
              {t("home.role")}
            </p>
            <p className="mt-1.5 text-lg font-extrabold leading-tight text-white">
              {t(`role.${user.role}`)}
            </p>
            <p className="mt-0.5 text-xs text-white/85">BINUS @Malang</p>
            <p className="mt-0.5 font-mono text-xs text-white/75">{user.campusId}</p>
          </div>

          {/* Center Greeting */}
          <div className="min-w-0 lg:px-2">
            <p className="text-sm font-medium text-white/85">{t(greetingKey(liveNow.time))}</p>
            <h1 className="mt-1 truncate text-2xl font-extrabold uppercase tracking-tight sm:text-3xl">
              {user.fullName}
            </h1>
            <p className="mt-1.5 text-xs font-medium tabular-nums text-white/85">
              {formatDate(liveNow.date, lang, "long")} · {liveNow.time} WIB
            </p>
          </div>

          {/* Right Upcoming Session & Primary CTA */}
          <div className="rounded-2xl bg-[#022B59]/45 p-4 ring-1 ring-white/15 lg:text-left">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/80">
              {t("home.next")}
            </p>
            {nextSession ? (
              <div className="mt-1.5">
                <p className="text-base font-extrabold leading-tight text-white">
                  {sportName(nextSession.facility.name)}
                </p>
                <p className="tabular mt-0.5 text-xs text-white/85">
                  {formatDate(nextSession.bookingDate, lang, "short")} · {nextSession.startTime} - {nextSession.endTime} WIB
                </p>
                <span className="mt-2 inline-block h-2 w-2 rounded-full bg-[#F3A823]" aria-hidden="true" />
              </div>
            ) : (
              <p className="mt-1.5 text-sm font-semibold text-white/90">{t("home.nextNone")}</p>
            )}
            <Link
              href="/schedule"
              className="mt-3.5 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F3A823] px-4 py-2 text-xs font-extrabold text-[#101A29] transition-colors hover:bg-[#F7B742] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t("home.bookNow")}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 3-Column BINUS Maya Dashboard Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Column 1: My Calendar */}
        <section className="flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-card">
          <h2 className="text-base font-bold text-ink">{t("home.colCalendar")}</h2>
          {upcoming.length === 0 ? (
            <div className="flex flex-1 flex-col items-start justify-center py-8">
              <p className="text-sm text-muted">{t("home.nextNone")}</p>
              <Link
                href="/schedule"
                className="mt-2 inline-flex min-h-[44px] items-center text-sm font-bold text-[#005F92] hover:underline dark:text-[#66C2EC]"
              >
                {t("home.bookNow")}
              </Link>
            </div>
          ) : (
            <ol className="relative mt-4 space-y-4 border-l-2 border-line pl-4">
              {upcoming.slice(0, 4).map((b) => (
                <li key={b.id} className="relative">
                  <span
                    className="absolute -left-[23px] top-1.5 h-3 w-3 rounded-full border-2 border-surface bg-[#0098DB]"
                    aria-hidden="true"
                  />
                  <p className="text-xs font-semibold text-muted">
                    {formatDate(b.bookingDate, lang, "short")}
                  </p>
                  <div className="mt-1 rounded-xl border border-line bg-surface-2/40 px-3 py-2.5">
                    <p className="text-sm font-bold text-ink">{sportName(b.facility.name)}</p>
                    <p className="tabular mt-0.5 text-xs text-muted">
                      {b.startTime} - {b.endTime} WIB · {b.bookingCode}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Column 2: Activity & Live Late-Cancellation Strike Tracker */}
        <section className="flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-ink">{t("home.colActivity")}</h2>
            <span className="tabular rounded-full bg-[#0066A4] px-2.5 py-0.5 text-xs font-bold text-white dark:bg-[#0098DB] dark:text-[#04121A]">
              {lang === "id" ? `${stats.totalSessions} sesi` : `${stats.totalSessions} booked`}
            </span>
          </div>

          <p className="mt-1 text-sm font-semibold text-ink">{periodLabel}</p>

          {/* Late-Cancellation Strike Meter */}
          <div
            className={`mt-4 rounded-xl border p-3.5 text-xs ${
              penalty.isSuspended
                ? "border-danger/35 bg-danger-soft text-ink"
                : penalty.activeStrikes > 0
                  ? "border-warn/35 bg-warn-soft text-ink"
                  : "border-[#0066A4]/20 bg-[#EBF6FC] text-[#0B2239] dark:border-[#66C2EC]/25 dark:bg-[#003B73]/35 dark:text-[#E2F2FC]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-bold">
                {penalty.isSuspended ? (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-danger" aria-hidden="true" />
                ) : penalty.activeStrikes > 0 ? (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warn" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#0066A4] dark:text-[#66C2EC]" aria-hidden="true" />
                )}
                <span>{t("penalty.policyTitle")}</span>
              </span>
              <span className="tabular font-bold">
                {penalty.isSuspended && penalty.suspendedUntil
                  ? t("penalty.statusLocked", {
                      until: formatJakartaDateTime(penalty.suspendedUntil, lang),
                    })
                  : penalty.activeStrikes > 0
                    ? t("penalty.statusWarn", {
                        strikes: penalty.activeStrikes,
                        max: penalty.maxStrikes,
                      })
                    : t("penalty.statusClean", { max: penalty.maxStrikes })}
              </span>
            </div>

            <div
              className="mt-2.5 grid grid-cols-3 gap-1.5"
              aria-hidden="true"
            >
              {Array.from({ length: penalty.maxStrikes }, (_, idx) => {
                const filled = idx < penalty.activeStrikes;
                return (
                  <span
                    key={idx}
                    className={`h-2 rounded-full ${
                      filled
                        ? penalty.isSuspended
                          ? "bg-danger"
                          : "bg-warn"
                        : "bg-black/12 dark:bg-white/15"
                    }`}
                  />
                );
              })}
            </div>
            <p className="mt-2 leading-relaxed opacity-90">{t("login.rule3")}</p>
          </div>

          <dl className="mt-4 grid grid-cols-2 divide-x divide-line rounded-xl border border-line">
            <div className="px-3.5 py-3">
              <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                {t("home.statHours")}
              </dt>
              <dd className="tabular mt-1 text-lg font-extrabold text-ink">
                {t("common.hours", { n: stats.courtHoursThisMonth })}
              </dd>
            </div>
            <div className="px-3.5 py-3">
              <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                {t("home.statFav")}
              </dt>
              <dd className="mt-1 truncate text-base font-bold text-ink">{favLabel}</dd>
            </div>
          </dl>
        </section>

        {/* Column 3: Booking Summary */}
        <section className="flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-card">
          <h2 className="text-base font-bold text-ink">{t("home.colStatus")}</h2>
          <div className="mt-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">
              {t("home.period")}
            </p>
            <p className="mt-0.5 text-sm font-bold text-ink">{periodLabel}</p>
          </div>

          <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.1em] text-muted">
            {t("home.statusLabel")}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            {statusTiles.map((tile) => {
              const active = filter === tile.key;
              return (
                <button
                  key={tile.key}
                  type="button"
                  onClick={() => setFilter(active ? "ALL" : tile.key)}
                  aria-pressed={active}
                  className={`min-h-[64px] cursor-pointer rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                    active
                      ? "border-[#0098DB] bg-[#EBF6FC] dark:bg-[#003B73]/40"
                      : "border-line bg-surface hover:border-[#0098DB]/50"
                  }`}
                >
                  <span className={`block text-xs font-bold ${tile.labelClass}`}>{tile.label}</span>
                  <span className="tabular mt-1 block text-xl font-extrabold text-ink">{tile.count}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {banner && (
        <Notice
          tone={banner.tone}
          title={banner.message}
          detail={banner.detail}
          onDismiss={() => setBanner(null)}
          dismissLabel={t("common.close")}
        />
      )}

      {/* Detailed Booking Tickets List */}
      <section aria-label={t("bookings.title")} className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-bold text-ink">
              {filter === "ALL" ? t("bookings.title") : t(`bookings.filter.${filter}`)}
            </h2>
            {filter !== "ALL" && (
              <button
                type="button"
                onClick={() => setFilter("ALL")}
                className="inline-flex min-h-[44px] cursor-pointer items-center text-xs font-bold text-[#005F92] hover:underline dark:text-[#66C2EC]"
              >
                {t("bookings.filter.ALL")} ({counts.ALL})
              </button>
            )}
          </div>
          <label className="relative block sm:w-72">
            <span className="sr-only">{t("bookings.search")}</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("bookings.search")}
              className="h-11 w-full rounded-full border border-line bg-surface pl-10 pr-4 text-sm placeholder:text-muted/80 focus:border-[#0098DB] focus:outline-none focus:ring-4 focus:ring-[#0098DB]/15"
            />
          </label>
        </div>
        {visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-surface p-10 text-center">
            <p className="font-semibold text-ink">
              {bookings.length === 0 ? t("bookings.empty") : t("bookings.emptyFiltered")}
            </p>
            {bookings.length === 0 && (
              <Link href="/schedule" className={buttonClass("primary", "md", "mt-4")}>
                {t("bookings.browse")}
              </Link>
            )}
          </div>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {visible.map((booking) => (
              <li key={booking.id}>
                <BookingTicket booking={booking} onCancel={setTarget} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog
        open={target !== null}
        onClose={() => setTarget(null)}
        locked={cancelling}
        title={t("bookings.cancelTitle")}
        closeLabel={t("common.close")}
        eyebrow={
          target && (
            <span className="tabular inline-flex rounded-full bg-danger-soft px-2.5 py-1 font-mono text-xs font-bold text-danger">
              {target.bookingCode}
            </span>
          )
        }
      >
        {target && (
          <>
            <p className="text-muted">
              {t("bookings.cancelBody", {
                court: sportName(target.facility.name),
                date: formatDate(target.bookingDate, lang, "long"),
                start: target.startTime,
                end: target.endTime,
              })}
            </p>

            {targetIsLateCancel && (
              <div
                role="alert"
                className={`mt-4 flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${
                  willSuspendOnCancel
                    ? "border-danger/35 bg-danger-soft text-ink"
                    : "border-warn/35 bg-warn-soft text-ink"
                }`}
              >
                <AlertTriangle
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    willSuspendOnCancel ? "text-danger" : "text-warn"
                  }`}
                  aria-hidden="true"
                />
                <p className="font-medium">
                  {willSuspendOnCancel
                    ? t("penalty.lateCancelFinalWarn", {
                        mins: targetMinsUntil,
                        max: MAX_LATE_CANCEL_STRIKES,
                      })
                    : t("penalty.lateCancelWarn", {
                        mins: targetMinsUntil,
                        next: nextStrikeIfCancelled,
                        max: MAX_LATE_CANCEL_STRIKES,
                      })}
                </p>
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setTarget(null)}
                disabled={cancelling}
                className={buttonClass("secondary", "lg")}
              >
                {t("bookings.keep")}
              </button>
              <button
                type="button"
                onClick={confirmCancel}
                disabled={cancelling}
                className={buttonClass("danger", "lg")}
              >
                {cancelling ? t("schedule.cancelling") : t("bookings.confirmCancel")}
              </button>
            </div>
          </>
        )}
      </Dialog>
    </motion.div>
  );
}
