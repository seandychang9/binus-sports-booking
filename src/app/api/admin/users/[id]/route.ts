import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import {
  deleteUserAccount,
  updateUserVerification,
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
      isVerified?: unknown;
    } | null;

    if (typeof body?.isVerified !== "boolean") {
      return NextResponse.json(
        { error: "isVerified boolean is required." },
        { status: 400 }
      );
    }

    const user = await updateUserVerification(
      id,
      adminOrRes.id,
      body.isVerified
    );
    return NextResponse.json({ user });
  } catch (error) {
    if (error instanceof BookingRuleError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Admin updateUserVerification error:", error);
    return NextResponse.json(
      { error: "Unable to update user verification." },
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
    await deleteUserAccount(id, adminOrRes.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof BookingRuleError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Admin deleteUserAccount error:", error);
    return NextResponse.json(
      { error: "Unable to delete user." },
      { status: 500 }
    );
  }
}
