import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import {
  deleteScheduleOverride,
  listSchedules,
  upsertOperatingSchedule,
} from "@/lib/admin-service";
import { BookingRuleError } from "@/lib/booking-service";

export async function GET() {
  const adminOrRes = await requireApiAdmin();
  if (adminOrRes instanceof NextResponse) return adminOrRes;

  const schedules = await listSchedules();
  return NextResponse.json({ schedules });
}

export async function PUT(request: Request) {
  const adminOrRes = await requireApiAdmin();
  if (adminOrRes instanceof NextResponse) return adminOrRes;

  try {
    const body = (await request.json().catch(() => null)) as {
      facilityId?: unknown;
      operatingDate?: unknown;
      openingTime?: unknown;
      closingTime?: unknown;
      slotDuration?: unknown;
      isClosed?: unknown;
    } | null;

    const schedule = await upsertOperatingSchedule({
      facilityId: typeof body?.facilityId === "string" ? body.facilityId : null,
      operatingDate:
        typeof body?.operatingDate === "string" ? body.operatingDate : null,
      openingTime:
        typeof body?.openingTime === "string" ? body.openingTime : "",
      closingTime:
        typeof body?.closingTime === "string" ? body.closingTime : "",
      slotDuration:
        typeof body?.slotDuration === "number" ? body.slotDuration : 60,
      isClosed: typeof body?.isClosed === "boolean" ? body.isClosed : false,
    });

    return NextResponse.json({ schedule });
  } catch (error) {
    if (error instanceof BookingRuleError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Admin upsertSchedule error:", error);
    return NextResponse.json(
      { error: "Unable to update operating schedule." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const adminOrRes = await requireApiAdmin();
  if (adminOrRes instanceof NextResponse) return adminOrRes;

  try {
    const { searchParams } = new URL(request.url);
    const scopeKey = searchParams.get("scopeKey")?.trim() || "";
    await deleteScheduleOverride(scopeKey);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof BookingRuleError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Admin deleteSchedule error:", error);
    return NextResponse.json(
      { error: "Unable to delete schedule override." },
      { status: 500 }
    );
  }
}
