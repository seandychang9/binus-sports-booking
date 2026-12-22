import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import { generateReport } from "@/lib/admin-service";
import { BookingRuleError } from "@/lib/booking-service";
import { getTodayJakartaDate } from "@/lib/datetime";

export async function GET(request: Request) {
  const adminOrRes = await requireApiAdmin();
  if (adminOrRes instanceof NextResponse) return adminOrRes;

  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") === "monthly" ? "monthly" : "daily";
    const today = getTodayJakartaDate();
    const period =
      type === "daily"
        ? searchParams.get("date")?.trim() || today
        : searchParams.get("month")?.trim() || today.slice(0, 7);

    const report = await generateReport({ type, period });
    return NextResponse.json({ report });
  } catch (error) {
    if (error instanceof BookingRuleError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Admin generateReport error:", error);
    return NextResponse.json(
      { error: "Unable to generate report." },
      { status: 500 }
    );
  }
}
