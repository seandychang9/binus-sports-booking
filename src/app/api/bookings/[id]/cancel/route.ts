import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api-auth";
import { BookingRuleError, cancelBooking } from "@/lib/booking-service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const userOrResponse = await requireApiUser();
  if (userOrResponse instanceof NextResponse) {
    return userOrResponse;
  }

  try {
    const { id } = await context.params;
    const result = await cancelBooking({
      bookingIdOrCode: id,
      userId: userOrResponse.id,
      allowAdminOverride: false,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof BookingRuleError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Failed to cancel booking:", error);
    return NextResponse.json(
      { error: "Unable to cancel reservation." },
      { status: 500 }
    );
  }
}
