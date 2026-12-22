import { NextResponse } from "next/server";
import type { BookingStatus } from "@prisma/client";
import { requireApiAdmin } from "@/lib/api-auth";
import { adminUpdateBooking } from "@/lib/admin-service";
import { BookingRuleError } from "@/lib/booking-service";

const VALID_STATUSES = new Set<BookingStatus>(["ACTIVE", "CANCELLED", "COMPLETED"]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const adminOrRes = await requireApiAdmin();
  if (adminOrRes instanceof NextResponse) return adminOrRes;

  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => null)) as {
      facilityId?: unknown;
      bookingDate?: unknown;
      startTime?: unknown;
      status?: unknown;
      notes?: unknown;
    } | null;

    const status =
      typeof body?.status === "string" &&
      VALID_STATUSES.has(body.status as BookingStatus)
        ? (body.status as BookingStatus)
        : undefined;

    const booking = await adminUpdateBooking(id, adminOrRes.id, {
      facilityId:
        typeof body?.facilityId === "string" ? body.facilityId : undefined,
      bookingDate:
        typeof body?.bookingDate === "string" ? body.bookingDate : undefined,
      startTime:
        typeof body?.startTime === "string" ? body.startTime : undefined,
      status,
      notes:
        body?.notes === null
          ? null
          : typeof body?.notes === "string"
            ? body.notes
            : undefined,
    });

    return NextResponse.json({ booking });
  } catch (error) {
    if (error instanceof BookingRuleError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Admin updateBooking error:", error);
    return NextResponse.json(
      { error: "Unable to update booking record." },
      { status: 500 }
    );
  }
}
