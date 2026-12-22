// Client-safe formatting helpers. Dates in this app are plain "YYYY-MM-DD" campus (WIB) dates,
// so they are formatted at UTC noon to avoid the viewer's timezone shifting the day.

import type { Lang } from "@/i18n/dictionaries";

const LOCALE: Record<Lang, string> = { id: "id-ID", en: "en-GB" };

function toUtcNoon(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
}

export function formatDate(
  dateStr: string,
  lang: Lang,
  style: "long" | "short" | "weekday" | "day" = "short"
): string {
  const date = toUtcNoon(dateStr);
  if (!date) return dateStr;
  const options: Intl.DateTimeFormatOptions =
    style === "long"
      ? { weekday: "long", day: "numeric", month: "long", year: "numeric" }
      : style === "weekday"
        ? { weekday: "short" }
        : style === "day"
          ? { day: "numeric" }
          : { weekday: "short", day: "numeric", month: "short" };
  return new Intl.DateTimeFormat(LOCALE[lang], { timeZone: "UTC", ...options }).format(date);
}

export function formatMonth(dateStr: string, lang: Lang): string {
  const date = toUtcNoon(dateStr);
  if (!date) return dateStr;
  return new Intl.DateTimeFormat(LOCALE[lang], {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function greetingKey(
  hhmm: string
): "home.greeting.morning" | "home.greeting.afternoon" | "home.greeting.evening" {
  const hour = Number(hhmm.slice(0, 2));
  if (hour < 11) return "home.greeting.morning";
  if (hour < 18) return "home.greeting.afternoon";
  return "home.greeting.evening";
}

// Minutes between two campus date+time pairs; negative when `to` is earlier.
export function minutesBetween(
  fromDate: string,
  fromTime: string,
  toDate: string,
  toTime: string
): number {
  const a = toUtcNoon(fromDate);
  const b = toUtcNoon(toDate);
  if (!a || !b) return 0;
  const dayDiff = Math.round((b.getTime() - a.getTime()) / 86_400_000);
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return dayDiff * 1440 + toMin(toTime) - toMin(fromTime);
}

export function formatDuration(totalMinutes: number, lang: Lang): string {
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const units = lang === "id" ? { d: "h", h: "j", m: "m" } : { d: "d", h: "h", m: "m" };
  if (days > 0) return `${days}${units.d} ${hours}${units.h}`;
  if (hours > 0) return `${hours}${units.h} ${minutes}${units.m}`;
  return `${minutes}${units.m}`;
}
