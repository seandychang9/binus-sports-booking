import { HomeShowcaseClient, type SportAvailabilitySummary } from "@/components/home/HomeShowcaseClient";
import type { SportId } from "@/components/landing/court/sports";
import { requirePageUser } from "@/lib/auth";
import { getDailySchedule } from "@/lib/booking-service";
import { getTodayJakartaDate, shiftDateString } from "@/lib/datetime";
import { formatDate } from "@/lib/format";
import { getPreferences } from "@/lib/preferences";

function sportIdFromName(name: string): SportId | null {
  const lower = name.toLowerCase();
  if (lower.includes("basketball")) return "basketball";
  if (lower.includes("futsal")) return "futsal";
  if (lower.includes("volleyball") || lower.includes("voli")) return "volleyball";
  if (lower.includes("badminton") || lower.includes("bulu")) return "badminton";
  return null;
}

function parseInitialSport(param?: string): SportId {
  return sportIdFromName(param ?? "") ?? "basketball";
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ sport?: string }>;
}) {
  const user = await requirePageUser();
  const { lang } = await getPreferences();
  const params = await searchParams;
  const initialSport = parseInitialSport(params.sport);
  const today = getTodayJakartaDate();

  let schedule = await getDailySchedule(today, user.id);
  const todayIsOver = schedule.facilities.every((f) =>
    f.slots.every((s) => s.status === "PAST" || s.status === "CLOSED")
  );
  if (todayIsOver) {
    schedule = await getDailySchedule(shiftDateString(today, 1), user.id);
  }

  const isBookable = schedule.facilities.some((f) => !f.isClosed);
  const availability: Record<SportId, SportAvailabilitySummary> = {
    basketball: { open: 0, total: 0 },
    futsal: { open: 0, total: 0 },
    volleyball: { open: 0, total: 0 },
    badminton: { open: 0, total: 0 },
  };

  for (const fac of schedule.facilities) {
    const sport = sportIdFromName(fac.name);
    if (!sport) continue;
    availability[sport] = {
      open: fac.slots.filter((s) => s.isAvailable).length,
      total: fac.slots.length,
    };
  }

  return (
    <div className="font-helvetica">
      <HomeShowcaseClient
        initialSport={initialSport}
        formattedDate={formatDate(schedule.date, lang, "long")}
        isBookable={isBookable}
        availability={availability}
      />
    </div>
  );
}
