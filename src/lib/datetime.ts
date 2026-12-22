export const CAMPUS_TIMEZONE = "Asia/Jakarta";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export interface JakartaNow {
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
}

export function getJakartaNow(referenceDate: Date = new Date()): JakartaNow {
  const dateFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: CAMPUS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const timeFormatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: CAMPUS_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const date = dateFormatter.format(referenceDate);
  let time = timeFormatter.format(referenceDate);
  if (time.startsWith("24:")) {
    time = `00:${time.slice(3)}`;
  }

  return { date, time };
}

export function getTodayJakartaDate(): string {
  return getJakartaNow().date;
}

export function isValidDateString(value: string): boolean {
  if (!DATE_REGEX.test(value)) return false;
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function isValidTimeString(value: string): boolean {
  return TIME_REGEX.test(value);
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function addMinutesToTime(hhmm: string, deltaMinutes: number): string {
  return minutesToTime(timeToMinutes(hhmm) + deltaMinutes);
}

export function hasSessionStarted(
  bookingDate: string,
  startTime: string,
  now: JakartaNow = getJakartaNow()
): boolean {
  if (bookingDate < now.date) return true;
  if (bookingDate > now.date) return false;
  return startTime <= now.time;
}

export function hasSessionEnded(
  bookingDate: string,
  endTime: string,
  now: JakartaNow = getJakartaNow()
): boolean {
  if (bookingDate < now.date) return true;
  if (bookingDate > now.date) return false;
  return endTime <= now.time;
}

export function shiftDateString(dateStr: string, deltaDays: number): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatReadableDate(dateStr: string): string {
  if (!isValidDateString(dateStr)) return dateStr;
  const [year, month, day] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(dt);
}
