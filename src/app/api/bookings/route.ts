import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api-auth";
import {
  BookingRuleError,
  createBooking,
  getBookingHistory,
  getUserPenaltyStatus,
} from "@/lib/booking-service";

export async function GET() {
  const userOrResponse = await requireApiUser();
  if (userOrResponse instanceof NextResponse) {
    return userOrResponse;
  }

  try {
    const [bookings, penalty] = await Promise.all([
      getBookingHistory(userOrResponse.id),
      getUserPenaltyStatus(userOrResponse.id),
    ]);
    return NextResponse.json({ bookings, penalty });
  } catch (error) {
    console.error("Failed to fetch booking history:", error);
    return NextResponse.json(
      { error: "Unable to load booking history." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const userOrResponse = await requireApiUser();
  if (userOrResponse instanceof NextResponse) {
    return userOrResponse;
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      facilityId?: unknown;
      bookingDate?: unknown;
      startTime?: unknown;
      matchFormat?: unknown;
      participantNims?: unknown;
      notes?: unknown;
    } | null;

    const facilityId =
      typeof body?.facilityId === "string" ? body.facilityId.trim() : "";
    const bookingDate =
      typeof body?.bookingDate === "string" ? body.bookingDate.trim() : "";
    const startTime =
      typeof body?.startTime === "string" ? body.startTime.trim() : "";
    const matchFormat =
      typeof body?.matchFormat === "string" ? body.matchFormat.trim() : undefined;
    const participantNims = Array.isArray(body?.participantNims)
      ? body.participantNims.filter((item): item is string => typeof item === "string")
      : undefined;
    const notes = typeof body?.notes === "string" ? body.notes : undefined;

    const booking = await createBooking({
      userId: userOrResponse.id,
      facilityId,
      bookingDate,
      startTime,
      matchFormat,
      participantNims,
      notes,
    });

    return NextResponse.json({ booking }, { status: 201 });
  } catch (error) {
    if (error instanceof BookingRuleError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Failed to create booking:", error);
    return NextResponse.json(
      { error: "Unable to create booking." },
      { status: 500 }
    );
  }
}
