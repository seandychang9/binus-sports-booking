// Pure summary of a user's booking history for the home dashboard.
// Kept free of Prisma/Next imports so it can be unit-tested with plain objects.

export interface StatBooking {
  bookingDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  status: "ACTIVE" | "COMPLETED" | "CANCELLED";
  facility: { name: string };
}

export interface HomeStats {
  courtHoursThisMonth: number;
  totalSessions: number;
  favourite: { name: string; count: number } | null;
}

function minutesOf(hhmm: string): number {
  return Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
}

export function computeHomeStats(bookings: StatBooking[], today: string): HomeStats {
  const month = today.slice(0, 7);
  const kept = bookings.filter((b) => b.status !== "CANCELLED");

  const minutesThisMonth = kept
    .filter((b) => b.bookingDate.startsWith(month))
    .reduce((sum, b) => sum + Math.max(0, minutesOf(b.endTime) - minutesOf(b.startTime)), 0);

  const counts = new Map<string, number>();
  for (const b of kept) {
    counts.set(b.facility.name, (counts.get(b.facility.name) ?? 0) + 1);
  }
  let favourite: HomeStats["favourite"] = null;
  for (const [name, count] of counts) {
    if (!favourite || count > favourite.count) favourite = { name, count };
  }

  return {
    courtHoursThisMonth: Math.round((minutesThisMonth / 60) * 10) / 10,
    totalSessions: kept.length,
    favourite,
  };
}

// Active bookings that have not ended yet, soonest first.
export function upcomingBookings<T extends StatBooking>(
  bookings: T[],
  nowDate: string,
  nowTime: string
): T[] {
  return bookings
    .filter(
      (b) =>
        b.status === "ACTIVE" &&
        (b.bookingDate > nowDate || (b.bookingDate === nowDate && b.endTime > nowTime))
    )
    .sort((a, b) =>
      a.bookingDate === b.bookingDate
        ? a.startTime.localeCompare(b.startTime)
        : a.bookingDate.localeCompare(b.bookingDate)
    );
}
