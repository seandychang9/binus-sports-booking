"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useTransition, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { useMediaQuery } from "@/components/motion/useMediaQuery";
import { formatJakartaDateTime, type UserPenaltyDTO } from "@/lib/booking-rules";
import type {
  CancelBookingResultDTO,
  DailyScheduleDTO,
  FacilityScheduleDTO,
  ScheduleSlotDTO,
} from "@/lib/booking-service";
import type { DayAvailability } from "@/lib/availability";
import { formatDate } from "@/lib/format";
import { BookingWizard, type WizardStart } from "@/components/booking-wizard/BookingWizard";
import type { SportId } from "@/components/landing/court/sports";
import { getSportMeta } from "@/lib/sports";
import { usePageTransition } from "@/components/providers/PageTransitionProvider";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { Notice } from "@/components/ui/Notice";
import { buttonClass } from "@/components/ui/button";
import { BookingDialog, type PickedSlot } from "./BookingDialog";
import { CalendarDeskMenu } from "./CalendarDeskMenu";
import { CourtFilter } from "./CourtFilter";
import { AgendaList } from "./AgendaList";
import { MonthCalendar, type ScheduleView } from "./MonthCalendar";
import { SlotGrid } from "./SlotGrid";
import { SlotMatrix } from "./SlotMatrix";
import { isSlotClickable } from "./slotStyles";

interface ScheduleMatrixClientProps {
  initialSchedule: DailyScheduleDTO;
  initialCourt: string | null;
  openWizard?: boolean;
  /** Availability dots for every day of the selected date's month (server-computed). */
  monthDays: DayAvailability[];
  user: { fullName: string; campusId: string };
}

type Banner = {
  tone: "success" | "warning" | "error";
  title: string;
  detail?: string;
  showLink?: boolean;
};

const scheduleRevealStyle = (si: number) => ({ "--si": si }) as CSSProperties;

function sportFromCourtName(name: string): SportId | null {
  const lower = name.toLowerCase();
  if (lower.includes("basketball")) return "basketball";
  if (lower.includes("volleyball")) return "volleyball";
  if (lower.includes("badminton")) return "badminton";
  if (lower.includes("futsal")) return "futsal";
  return null;
}

// Keep ?date= and ?court= in the address bar so a view can be shared or reloaded,
// without triggering a server round-trip.
function syncUrl(date: string, court: string | null) {
  const params = new URLSearchParams({ date });
  if (court) params.set("court", court);
  window.history.replaceState(null, "", `/schedule?${params.toString()}`);
}

export function ScheduleMatrixClient({
  initialSchedule,
  initialCourt,
  openWizard = false,
  monthDays,
  user,
}: ScheduleMatrixClientProps) {
  const router = useRouter();
  const [navigationPending, startNavigation] = useTransition();
  const narrow = useMediaQuery("(max-width: 767px)");
  const prefersReduced = useReducedMotion();
  const [chosenView, setView] = useState<ScheduleView | null>(null);
  const view: ScheduleView = chosenView ?? (narrow ? "agenda" : "grid");
  const { t, lang } = usePreferences();
  const { notifyScheduleReady, startReturnToHome } = usePageTransition();

  useLayoutEffect(() => {
    notifyScheduleReady();
  }, [notifyScheduleReady]);

  useEffect(() => {
    router.prefetch("/home");
  }, [router]);

  const [schedule, setSchedule] = useState(initialSchedule);
  const [penalty, setPenalty] = useState<UserPenaltyDTO | null>(initialSchedule.penalty);
  const [court, setCourt] = useState<string | null>(initialCourt);
  const [loading, setLoading] = useState(false);
  const scheduleCacheRef = useRef<Map<string, DailyScheduleDTO>>(
    new Map([[initialSchedule.date, initialSchedule]])
  );
  const fetchSeqRef = useRef(0);
  const [picked, setPicked] = useState<PickedSlot | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [wizard, setWizard] = useState<{ run: number; start: WizardStart } | null>(
    openWizard ? { run: 0, start: { facilityId: initialCourt, time: null } } : null
  );

  function goToMonth(month: string) {
    const date = month === schedule.nowDate.slice(0, 7) ? schedule.nowDate : `${month}-01`;
    startNavigation(() => router.push(`/schedule?date=${date}`));
  }

  function selectDate(date: string) {
    if (date.slice(0, 7) === schedule.date.slice(0, 7)) void loadSchedule(date);
    else startNavigation(() => router.push(`/schedule?date=${date}`));
  }

  const courtName = (facility: { name: string }) => {
    const key = getSportMeta(facility.name).labelKey;
    return key ? t(key) : facility.name;
  };

  async function loadSchedule(
    date: string,
    keepBanner = false,
    bypassCache = false
  ): Promise<void> {
    const seq = ++fetchSeqRef.current;
    if (!keepBanner) setBanner(null);

    const cached = !bypassCache ? scheduleCacheRef.current.get(date) : undefined;
    if (cached) {
      setSchedule(cached);
      if (cached.penalty !== undefined) setPenalty(cached.penalty);
      const stillExists = court && cached.facilities.some((f) => f.id === court);
      syncUrl(cached.date, stillExists ? court : null);
      if (!stillExists) setCourt(null);
      setLoading(false);
    } else {
      setLoading(true);
    }

    try {
      const response = await fetch(`/api/schedule?date=${encodeURIComponent(date)}`, { cache: "no-store" });
      const data = (await response.json()) as DailyScheduleDTO & { error?: string };
      if (seq !== fetchSeqRef.current) return;
      if (!response.ok) {
        if (!cached) {
          setBanner({ tone: "error", title: t("schedule.loadFailed"), detail: data.error });
        }
        return;
      }
      scheduleCacheRef.current.set(data.date, data);
      setSchedule(data);
      if (data.penalty !== undefined) {
        setPenalty(data.penalty);
      }
      const stillExists = court && data.facilities.some((f) => f.id === court);
      syncUrl(data.date, stillExists ? court : null);
      if (!stillExists) {
        setCourt(null);
      }
    } catch {
      if (seq === fetchSeqRef.current && !cached) {
        setBanner({ tone: "error", title: t("schedule.loadFailed"), detail: t("common.networkError") });
      }
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  }

  function selectCourt(id: string | null) {
    setCourt(id);
    syncUrl(schedule.date, id);
  }

  function pick(facility: FacilityScheduleDTO, slot: ScheduleSlotDTO) {
    if (!isSlotClickable(slot.status)) return;
    if (slot.status === "AVAILABLE") {
      setWizard((w) => ({
        run: (w?.run ?? 0) + 1,
        start: { facilityId: facility.id, time: slot.startTime },
      }));
      return;
    }
    setDialogError(null);
    setPicked({ facility, slot });
  }

  async function cancelBooking() {
    if (!picked?.slot.bookingId) return;
    setSubmitting(true);
    setDialogError(null);
    try {
      const response = await fetch(
        `/api/bookings/${encodeURIComponent(picked.slot.bookingId)}/cancel`,
        { method: "POST" }
      );
      const data = (await response.json()) as Partial<CancelBookingResultDTO> & {
        error?: string;
      };
      if (!response.ok || !data.booking) {
        setDialogError(data.error ?? t("schedule.cancelFailed"));
        return;
      }
      const cancelled = data.booking;
      if (data.penalty) {
        setPenalty(data.penalty);
      }
      setPicked(null);

      if (data.triggeredSuspension && data.penalty?.suspendedUntil) {
        setBanner({
          tone: "error",
          title: t("penalty.cancelledSuspendedMsg", {
            code: cancelled.bookingCode,
            until: formatJakartaDateTime(data.penalty.suspendedUntil, lang),
          }),
        });
      } else if (data.isLateCancel && data.penalty) {
        setBanner({
          tone: "warning",
          title: t("penalty.cancelledLateMsg", {
            code: cancelled.bookingCode,
            strikes: data.penalty.activeStrikes,
            max: data.penalty.maxStrikes,
          }),
          detail: t("penalty.strikesBody", { max: data.penalty.maxStrikes }),
        });
      } else {
        setBanner({
          tone: "success",
          title: t("schedule.cancelled", { code: cancelled.bookingCode }),
          detail: t("schedule.cancelledDetail", {
            court: courtName(cancelled.facility),
            start: cancelled.startTime,
            end: cancelled.endTime,
          }),
        });
      }

      scheduleCacheRef.current.delete(schedule.date);
      await loadSchedule(schedule.date, true, true);
      router.refresh();
    } catch {
      setDialogError(t("common.networkError"));
    } finally {
      setSubmitting(false);
    }
  }

  const selectedDay = monthDays.find((d) => d.date === schedule.date);
  const isDateBookable =
    schedule.date >= schedule.nowDate &&
    new Date(`${schedule.date}T00:00:00`).getDay() !== 0 &&
    selectedDay?.level !== "none";

  const occupiedTimes = new Set<string>();
  for (const f of schedule.facilities) {
    for (const s of f.slots) {
      if (s.status === "BOOKED_BY_YOU" || s.status === "UNAVAILABLE") {
        occupiedTimes.add(s.startTime);
      }
    }
  }

  const effectiveFacilities = isDateBookable
    ? schedule.facilities.map((f) => ({
        ...f,
        slots: f.slots.map((s) =>
          s.status === "AVAILABLE" && occupiedTimes.has(s.startTime)
            ? { ...s, isAvailable: false, status: "USER_CONFLICT" as const }
            : s
        ),
      }))
    : schedule.facilities.map((f) => ({
        ...f,
        isClosed: true,
        slots: f.slots.map((s) => ({
          ...s,
          isAvailable: false,
          status: "CLOSED" as const,
        })),
      }));

  const single = court ? effectiveFacilities.find((f) => f.id === court) ?? null : null;
  const isToday = schedule.date === schedule.nowDate;
  const busy = loading || navigationPending;

  const totalOpen = effectiveFacilities.reduce(
    (sum, f) => sum + f.slots.filter((s) => s.isAvailable).length,
    0
  );
  const totalSlots = effectiveFacilities.reduce((sum, f) => sum + f.slots.length, 0);
  const bookedByYouCount = schedule.facilities.reduce(
    (sum, f) => sum + f.slots.filter((s) => s.status === "BOOKED_BY_YOU").length,
    0
  );

  return (
    <div className="space-y-6 sm:space-y-8">
      <section id="booking-workspace" className="space-y-5">
        <div
          data-schedule-reveal
          style={scheduleRevealStyle(0)}
          className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
        >
          <div>
            <Link
              href="/home"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                startReturnToHome(single ? sportFromCourtName(single.name) : null);
              }}
              className="mb-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#DFD7C8] bg-white/85 px-4 text-xs font-bold text-[#101A29] transition-colors hover:border-[#005F92] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F92] dark:border-white/15 dark:bg-[#142235] dark:text-[#F5F2EB]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === "id" ? "Kembali" : "Back"}</span>
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-[#111C2D] sm:text-3xl dark:text-[#F5F2EB]">
              {t("schedule.title")}
            </h1>
            <p className="mt-0.5 text-sm text-[#334155] dark:text-[#A6B4C4]">
              {formatDate(schedule.date, lang, "long")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {bookedByYouCount > 0 && (
              <Link
                href="/bookings"
                className="inline-flex min-h-[44px] items-center rounded-full border border-[#005F92]/30 bg-[#005F92]/10 px-3.5 py-1 text-xs font-semibold text-[#005F92] transition-colors hover:bg-[#005F92] hover:text-white dark:border-[#66C2EC]/35 dark:bg-[#005F92]/25 dark:text-[#9FD8F5]"
              >
                {lang === "id"
                  ? `${bookedByYouCount} booking Anda hari ini`
                  : `${bookedByYouCount} booked by you today`}
              </Link>
            )}
            <span
              className={`tabular-nums rounded-full px-3 py-1 text-xs font-bold ${
                !isDateBookable
                  ? "bg-[#EAE3D7] text-[#334155] dark:bg-white/10 dark:text-[#A6B4C4]"
                  : totalOpen > 0
                    ? "bg-[#EBF5EE] text-[#14532D] dark:bg-[#0F2922] dark:text-[#A7F3D0]"
                    : "bg-danger-soft text-danger"
              }`}
            >
              {!isDateBookable
                ? lang === "id"
                  ? "Tutup"
                  : "Closed"
                : lang === "id"
                  ? `${totalOpen} / ${totalSlots} tersedia`
                  : `${totalOpen} / ${totalSlots} open`}
            </span>
          </div>
        </div>

        {/* Active 7-day booking suspension or active late-cancellation strike notice */}
        {penalty?.isSuspended && penalty.suspendedUntil ? (
          <Notice
            tone="error"
            title={t("penalty.suspendedTitle")}
            detail={t("penalty.suspendedBody", {
              until: formatJakartaDateTime(penalty.suspendedUntil, lang),
            })}
          />
        ) : penalty && penalty.activeStrikes > 0 ? (
          <Notice
            tone="warning"
            title={t("penalty.strikesTitle", {
              strikes: penalty.activeStrikes,
              max: penalty.maxStrikes,
            })}
            detail={t("penalty.strikesBody", { max: penalty.maxStrikes })}
          />
        ) : null}

        <div data-schedule-reveal style={scheduleRevealStyle(1)}>
          <CourtFilter
            facilities={effectiveFacilities}
            selected={court}
            onSelect={selectCourt}
          />
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-[296px_1fr] md:items-start xl:grid-cols-[324px_1fr]">
          <div data-schedule-reveal style={scheduleRevealStyle(2)} className="space-y-3 md:sticky md:top-24">
            <MonthCalendar
              month={schedule.date.slice(0, 7)}
              days={monthDays}
              selected={schedule.date}
              today={schedule.nowDate}
              busy={busy}
              view={view}
              onView={setView}
              onSelect={selectDate}
              onMonth={goToMonth}
            />

            <CalendarDeskMenu
              selectedDate={schedule.date}
              todayDate={schedule.nowDate}
              isDateBookable={isDateBookable}
              facilities={effectiveFacilities}
              singleCourt={single}
              monthDays={monthDays}
              bookedByYouCount={bookedByYouCount}
              busy={busy}
              onQuickBook={pick}
              onJumpToDate={selectDate}
            />
          </div>

          <div data-schedule-reveal style={scheduleRevealStyle(3)} className="min-w-0 space-y-3.5">
            {busy && (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <span role="status" aria-live="polite" className="text-xs font-medium text-[#334155] dark:text-[#A6B4C4]">
                  {lang === "id" ? "Memuat jadwal..." : "Loading schedule..."}
                </span>
              </div>
            )}

            {banner && (
              <Notice
                tone={banner.tone}
                title={banner.title}
                detail={banner.detail}
                onDismiss={() => setBanner(null)}
                dismissLabel={t("common.close")}
                action={
                  banner.showLink ? (
                    <Link href="/bookings" className={buttonClass("secondary", "sm")}>
                      {t("schedule.openBookings")}
                    </Link>
                  ) : undefined
                }
              />
            )}

            {effectiveFacilities.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[#DFD7C8] p-10 text-center text-sm text-[#334155] dark:border-white/15 dark:text-[#A6B4C4]">
                {t("schedule.noFacilities")}
              </p>
            ) : (
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${view}-${single?.id ?? "all"}-${schedule.date}`}
                  initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: prefersReduced ? 0.01 : 0.22, ease: [0.22, 1, 0.36, 1] }}
                >
                  {view === "agenda" ? (
                    <AgendaList facilities={single ? [single] : effectiveFacilities} busy={busy} onPick={pick} />
                  ) : single ? (
                    <SlotGrid facility={single} busy={busy} onPick={pick} />
                  ) : (
                    <SlotMatrix
                      facilities={effectiveFacilities}
                      currentHour={isToday ? schedule.nowTime.slice(0, 2) : null}
                      busy={busy}
                      onPick={pick}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            )}
          </div>
        </div>
      </section>

      {wizard && (
        <BookingWizard
          key={wizard.run}
          open
          start={wizard.start}
          initialSchedule={schedule}
          penalty={penalty}
          user={user}
          onClose={() => setWizard(null)}
          onBooked={(created) => {
            setBanner({
              tone: "success",
              title: t("schedule.booked", { code: created.bookingCode }),
              detail: t("schedule.bookedDetail", {
                court: courtName(created.facility),
                date: formatDate(created.bookingDate, lang, "long"),
                start: created.startTime,
                end: created.endTime,
              }),
              showLink: true,
            });
            scheduleCacheRef.current.delete(schedule.date);
            void loadSchedule(schedule.date, true, true);
            router.refresh();
          }}
        />
      )}

      <BookingDialog
        picked={picked}
        date={schedule.date}
        now={{ date: schedule.nowDate, time: schedule.nowTime }}
        penalty={penalty}
        submitting={submitting}
        error={dialogError}
        onCancelBooking={cancelBooking}
        onClose={() => !submitting && setPicked(null)}
      />
    </div>
  );
}
