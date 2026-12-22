import { summarise, type DayAvailability } from "@/lib/availability";
import { getDailySchedule } from "@/lib/booking-service";

/** All YYYY-MM-DD dates in a YYYY-MM month. */
export function datesInMonth(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

/**
 * Availability dot data for every day of a month, built from the existing daily schedule
 * service so booking rules, overrides and closures stay in one place. Read-only.
 */
export async function getMonthAvailability(month: string, userId: string): Promise<DayAvailability[]> {
  const days: DayAvailability[] = [];
  // Sequential on purpose: SQLite serialises writes, and getDailySchedule also marks
  // finished bookings as completed.
  for (const date of datesInMonth(month)) {
    const schedule = await getDailySchedule(date, userId);
    days.push(summarise(date, schedule.facilities));
  }
  return days;
}
