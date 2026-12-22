import { NextResponse } from "next/server";
import type { BookingStatus } from "@prisma/client";
import { requireApiAdmin } from "@/lib/api-auth";
import { listAdminBookings } from "@/lib/admin-service";

const VALID_STATUSES = new Set<string>(["ACTIVE", "CANCELLED", "COMPLETED"]);

export async function GET(request: Request) {
  const adminOrRes = await requireApiAdmin();
  if (adminOrRes instanceof NextResponse) return adminOrRes;

  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date")?.trim() || undefined;
  const startTime = searchParams.get("startTime")?.trim() || undefined;
  const facilityId = searchParams.get("facilityId")?.trim() || undefined;
  const statusRaw = searchParams.get("status")?.trim() || "ALL";
  const status = VALID_STATUSES.has(statusRaw)
    ? (statusRaw as BookingStatus)
    : "ALL";
  const q = searchParams.get("q")?.trim() || undefined;

  const bookings = await listAdminBookings({
    date,
    startTime,
    facilityId,
    status,
    q,
  });

  return NextResponse.json({ bookings });
}
