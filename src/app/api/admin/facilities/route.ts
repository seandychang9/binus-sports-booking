import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import { createFacility, listAllFacilities } from "@/lib/admin-service";
import { BookingRuleError } from "@/lib/booking-service";

export async function GET() {
  const adminOrRes = await requireApiAdmin();
  if (adminOrRes instanceof NextResponse) return adminOrRes;

  const facilities = await listAllFacilities();
  return NextResponse.json({ facilities });
}

export async function POST(request: Request) {
  const adminOrRes = await requireApiAdmin();
  if (adminOrRes instanceof NextResponse) return adminOrRes;
  if (adminOrRes.role !== "FACILITY_MANAGER") {
    return NextResponse.json(
      { error: "Only Facility Manager can add new facilities." },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      code?: unknown;
      name?: unknown;
      type?: unknown;
      description?: unknown;
    } | null;

    const facility = await createFacility({
      code: typeof body?.code === "string" ? body.code : undefined,
      name: typeof body?.name === "string" ? body.name : "",
      type: typeof body?.type === "string" ? body.type : "Indoor Court",
      description:
        typeof body?.description === "string" ? body.description : undefined,
    });

    return NextResponse.json({ facility }, { status: 201 });
  } catch (error) {
    if (error instanceof BookingRuleError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Admin createFacility error:", error);
    return NextResponse.json(
      { error: "Unable to create facility." },
      { status: 500 }
    );
  }
}
