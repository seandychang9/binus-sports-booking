import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api-auth";
import { BookingRuleError, getDailySchedule } from "@/lib/booking-service";
import { getTodayJakartaDate } from "@/lib/datetime";

export async function GET(request: Request) {
  const userOrResponse = await requireApiUser();
  if (userOrResponse instanceof NextResponse) {
    return userOrResponse;
  }

  try {
    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date")?.trim() || getTodayJakartaDate();
    const schedule = await getDailySchedule(dateParam, userOrResponse.id);
    return NextResponse.json(schedule);
  } catch (error) {
    if (error instanceof BookingRuleError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Failed to fetch daily schedule:", error);
    return NextResponse.json(
      { error: "Unable to load daily schedule." },
      { status: 500 }
    );
  }
}
