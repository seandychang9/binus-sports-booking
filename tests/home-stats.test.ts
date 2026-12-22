import { test } from "node:test";
import assert from "node:assert/strict";
import { computeHomeStats, upcomingBookings, type StatBooking } from "../src/lib/home-stats";

const b = (
  bookingDate: string,
  startTime: string,
  status: StatBooking["status"],
  name: string
): StatBooking => ({
  bookingDate,
  startTime,
  endTime: `${String(Number(startTime.slice(0, 2)) + 1).padStart(2, "0")}:00`,
  status,
  facility: { name },
});

test("counts only this month's non-cancelled hours", () => {
  const stats = computeHomeStats(
    [
      b("2026-12-01", "07:00", "COMPLETED", "Futsal"),
      b("2026-12-15", "08:00", "ACTIVE", "Futsal"),
      b("2026-12-03", "09:00", "CANCELLED", "Badminton"),
      b("2026-11-20", "10:00", "COMPLETED", "Badminton"),
    ],
    "2026-12-10"
  );
  assert.equal(stats.courtHoursThisMonth, 2);
  assert.equal(stats.totalSessions, 3);
  assert.deepEqual(stats.favourite, { name: "Futsal", count: 2 });
});

test("empty history has no favourite", () => {
  const stats = computeHomeStats([], "2026-12-10");
  assert.deepEqual(stats, { courtHoursThisMonth: 0, totalSessions: 0, favourite: null });
});

test("upcoming keeps active sessions that have not ended, soonest first", () => {
  const list = upcomingBookings(
    [
      b("2026-12-11", "07:00", "ACTIVE", "Futsal"),
      b("2026-12-10", "09:00", "ACTIVE", "Basketball"), // 09-10, ended at 10:30
      b("2026-12-10", "10:00", "ACTIVE", "Volleyball"), // 10-11, in progress
      b("2026-12-10", "12:00", "CANCELLED", "Badminton"),
    ],
    "2026-12-10",
    "10:30"
  );
  assert.deepEqual(
    list.map((x) => x.facility.name),
    ["Volleyball", "Futsal"]
  );
});
