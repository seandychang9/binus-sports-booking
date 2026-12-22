import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import {
  deleteOrDeactivateFacility,
  updateFacility,
} from "@/lib/admin-service";
import { BookingRuleError } from "@/lib/booking-service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const adminOrRes = await requireApiAdmin();
  if (adminOrRes instanceof NextResponse) return adminOrRes;

  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => null)) as {
      name?: unknown;
      type?: unknown;
      description?: unknown;
      isActive?: unknown;
    } | null;

    const facility = await updateFacility(id, {
      name: typeof body?.name === "string" ? body.name : undefined,
      type: typeof body?.type === "string" ? body.type : undefined,
      description:
        body?.description === null
          ? null
          : typeof body?.description === "string"
            ? body.description
            : undefined,
      isActive: typeof body?.isActive === "boolean" ? body.isActive : undefined,
    });

    return NextResponse.json({ facility });
  } catch (error) {
    if (error instanceof BookingRuleError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Admin updateFacility error:", error);
    return NextResponse.json(
      { error: "Unable to update facility." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const adminOrRes = await requireApiAdmin();
  if (adminOrRes instanceof NextResponse) return adminOrRes;

  try {
    const { id } = await context.params;
    const result = await deleteOrDeactivateFacility(id);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof BookingRuleError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Admin deleteFacility error:", error);
    return NextResponse.json(
      { error: "Unable to remove facility." },
      { status: 500 }
    );
  }
}
