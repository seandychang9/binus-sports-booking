import { CAMPUS_TIMEZONE, timeToMinutes, type JakartaNow } from "@/lib/datetime";

export const LATE_CANCEL_WINDOW_MINUTES = 30;
export const MAX_LATE_CANCEL_STRIKES = 3;
export const SUSPENSION_DAYS = 7;
export const SUSPENSION_DURATION_MS = SUSPENSION_DAYS * 24 * 60 * 60 * 1000;

export interface UserPenaltyDTO {
  activeStrikes: number;
  maxStrikes: number;
  isSuspended: boolean;
  suspendedUntil: string | null;
}

export interface SportMatchFormat {
  id: string;
  labelEn: string;
  labelId: string;
  hintEn: string;
  hintId: string;
  /** Exact total on-court players required (including the booking host). */
  requiredPlayers: number;
  /** Maximum optional substitute ("cadangan") players allowed. */
  maxSubstitutes: number;
  /** Minimum additional player NIMs required (= requiredPlayers - 1). */
  minFriends: number;
  /** Maximum additional player NIMs allowed (= requiredPlayers - 1 + maxSubstitutes). */
  maxFriends: number;
}

export type NimSlotIssue = "EMPTY" | "FORMAT" | "SELF" | "DUPLICATE";

// Accepts 10-digit BINUS student NIM (e.g. 2702100002) or campus lecturer/staff ID (e.g. D1001, S1001).
const BINUS_NIM_REGEX = /^(?:\d{10}|[DS]\d{4,9})$/i;

export function normalizeNim(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidBinusNim(raw: string): boolean {
  return BINUS_NIM_REGEX.test(raw.trim());
}

function dateStringToUtcDays(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/**
 * Exact minutes remaining from Jakarta `now` until `bookingDate` `startTime`.
 * Returns <= 0 when the session has started or passed.
 */
export function minutesUntilSessionStart(
  bookingDate: string,
  startTime: string,
  now: JakartaNow
): number {
  const dayDiff = dateStringToUtcDays(bookingDate) - dateStringToUtcDays(now.date);
  const minDiff = timeToMinutes(startTime) - timeToMinutes(now.time);
  return dayDiff * 1440 + minDiff;
}

/**
 * True when cancellation happens strictly before session start and within 30 minutes of start time.
 */
export function isWithinLateCancelWindow(
  bookingDate: string,
  startTime: string,
  now: JakartaNow
): boolean {
  const mins = minutesUntilSessionStart(bookingDate, startTime, now);
  return mins > 0 && mins <= LATE_CANCEL_WINDOW_MINUTES;
}

export function resolveUserPenalty(
  user: {
    lateCancelStrikes: number;
    bookingSuspendedUntil: Date | string | null;
  },
  nowDate: Date = new Date()
): UserPenaltyDTO {
  const rawUntil = user.bookingSuspendedUntil
    ? user.bookingSuspendedUntil instanceof Date
      ? user.bookingSuspendedUntil
      : new Date(user.bookingSuspendedUntil)
    : null;

  if (rawUntil && !Number.isNaN(rawUntil.getTime())) {
    if (rawUntil.getTime() > nowDate.getTime()) {
      return {
        activeStrikes: MAX_LATE_CANCEL_STRIKES,
        maxStrikes: MAX_LATE_CANCEL_STRIKES,
        isSuspended: true,
        suspendedUntil: rawUntil.toISOString(),
      };
    }
    // Previous 7-day suspension has already expired; strikes reset cleanly to 0.
    return {
      activeStrikes: 0,
      maxStrikes: MAX_LATE_CANCEL_STRIKES,
      isSuspended: false,
      suspendedUntil: null,
    };
  }

  const clamped = Math.min(
    Math.max(0, user.lateCancelStrikes),
    MAX_LATE_CANCEL_STRIKES - 1
  );
  return {
    activeStrikes: clamped,
    maxStrikes: MAX_LATE_CANCEL_STRIKES,
    isSuspended: false,
    suspendedUntil: null,
  };
}

export function computePenaltyAfterCancel(
  user: {
    lateCancelStrikes: number;
    bookingSuspendedUntil: Date | null;
  },
  isLate: boolean,
  nowDate: Date = new Date()
): {
  isLateCancel: boolean;
  nextStrikes: number;
  nextSuspendedUntil: Date | null;
  triggeredSuspension: boolean;
  penalty: UserPenaltyDTO;
} {
  const current = resolveUserPenalty(user, nowDate);

  if (!isLate) {
    const activeUntil = current.suspendedUntil ? new Date(current.suspendedUntil) : null;
    return {
      isLateCancel: false,
      nextStrikes: current.activeStrikes,
      nextSuspendedUntil: activeUntil,
      triggeredSuspension: false,
      penalty: current,
    };
  }

  if (current.isSuspended && current.suspendedUntil) {
    const extended = new Date(
      Math.max(
        new Date(current.suspendedUntil).getTime(),
        nowDate.getTime() + SUSPENSION_DURATION_MS
      )
    );
    const penalty: UserPenaltyDTO = {
      activeStrikes: MAX_LATE_CANCEL_STRIKES,
      maxStrikes: MAX_LATE_CANCEL_STRIKES,
      isSuspended: true,
      suspendedUntil: extended.toISOString(),
    };
    return {
      isLateCancel: true,
      nextStrikes: MAX_LATE_CANCEL_STRIKES,
      nextSuspendedUntil: extended,
      triggeredSuspension: true,
      penalty,
    };
  }

  const nextStrikes = current.activeStrikes + 1;
  if (nextStrikes >= MAX_LATE_CANCEL_STRIKES) {
    const suspendedUntil = new Date(nowDate.getTime() + SUSPENSION_DURATION_MS);
    const penalty: UserPenaltyDTO = {
      activeStrikes: MAX_LATE_CANCEL_STRIKES,
      maxStrikes: MAX_LATE_CANCEL_STRIKES,
      isSuspended: true,
      suspendedUntil: suspendedUntil.toISOString(),
    };
    return {
      isLateCancel: true,
      nextStrikes: MAX_LATE_CANCEL_STRIKES,
      nextSuspendedUntil: suspendedUntil,
      triggeredSuspension: true,
      penalty,
    };
  }

  const penalty: UserPenaltyDTO = {
    activeStrikes: nextStrikes,
    maxStrikes: MAX_LATE_CANCEL_STRIKES,
    isSuspended: false,
    suspendedUntil: null,
  };
  return {
    isLateCancel: true,
    nextStrikes,
    nextSuspendedUntil: null,
    triggeredSuspension: false,
    penalty,
  };
}

export function formatJakartaDateTime(
  isoString: string,
  lang: "id" | "en" = "en"
): string {
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return isoString;
  const formatted = new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-GB", {
    timeZone: CAMPUS_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(dt);
  return `${formatted} WIB`;
}

function makeFormat(config: {
  id: string;
  labelEn: string;
  labelId: string;
  requiredPlayers: number;
  maxSubstitutes: number;
}): SportMatchFormat {
  const { id, labelEn, labelId, requiredPlayers, maxSubstitutes } = config;
  const minFriends = requiredPlayers - 1;
  const maxFriends = minFriends + maxSubstitutes;
  const hintEn =
    maxSubstitutes > 0
      ? `${requiredPlayers} players · up to ${maxSubstitutes} substitutes`
      : `${requiredPlayers} players`;
  const hintId =
    maxSubstitutes > 0
      ? `${requiredPlayers} pemain · maks. ${maxSubstitutes} cadangan`
      : `${requiredPlayers} pemain`;

  return {
    id,
    labelEn,
    labelId,
    hintEn,
    hintId,
    requiredPlayers,
    maxSubstitutes,
    minFriends,
    maxFriends,
  };
}

export function getSportFormats(facilityName: string): SportMatchFormat[] {
  const lower = facilityName.trim().toLowerCase();

  if (lower.includes("basketball") || lower.includes("basket")) {
    return [
      makeFormat({
        id: "3on3",
        labelEn: "3on3 (Half Court)",
        labelId: "3on3 (Setengah Lapangan)",
        requiredPlayers: 6,
        maxSubstitutes: 2,
      }),
      makeFormat({
        id: "full_court",
        labelEn: "Full Court (5on5)",
        labelId: "Full Court (5on5)",
        requiredPlayers: 10,
        maxSubstitutes: 2,
      }),
    ];
  }

  if (lower.includes("futsal")) {
    return [
      makeFormat({
        id: "3on3",
        labelEn: "3on3 Sparring",
        labelId: "3on3 Sparring",
        requiredPlayers: 6,
        maxSubstitutes: 2,
      }),
      makeFormat({
        id: "full_court",
        labelEn: "Full Court (5on5)",
        labelId: "Full Court (5on5)",
        requiredPlayers: 10,
        maxSubstitutes: 2,
      }),
    ];
  }

  if (lower.includes("volleyball") || lower.includes("voli")) {
    return [
      makeFormat({
        id: "4on4",
        labelEn: "4on4 Practice",
        labelId: "4on4 Latihan",
        requiredPlayers: 8,
        maxSubstitutes: 2,
      }),
      makeFormat({
        id: "full_court",
        labelEn: "Full Court (6on6)",
        labelId: "Full Court (6on6)",
        requiredPlayers: 12,
        maxSubstitutes: 2,
      }),
    ];
  }

  if (lower.includes("badminton") || lower.includes("bulu")) {
    return [
      makeFormat({
        id: "singles",
        labelEn: "Singles (1on1)",
        labelId: "Tunggal (1on1)",
        requiredPlayers: 2,
        maxSubstitutes: 0,
      }),
      makeFormat({
        id: "doubles",
        labelEn: "Doubles (2on2)",
        labelId: "Ganda (2on2)",
        requiredPlayers: 4,
        maxSubstitutes: 2,
      }),
    ];
  }

  return [
    makeFormat({
      id: "standard",
      labelEn: "Group Session",
      labelId: "Sesi Bersama",
      requiredPlayers: 4,
      maxSubstitutes: 2,
    }),
  ];
}

export function formatMatchFormatLabel(
  facilityName: string,
  formatId: string | null | undefined,
  lang: "id" | "en"
): string | null {
  if (!formatId) return null;
  const match = getSportFormats(facilityName).find((f) => f.id === formatId);
  if (match) return lang === "id" ? match.labelId : match.labelEn;
  return formatId.replaceAll("_", " ");
}

/**
 * Per-slot validation used by the booking form so each input row renders accurate feedback.
 */
export function validateNimSlots(
  rawNims: string[],
  bookerCampusId: string,
  minRequired: number
): Array<NimSlotIssue | null> {
  const selfNim = normalizeNim(bookerCampusId);
  const seen = new Map<string, number>();
  const normalized = rawNims.map(normalizeNim);

  normalized.forEach((val, idx) => {
    if (!val) return;
    if (!seen.has(val)) seen.set(val, idx);
  });

  return normalized.map((val, idx) => {
    if (!val) {
      return idx < minRequired ? "EMPTY" : "EMPTY";
    }
    if (!isValidBinusNim(val)) {
      return "FORMAT";
    }
    if (val === selfNim) {
      return "SELF";
    }
    const firstIdx = seen.get(val);
    if (firstIdx !== undefined && firstIdx !== idx) {
      return "DUPLICATE";
    }
    return null;
  });
}

export function validateParticipantNims(input: {
  rawNims: string[];
  bookerCampusId: string;
  format: SportMatchFormat;
}):
  | { ok: true; nims: string[] }
  | {
      ok: false;
      code: "COUNT" | NimSlotIssue;
      index?: number;
      value?: string;
      messageEn: string;
      messageId: string;
    } {
  const { rawNims, bookerCampusId, format } = input;
  const normalized = rawNims.map(normalizeNim);

  if (normalized.length < format.minFriends || normalized.length > format.maxFriends) {
    return {
      ok: false,
      code: "COUNT",
      messageEn:
        format.maxSubstitutes === 0
          ? `${format.labelEn} requires ${format.requiredPlayers} players total.`
          : `${format.labelEn} requires ${format.requiredPlayers} players (plus up to ${format.maxSubstitutes} substitutes).`,
      messageId:
        format.maxSubstitutes === 0
          ? `${format.labelId} membutuhkan total ${format.requiredPlayers} pemain.`
          : `${format.labelId} membutuhkan ${format.requiredPlayers} pemain (maks. ${format.maxSubstitutes} cadangan).`,
    };
  }

  const slotIssues = validateNimSlots(normalized, bookerCampusId, format.minFriends);
  for (let i = 0; i < slotIssues.length; i++) {
    const issue = slotIssues[i];
    if (!issue) continue;
    const isSub = i >= format.minFriends;
    const roleEn = isSub
      ? `Substitute #${i - format.minFriends + 1}`
      : `Player #${i + 2}`;
    const roleId = isSub
      ? `Cadangan #${i - format.minFriends + 1}`
      : `Pemain #${i + 2}`;
    const value = normalized[i];

    if (issue === "EMPTY") {
      return {
        ok: false,
        code: "EMPTY",
        index: i,
        messageEn: `Enter ${roleEn}'s 10-digit BINUS NIM.`,
        messageId: `Masukkan 10 digit NIM BINUS untuk ${roleId}.`,
      };
    }
    if (issue === "FORMAT") {
      return {
        ok: false,
        code: "FORMAT",
        index: i,
        value,
        messageEn: `${roleEn} NIM (${value}) must be a valid 10-digit BINUS NIM.`,
        messageId: `NIM ${roleId} (${value}) harus berupa 10 digit NIM BINUS yang valid.`,
      };
    }
    if (issue === "SELF") {
      return {
        ok: false,
        code: "SELF",
        index: i,
        value,
        messageEn: "Your own NIM is already registered as Player #1.",
        messageId: "NIM kamu sendiri sudah terdaftar sebagai Pemain #1.",
      };
    }
    if (issue === "DUPLICATE") {
      return {
        ok: false,
        code: "DUPLICATE",
        index: i,
        value,
        messageEn: `Duplicate NIM (${value}). Every player must have a unique NIM.`,
        messageId: `NIM (${value}) duplikat. Setiap pemain harus memiliki NIM yang berbeda.`,
      };
    }
  }

  return { ok: true, nims: normalized };
}
