import { ScheduleMatrixClient } from "@/components/schedule/ScheduleMatrixClient";
import { requirePageUser } from "@/lib/auth";
import { getDailySchedule } from "@/lib/booking-service";
import { getTodayJakartaDate, isValidDateString, shiftDateString } from "@/lib/datetime";
import { getMonthAvailability } from "@/lib/month-availability";

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; court?: string; book?: string; sport?: string }>;
}) {
  const user = await requirePageUser();
  const params = await searchParams;
  const requestedDate =
    params.date && isValidDateString(params.date) ? params.date : getTodayJakartaDate();

  let initialSchedule = await getDailySchedule(requestedDate, user.id);
  // With no date asked for and the hall already closed today, open on tomorrow instead of a grid of "past".
  const todayIsOver = initialSchedule.facilities.every((f) =>
    f.slots.every((s) => s.status === "PAST" || s.status === "CLOSED")
  );
  if (!params.date && todayIsOver) {
    initialSchedule = await getDailySchedule(shiftDateString(requestedDate, 1), user.id);
  }
  // Only accept a court id that exists in today's list; anything else falls back to "all".
  // ?sport=Futsal (from the landing page) maps to that facility by name.
  const bySport = params.sport
    ? initialSchedule.facilities.find((f) => f.name.toLowerCase() === params.sport?.toLowerCase())?.id
    : undefined;
  const initialCourt =
    params.court && initialSchedule.facilities.some((f) => f.id === params.court)
      ? params.court
      : (bySport ?? null);

  const monthDays = await getMonthAvailability(initialSchedule.date.slice(0, 7), user.id);

  return (
    <div className="font-helvetica">
      <ScheduleMatrixClient
        // Remount per month so client state starts from the new month's day.
        key={initialSchedule.date.slice(0, 7)}
        monthDays={monthDays}
        initialSchedule={initialSchedule}
        initialCourt={initialCourt}
        openWizard={params.book === "1"}
        user={{ fullName: user.fullName, campusId: user.campusId }}
      />
    </div>
  );
}
