import { NextResponse } from "next/server";
import type { UserRole } from "@prisma/client";
import { requireApiAdmin } from "@/lib/api-auth";
import { createUserAccount, listUsers } from "@/lib/admin-service";
import { BookingRuleError } from "@/lib/booking-service";

export async function GET() {
  const adminOrRes = await requireApiAdmin();
  if (adminOrRes instanceof NextResponse) return adminOrRes;

  const users = await listUsers();
  return NextResponse.json({ users });
}

export async function POST(request: Request) {
  const adminOrRes = await requireApiAdmin();
  if (adminOrRes instanceof NextResponse) return adminOrRes;

  try {
    const body = (await request.json().catch(() => null)) as {
      campusId?: unknown;
      email?: unknown;
      fullName?: unknown;
      password?: unknown;
      role?: unknown;
    } | null;

    const user = await createUserAccount({
      campusId: typeof body?.campusId === "string" ? body.campusId : "",
      email: typeof body?.email === "string" ? body.email : "",
      fullName: typeof body?.fullName === "string" ? body.fullName : "",
      password: typeof body?.password === "string" ? body.password : "",
      role: (typeof body?.role === "string" ? body.role : "STUDENT") as UserRole,
    });

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    if (error instanceof BookingRuleError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Admin createUserAccount error:", error);
    return NextResponse.json(
      { error: "Unable to create user account." },
      { status: 500 }
    );
  }
}
