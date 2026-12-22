"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  Lock,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  formatJakartaDateTime,
  getSportFormats,
  isValidBinusNim,
  normalizeNim,
  validateNimSlots,
  validateParticipantNims,
  type SportMatchFormat,
  type UserPenaltyDTO,
} from "@/lib/booking-rules";
import type { DailyScheduleDTO, UserBookingDTO } from "@/lib/booking-service";
import { formatDate } from "@/lib/format";
import { getSportMeta } from "@/lib/sports";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { Dialog } from "@/components/ui/Dialog";
import { WizardSidebar } from "./WizardSidebar";
import { CourtStep, DoneStep, TimeStep } from "./WizardSteps";

export interface WizardStart {
  facilityId: string | null;
  time: string | null;
}

interface NimLookupEntry {
  checking: boolean;
  found?: boolean;
  fullName?: string | null;
  isVerified?: boolean;
  isSuspended?: boolean;
}

interface BookingWizardProps {
  open: boolean;
  onClose: () => void;
  start: WizardStart;
  initialSchedule: DailyScheduleDTO;
  penalty?: UserPenaltyDTO | null;
  user: { fullName: string; campusId: string };
  onBooked: (booking: UserBookingDTO) => void;
}

const TITLES = ["wizard.s1Title", "wizard.s2Title", "wizard.s3Title"] as const;

function adjustNimsForFormat(current: string[], format: SportMatchFormat): string[] {
  let next = [...current];
  // When shrinking, drop trailing blank slots first before slicing to maxFriends.
  while (next.length > format.minFriends && next[next.length - 1]?.trim() === "") {
    next.pop();
  }
  if (next.length > format.maxFriends) {
    next = next.slice(0, format.maxFriends);
  }
  while (next.length < format.minFriends) {
    next.push("");
  }
  return next;
}

// Booking flow in BINUS Maya palette with sport match format selection and teammate NIM verification.
// Parent remounts it per opening (key), so state starts fresh each time.
export function BookingWizard({
  open,
  onClose,
  start,
  initialSchedule,
  penalty: penaltyProp,
  user,
  onBooked,
}: BookingWizardProps) {
  const { t, lang } = usePreferences();
  const [schedule, setSchedule] = useState(initialSchedule);
  const [facilityId, setFacilityId] = useState<string | null>(start.facilityId);
  const [time, setTime] = useState<string | null>(start.time);
  const [step, setStep] = useState(start.facilityId && start.time ? 2 : start.facilityId ? 1 : 0);

  const initialFacility = initialSchedule.facilities.find((f) => f.id === start.facilityId) ?? null;
  const initialFormats = initialFacility ? getSportFormats(initialFacility.name) : [];
  const [formatId, setFormatId] = useState<string>(initialFormats[0]?.id ?? "");
  const [friendNims, setFriendNims] = useState<string[]>(() =>
    initialFormats[0] ? Array.from({ length: initialFormats[0].minFriends }, () => "") : [""]
  );
  const [touchedSlots, setTouchedSlots] = useState<Record<number, boolean>>({});
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const [lookupByNim, setLookupByNim] = useState<Record<string, NimLookupEntry>>({});
  const nimInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<UserBookingDTO | null>(null);

  const activePenalty = penaltyProp ?? schedule.penalty ?? null;
  const isSuspended = Boolean(activePenalty?.isSuspended && activePenalty.suspendedUntil);

  const facility = schedule.facilities.find((f) => f.id === facilityId) ?? null;
  const slot = facility?.slots.find((s) => s.startTime === time) ?? null;
  const sportFormats = facility ? getSportFormats(facility.name) : [];
  const selectedFormat =
    sportFormats.find((f) => f.id === formatId) ?? sportFormats[0] ?? null;

  const effectiveNims = selectedFormat
    ? friendNims.length >= selectedFormat.minFriends &&
      friendNims.length <= selectedFormat.maxFriends
      ? friendNims
      : adjustNimsForFormat(friendNims, selectedFormat)
    : friendNims;

  // Live debounced verification against registered campus accounts.
  useEffect(() => {
    const candidates = Array.from(
      new Set(
        effectiveNims
          .map(normalizeNim)
          .filter(
            (nim) =>
              nim.length > 0 &&
              isValidBinusNim(nim) &&
              nim !== normalizeNim(user.campusId)
          )
      )
    ).filter((nim) => lookupByNim[nim] === undefined);

    if (candidates.length === 0) return;

    const timer = window.setTimeout(() => {
      setLookupByNim((prev) => {
        const next = { ...prev };
        for (const nim of candidates) {
          if (!next[nim]) next[nim] = { checking: true };
        }
        return next;
      });

      for (const nim of candidates) {
        fetch(`/api/users/lookup?nim=${encodeURIComponent(nim)}`, { cache: "no-store" })
          .then(async (res) => {
            if (!res.ok) throw new Error("lookup failed");
            return (await res.json()) as {
              found: boolean;
              fullName: string | null;
              isVerified: boolean;
              isSuspended: boolean;
            };
          })
          .then((data) => {
            setLookupByNim((prev) => ({
              ...prev,
              [nim]: {
                checking: false,
                found: data.found,
                fullName: data.fullName,
                isVerified: data.isVerified,
                isSuspended: data.isSuspended,
              },
            }));
          })
          .catch(() => {
            setLookupByNim((prev) => ({
              ...prev,
              [nim]: { checking: false, found: false, isVerified: true, isSuspended: false },
            }));
          });
      }
    }, 260);

    return () => window.clearTimeout(timer);
  }, [effectiveNims, lookupByNim, user.campusId]);

  function applyFacilityFormats(nextFacilityId: string) {
    const nextFac = schedule.facilities.find((f) => f.id === nextFacilityId);
    if (!nextFac) return;
    const nextFormats = getSportFormats(nextFac.name);
    const matched = nextFormats.find((f) => f.id === formatId) ?? nextFormats[0];
    if (matched) {
      setFormatId(matched.id);
      setFriendNims((prev) => adjustNimsForFormat(prev, matched));
    }
  }

  function handleSelectFormat(nextFormat: SportMatchFormat) {
    setError(null);
    setAttemptedSubmit(false);
    setFormatId(nextFormat.id);
    setFriendNims((prev) => adjustNimsForFormat(prev, nextFormat));
  }

  function handleChangeCourt(nextId: string) {
    if (nextId === facilityId) return;
    setError(null);
    setAttemptedSubmit(false);
    setFacilityId(nextId);
    applyFacilityFormats(nextId);
    if (!time) return;

    const nextFac = schedule.facilities.find((f) => f.id === nextId);
    const sameTimeAvailable = nextFac?.slots.some(
      (s) => s.startTime === time && s.status === "AVAILABLE"
    );
    if (!sameTimeAvailable) {
      setTime(null);
      if (step === 2) setStep(1);
    }
  }

  function updateNimAt(index: number, rawValue: string) {
    // Allow alphanumeric campus IDs & digits without spaces.
    const cleaned = rawValue.replace(/\s+/g, "");
    setError(null);
    setFriendNims((prev) => {
      const base = selectedFormat ? adjustNimsForFormat(prev, selectedFormat) : [...prev];
      base[index] = cleaned;
      return base;
    });
  }

  function addFriendSlot() {
    if (!selectedFormat) return;
    setFriendNims((prev) => {
      const base = adjustNimsForFormat(prev, selectedFormat);
      if (base.length >= selectedFormat.maxFriends) return base;
      return [...base, ""];
    });
  }

  function removeFriendSlot(index: number) {
    if (!selectedFormat) return;
    setFriendNims((prev) => {
      const base = adjustNimsForFormat(prev, selectedFormat);
      if (base.length <= selectedFormat.minFriends) return base;
      return base.filter((_, idx) => idx !== index);
    });
  }

  async function changeDate(date: string) {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/schedule?date=${encodeURIComponent(date)}`, { cache: "no-store" });
      const data = (await response.json()) as DailyScheduleDTO & { error?: string };
      if (!response.ok) {
        setError(data.error ?? t("schedule.loadFailed"));
        return;
      }
      setSchedule(data);
      const stillFree = data.facilities
        .find((f) => f.id === facilityId)
        ?.slots.some((s) => s.startTime === time && s.status === "AVAILABLE");
      if (!stillFree) setTime(null);
    } catch {
      setError(t("common.networkError"));
    } finally {
      setLoading(false);
    }
  }

  const slotIssues = selectedFormat
    ? validateNimSlots(effectiveNims, user.campusId, selectedFormat.minFriends)
    : [];

  function getLookupErrorForNim(raw: string): "SUSPENDED" | "UNVERIFIED" | null {
    const nim = normalizeNim(raw);
    const info = lookupByNim[nim];
    if (!info || info.checking || !info.found) return null;
    if (info.isSuspended) return "SUSPENDED";
    if (info.isVerified === false) return "UNVERIFIED";
    return null;
  }

  async function submit() {
    if (!facility || !time || !selectedFormat || isSuspended) return;
    setAttemptedSubmit(true);

    // Filter out optional trailing empty rows above minFriends before validating.
    const preparedNims = effectiveNims.filter(
      (val, idx) => idx < selectedFormat.minFriends || val.trim().length > 0
    );
    if (preparedNims.length !== effectiveNims.length) {
      setFriendNims(preparedNims);
    }

    const validation = validateParticipantNims({
      rawNims: preparedNims,
      bookerCampusId: user.campusId,
      format: selectedFormat,
    });

    if (!validation.ok) {
      setError(lang === "id" ? validation.messageId : validation.messageEn);
      if (validation.index !== undefined) {
        nimInputRefs.current[validation.index]?.focus();
      }
      return;
    }

    for (let i = 0; i < validation.nims.length; i++) {
      const lookupErr = getLookupErrorForNim(validation.nims[i]);
      if (lookupErr) {
        setError(t(`wizard.nimIssue.${lookupErr}`));
        nimInputRefs.current[i]?.focus();
        return;
      }
    }

    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          facilityId: facility.id,
          bookingDate: schedule.date,
          startTime: time,
          matchFormat: selectedFormat.id,
          participantNims: validation.nims,
          notes,
        }),
      });
      const data = (await response.json()) as { booking?: UserBookingDTO; error?: string };
      if (!response.ok || !data.booking) {
        setError(data.error ?? t("schedule.failed"));
        return;
      }
      setBooking(data.booking);
      setStep(3);
      onBooked(data.booking);
    } catch {
      setError(t("common.networkError"));
    } finally {
      setSubmitting(false);
    }
  }

  const filledValidRequiredCount = selectedFormat
    ? effectiveNims
        .slice(0, selectedFormat.minFriends)
        .filter((val, idx) => slotIssues[idx] === null && getLookupErrorForNim(val) === null).length
    : 0;

  const filledValidSubCount = selectedFormat
    ? effectiveNims
        .slice(selectedFormat.minFriends)
        .filter(
          (val, idx) =>
            val.trim().length > 0 &&
            slotIssues[selectedFormat.minFriends + idx] === null &&
            getLookupErrorForNim(val) === null
        ).length
    : 0;

  const addedSubRows = selectedFormat
    ? Math.max(0, effectiveNims.length - selectedFormat.minFriends)
    : 0;

  const canNext =
    step === 0
      ? facility !== null
      : step === 1
        ? slot?.status === "AVAILABLE"
        : !isSuspended;

  const meta = facility ? getSportMeta(facility.name) : null;
  const formatLabel = selectedFormat
    ? lang === "id"
      ? selectedFormat.labelId
      : selectedFormat.labelEn
    : null;
  const playersSummary = selectedFormat
    ? filledValidSubCount > 0
      ? t("wizard.playersWithSubs", {
          n: selectedFormat.requiredPlayers,
          subs: filledValidSubCount,
        })
      : t("wizard.playersSummary", {
          n: selectedFormat.requiredPlayers,
        })
    : null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("schedule.title")}
      closeLabel={t("common.close")}
      locked={submitting}
      size="xl"
      variant="bare"
    >
      <div className="relative flex max-h-[92dvh] min-h-0 flex-1 flex-col md:min-h-[540px] md:flex-row">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          aria-label={t("common.close")}
          className="absolute right-4 top-4 z-20 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-white/15 text-white shadow-sm backdrop-blur-sm transition-colors hover:bg-white/25 disabled:opacity-40 md:border-line md:bg-surface/95 md:text-muted md:hover:border-[#0098DB]/50 md:hover:text-ink"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <WizardSidebar
          facility={facility}
          date={schedule.date}
          time={time}
          endTime={slot?.endTime ?? null}
          matchFormatLabel={formatLabel}
          playersSummary={playersSummary}
        />

        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <span
            className="absolute inset-x-0 top-0 z-10 h-[3px] bg-[linear-gradient(90deg,#0098DB_0%,#0066A4_55%,#F3A823_100%)]"
            aria-hidden="true"
          />

          {booking ? (
            <div className="flex flex-1 items-center justify-center overflow-y-auto p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              <DoneStep booking={booking} onClose={onClose} />
            </div>
          ) : (
            <>
              <div key={step} className="anim-fade min-h-0 flex-1 overflow-y-auto p-5 pt-7 sm:p-8">
                <h3 className="mb-5 pr-12 text-2xl font-bold tracking-tight">{t(TITLES[step])}</h3>

                {isSuspended && activePenalty?.suspendedUntil && (
                  <div
                    role="alert"
                    className="mb-5 flex items-start gap-3 rounded-xl border border-danger/30 bg-danger-soft p-3.5 text-sm text-danger"
                  >
                    <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-bold">{t("penalty.suspendedTitle")}</p>
                      <p className="mt-0.5 text-xs leading-relaxed">
                        {t("penalty.suspendedBody", {
                          until: formatJakartaDateTime(activePenalty.suspendedUntil, lang),
                        })}
                      </p>
                    </div>
                  </div>
                )}

                {step === 0 && (
                  <CourtStep
                    facilities={schedule.facilities}
                    selected={facilityId}
                    onSelect={(id) => {
                      setFacilityId(id);
                      applyFacilityFormats(id);
                      setTime(null);
                    }}
                  />
                )}
                {step === 1 && (
                  <TimeStep
                    today={schedule.nowDate}
                    date={schedule.date}
                    onDate={changeDate}
                    facility={facility}
                    time={time}
                    onTime={setTime}
                    loading={loading}
                  />
                )}
                {step === 2 && facility && slot && selectedFormat && (
                  <div className="space-y-5">
                    {/* Court switcher */}
                    <div>
                      <p className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-[#0066A4] dark:text-[#66C2EC]">
                        {lang === "id" ? "Pilih lapangan" : "Change court"}
                      </p>
                      <div
                        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                        role="group"
                        aria-label={t("wizard.s1")}
                      >
                        {schedule.facilities.map((f) => {
                          const fMeta = getSportMeta(f.name);
                          const fLabel = fMeta.labelKey ? t(fMeta.labelKey) : f.name;
                          const isSelected = f.id === facilityId;
                          const slotOpen = f.slots.some(
                            (s) => s.startTime === time && s.status === "AVAILABLE"
                          );
                          return (
                            <button
                              key={f.id}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => handleChangeCourt(f.id)}
                              className={`flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0098DB] ${
                                isSelected
                                  ? "border-[#0066A4] bg-[#0066A4] text-white shadow-sm dark:border-[#0098DB] dark:bg-[#0098DB] dark:text-[#04121A]"
                                  : "border-line bg-surface text-ink hover:border-[#0098DB] hover:bg-[#EBF6FC] dark:hover:bg-[#003B73]/30"
                              }`}
                            >
                              <span className="truncate">{fLabel}</span>
                              {!isSelected && !slotOpen && (
                                <span className="ml-1 text-[10px] font-medium opacity-70">*</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Sport Match Format Selector (e.g. 3on3 vs Full Court) */}
                    {sportFormats.length > 0 && (
                      <div>
                        <p className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-[#0066A4] dark:text-[#66C2EC]">
                          {t("wizard.formatLabel")}
                        </p>
                        <div
                          className={`grid grid-cols-1 gap-2.5 ${
                            sportFormats.length >= 2 ? "sm:grid-cols-2" : ""
                          }`}
                          role="radiogroup"
                          aria-label={t("wizard.formatLabel")}
                        >
                          {sportFormats.map((fmt) => {
                            const active = fmt.id === selectedFormat.id;
                            const title = lang === "id" ? fmt.labelId : fmt.labelEn;
                            const hint = lang === "id" ? fmt.hintId : fmt.hintEn;
                            return (
                              <button
                                key={fmt.id}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                onClick={() => handleSelectFormat(fmt)}
                                className={`flex min-h-[56px] cursor-pointer flex-col items-start justify-center rounded-xl border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0098DB] ${
                                  active
                                    ? "border-[#0066A4] bg-[#EBF6FC] text-[#0B2239] dark:border-[#0098DB] dark:bg-[#003B73]/45 dark:text-white"
                                    : "border-line bg-surface text-ink hover:border-[#0098DB]/70"
                                }`}
                              >
                                <span className="flex w-full items-center justify-between gap-2 text-sm font-bold">
                                  <span>{title}</span>
                                  {active && (
                                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0066A4] text-white dark:bg-[#0098DB] dark:text-[#04121A]">
                                      <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                                    </span>
                                  )}
                                </span>
                                <span
                                  className={`mt-0.5 text-xs ${
                                    active
                                      ? "text-[#1E3A5F] dark:text-[#CBE8FA]"
                                      : "text-muted"
                                  }`}
                                >
                                  {hint}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Player Roster (Core Players + up to 2 Substitutes) */}
                    <div className="rounded-xl border border-line bg-surface-2/45 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Users
                            className="h-4 w-4 shrink-0 text-[#0066A4] dark:text-[#66C2EC]"
                            aria-hidden="true"
                          />
                          <p className="text-sm font-bold text-ink">{t("wizard.friendsTitle")}</p>
                        </div>
                        <span
                          className={`tabular rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            filledValidRequiredCount >= selectedFormat.minFriends
                              ? "bg-ok-soft text-ok"
                              : "bg-[#EBF6FC] text-[#005F92] dark:bg-[#003B73]/50 dark:text-[#9FD8F5]"
                          }`}
                        >
                          {filledValidSubCount > 0
                            ? t("wizard.nimCountWithSubs", {
                                filled: 1 + filledValidRequiredCount,
                                min: selectedFormat.requiredPlayers,
                                subs: filledValidSubCount,
                              })
                            : t("wizard.nimCount", {
                                filled: 1 + filledValidRequiredCount,
                                min: selectedFormat.requiredPlayers,
                              })}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted">
                        {selectedFormat.maxSubstitutes > 0
                          ? t("wizard.friendsHint", {
                              required: selectedFormat.requiredPlayers,
                              subs: selectedFormat.maxSubstitutes,
                            })
                          : t("wizard.friendsHintExact", {
                              required: selectedFormat.requiredPlayers,
                            })}
                      </p>

                      {/* Player #1 (Host) fixed row */}
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0066A4]/25 bg-[#EBF6FC]/70 px-3.5 py-2.5 text-xs dark:border-[#66C2EC]/25 dark:bg-[#003B73]/35">
                        <span className="font-bold text-[#0B2239] dark:text-white">
                          {t("wizard.hostLabel")}
                        </span>
                        <span className="font-medium text-[#1E3A5F] dark:text-[#CBE8FA]">
                          {user.fullName}{" "}
                          <span className="font-mono font-bold">({user.campusId})</span>
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {effectiveNims.map((nimValue, idx) => {
                          const inputId = `friend-nim-${idx}`;
                          const isRequired = idx < selectedFormat.minFriends;
                          const subNumber = idx - selectedFormat.minFriends + 1;
                          const issue = slotIssues[idx];
                          const lookupErr = issue === null ? getLookupErrorForNim(nimValue) : null;
                          const activeIssue = issue ?? lookupErr;
                          const showError =
                            Boolean(activeIssue) &&
                            (attemptedSubmit ||
                              Boolean(touchedSlots[idx]) ||
                              (activeIssue !== "EMPTY" && nimValue.trim().length >= 10));

                          const normalized = normalizeNim(nimValue);
                          const lookupInfo =
                            issue === null && normalized ? lookupByNim[normalized] : undefined;

                          return (
                            <div key={inputId} className="flex flex-col">
                              <div className="mb-1.5 flex items-center justify-between gap-2">
                                <label
                                  htmlFor={inputId}
                                  className="text-xs font-semibold text-ink"
                                >
                                  {isRequired
                                    ? t("wizard.playerLabel", { n: idx + 2 })
                                    : t("wizard.subLabel", { n: subNumber })}
                                </label>
                              </div>
                              <div className="flex items-center gap-2">
                                <input
                                  ref={(el) => {
                                    nimInputRefs.current[idx] = el;
                                  }}
                                  id={inputId}
                                  type="text"
                                  inputMode="numeric"
                                  autoComplete="off"
                                  maxLength={12}
                                  required={isRequired}
                                  value={nimValue}
                                  onChange={(e) => updateNimAt(idx, e.target.value)}
                                  onBlur={() =>
                                    setTouchedSlots((prev) => ({ ...prev, [idx]: true }))
                                  }
                                  aria-invalid={showError}
                                  aria-describedby={`${inputId}-status`}
                                  placeholder={t("wizard.friendPlaceholder")}
                                  className={`h-11 min-w-0 flex-1 rounded-xl border bg-surface px-3.5 font-mono text-sm text-ink placeholder:font-sans placeholder:text-muted/80 focus:outline-none focus:ring-4 ${
                                    showError
                                      ? "border-danger focus:border-danger focus:ring-danger/15"
                                      : "border-line focus:border-[#0098DB] focus:ring-[#0098DB]/20"
                                  }`}
                                />
                                {!isRequired && (
                                  <button
                                    type="button"
                                    onClick={() => removeFriendSlot(idx)}
                                    aria-label={t("wizard.removeFriend", { n: subNumber })}
                                    className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-muted transition-colors hover:border-danger/50 hover:bg-danger-soft hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger"
                                  >
                                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                                  </button>
                                )}
                              </div>

                              <div id={`${inputId}-status`} className="mt-1 min-h-[18px] text-xs">
                                {showError && activeIssue ? (
                                  <p className="flex items-center gap-1 font-medium text-danger">
                                    <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    <span>{t(`wizard.nimIssue.${activeIssue}`)}</span>
                                  </p>
                                ) : issue === null && normalized ? (
                                  lookupInfo?.checking ? (
                                    <p className="text-muted">{t("wizard.nimChecking")}</p>
                                  ) : lookupInfo?.found && lookupInfo.fullName ? (
                                    <p className="flex items-center gap-1 font-semibold text-ok">
                                      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                      <span className="truncate">
                                        {t("wizard.nimVerified", { name: lookupInfo.fullName })}
                                      </span>
                                    </p>
                                  ) : (
                                    <p className="flex items-center gap-1 text-muted">
                                      <Check className="h-3.5 w-3.5 shrink-0 text-ok" aria-hidden="true" />
                                      <span>{t("wizard.nimValidFormat")}</span>
                                    </p>
                                  )
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {selectedFormat.maxSubstitutes > 0 &&
                        effectiveNims.length < selectedFormat.maxFriends && (
                          <button
                            type="button"
                            onClick={addFriendSlot}
                            className="mt-2 inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-[#0066A4]/50 bg-surface px-3.5 py-2 text-xs font-bold text-[#0066A4] transition-colors hover:border-[#0098DB] hover:bg-[#EBF6FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0098DB] dark:border-[#66C2EC]/45 dark:text-[#66C2EC] dark:hover:bg-[#003B73]/35"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {t("wizard.addFriend", {
                                current: addedSubRows,
                                max: selectedFormat.maxSubstitutes,
                              })}
                            </span>
                          </button>
                        )}
                    </div>

                    {/* Booking Summary */}
                    <dl className="divide-y divide-line rounded-xl border border-line">
                      <div className="flex items-baseline justify-between gap-4 px-4 py-3">
                        <dt className="text-sm text-muted">{t("wizard.s1")}</dt>
                        <dd className="tabular text-right text-sm font-semibold">
                          {meta?.labelKey ? t(meta.labelKey) : facility.name}
                          {formatLabel ? ` · ${formatLabel}` : ""}
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-4 px-4 py-3">
                        <dt className="text-sm text-muted">{t("schedule.date")}</dt>
                        <dd className="flex items-baseline gap-2.5 text-right text-sm font-semibold">
                          <span className="tabular">{formatDate(schedule.date, lang, "long")}</span>
                          <button
                            type="button"
                            onClick={() => setStep(1)}
                            className="cursor-pointer text-xs font-bold text-[#0066A4] hover:underline dark:text-[#66C2EC]"
                          >
                            {lang === "id" ? "Ubah" : "Change"}
                          </button>
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-4 px-4 py-3">
                        <dt className="text-sm text-muted">{t("wizard.s2Time")}</dt>
                        <dd className="flex items-baseline gap-2.5 text-right text-sm font-semibold">
                          <span className="tabular">{`${slot.startTime} - ${slot.endTime} WIB`}</span>
                          <button
                            type="button"
                            onClick={() => setStep(1)}
                            className="cursor-pointer text-xs font-bold text-[#0066A4] hover:underline dark:text-[#66C2EC]"
                          >
                            {lang === "id" ? "Ubah" : "Change"}
                          </button>
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-4 px-4 py-3">
                        <dt className="text-sm text-muted">{t("schedule.for")}</dt>
                        <dd className="tabular text-right text-sm font-semibold">{`${user.fullName} (${user.campusId})`}</dd>
                      </div>
                    </dl>

                    <div>
                      <label htmlFor="wizard-notes" className="mb-2 block text-sm font-semibold">
                        {t("schedule.notes")}
                      </label>
                      <input
                        id="wizard-notes"
                        type="text"
                        maxLength={200}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder={t("schedule.notesPh")}
                        className="h-12 w-full rounded-xl border border-line bg-surface px-4 text-base placeholder:text-muted/70 focus:border-[#0098DB] focus:outline-none focus:ring-4 focus:ring-[#0098DB]/20"
                      />
                    </div>
                  </div>
                )}

                {error && (
                  <p
                    role="alert"
                    className="mt-5 flex items-start gap-2 rounded-xl bg-danger-soft p-3 text-sm text-danger"
                  >
                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    {error}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8">
                <button
                  type="button"
                  onClick={() => setStep((s) => s - 1)}
                  disabled={step === 0 || submitting}
                  className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-line px-5 text-sm font-semibold transition-colors hover:border-[#0098DB]/50 hover:bg-[#EBF6FC] disabled:invisible dark:hover:bg-[#003B73]/30"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  {t("wizard.back")}
                </button>
                <button
                  type="button"
                  onClick={() => (step === 2 ? submit() : setStep((s) => s + 1))}
                  disabled={!canNext || submitting || loading}
                  className="group inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-[#0066A4] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#004E89] disabled:cursor-not-allowed disabled:bg-muted/40 dark:bg-[#0098DB] dark:text-[#04121A] dark:hover:bg-[#29ABE2]"
                >
                  {step === 2
                    ? submitting
                      ? t("schedule.confirming")
                      : t("schedule.confirm")
                    : t("wizard.next")}
                  <ArrowRight
                    className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}
