import { levelFor, type DayAvailability } from "@/lib/availability";
import { generateTimeSlots } from "@/lib/booking-service";
import { getJakartaNow, hasSessionStarted } from "@/lib/datetime";
import { prisma } from "@/lib/prisma";

/** All YYYY-MM-DD dates in a YYYY-MM month. */
export function datesInMonth(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

const DEFAULT_SCHEDULE = {
  openingTime: "06:00",
  closingTime: "19:00",
  slotDuration: 60,
  isClosed: false,
};

/**
 * Availability dot data for every day of a month, fetched in a single parallel DB round-trip
 * instead of querying 31 days sequentially.
 */
export async function getMonthAvailability(
  month: string,
  _userId?: string
): Promise<DayAvailability[]> {
  const now = getJakartaNow();
  const dates = datesInMonth(month);

  const [facilities, schedules, activeBookings] = await Promise.all([
    prisma.sportsFacility.findMany({
      where: { isActive: true },
      select: { id: true },
      orderBy: [{ code: "asc" }],
    }),
    prisma.schedule.findMany({
      where: {
        OR: [{ operatingDate: null }, { operatingDate: { startsWith: `${month}-` } }],
      },
      select: {
        scopeKey: true,
        openingTime: true,
        closingTime: true,
        slotDuration: true,
        isClosed: true,
      },
    }),
    prisma.booking.findMany({
      where: {
        bookingDate: { startsWith: `${month}-` },
        status: "ACTIVE",
      },
      select: {
        facilityId: true,
        bookingDate: true,
        startTime: true,
      },
    }),
  ]);

  const scheduleByScope = new Map(schedules.map((s) => [s.scopeKey, s]));
  const occupied = new Set(
    activeBookings.map((b) => `${b.bookingDate}|${b.facilityId}|${b.startTime}`)
  );

  const resolveEffective = (date: string, facilityId: string) =>
    scheduleByScope.get(`FAC:${facilityId}:${date}`) ??
    scheduleByScope.get(`DATE:${date}`) ??
    scheduleByScope.get(`FAC:${facilityId}`) ??
    scheduleByScope.get("DEFAULT") ??
    DEFAULT_SCHEDULE;

  return dates.map((date) => {
    let open = 0;
    let total = 0;

    for (const facility of facilities) {
      const effective = resolveEffective(date, facility.id);
      const slots = generateTimeSlots(
        effective.openingTime,
        effective.closingTime,
        effective.slotDuration
      );
      total += slots.length;
      if (effective.isClosed) continue;

      for (const slot of slots) {
        if (occupied.has(`${date}|${facility.id}|${slot.startTime}`)) continue;
        if (hasSessionStarted(date, slot.startTime, now)) continue;
        open++;
      }
    }

    return { date, open, total, level: levelFor(open, total) };
  });
}
