import type { Lang } from "@/i18n/dictionaries";
import { formatDate, formatMonth } from "@/lib/format";

const LOCALE: Record<Lang, string> = { id: "id-ID", en: "en-GB" };

// Admin records span years, so unlike the member pages the year is always shown.
export function formatAdminDate(dateStr: string, lang: Lang): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  return new Intl.DateTimeFormat(LOCALE[lang], {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

// Report periods are "YYYY-MM-DD" (daily) or "YYYY-MM" (monthly).
export function formatReportPeriod(type: "daily" | "monthly", period: string, lang: Lang): string {
  return type === "daily" ? formatDate(period, lang, "long") : formatMonth(`${period}-01`, lang);
}

export function formatCount(value: number, lang: Lang): string {
  return value.toLocaleString(LOCALE[lang]);
}
