import bcrypt from "bcryptjs";
import type { BookingStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  BookingRuleError,
  generateTimeSlots,
  getEffectiveSchedule,
  syncCompletedBookings,
} from "@/lib/booking-service";
import {
  addMinutesToTime,
  getJakartaNow,
  isValidDateString,
  isValidTimeString,
  timeToMinutes,
} from "@/lib/datetime";

export interface AdminFacilityDTO {
  id: string;
  code: string;
  name: string;
  type: string;
  description: string | null;
  isActive: boolean;
  bookingCount: number;
}

export interface AdminScheduleDTO {
  id: string;
  scopeKey: string;
  facilityId: string | null;
  facilityName: string | null;
  operatingDate: string | null;
  openingTime: string;
  closingTime: string;
  slotDuration: number;
  isClosed: boolean;
}

export interface AdminBookingDTO {
  id: string;
  bookingCode: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  status: BookingStatus;
  matchFormat: string | null;
  isLateCancel: boolean;
  participants: Array<{ nim: string; fullName: string | null }>;
  notes: string | null;
  createdAt: string;
  facility: {
    id: string;
    code: string;
    name: string;
  };
  user: {
    id: string;
    campusId: string;
    fullName: string;
    email: string;
    role: UserRole;
  };
}

export interface AdminReportDTO {
  type: "daily" | "monthly";
  period: string;
  totalBookings: number;
  totalActive: number;
  totalCompleted: number;
  totalCancelled: number;
  byFacility: Array<{
    facilityId: string;
    facilityName: string;
    active: number;
    completed: number;
    cancelled: number;
    total: number;
  }>;
  bookings: AdminBookingDTO[];
}

export interface AdminUserDTO {
  id: string;
  campusId: string;
  email: string;
  fullName: string;
  role: UserRole;
  isVerified: boolean;
  bookingCount: number;
  createdAt: string;
}

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const BINUS_EMAIL_REGEX = /^[^\s@]+@binus\.ac\.id$/i;
const VALID_ROLES = new Set<UserRole>([
  "STUDENT",
  "LECTURER",
  "STAFF",
  "ADMIN",
  "FACILITY_MANAGER",
]);

export async function listUsers(): Promise<AdminUserDTO[]> {
  const users = await prisma.user.findMany({
    orderBy: [{ createdAt: "desc" }],
    include: { _count: { select: { bookings: true } } },
  });

  return users.map((u) => ({
    id: u.id,
    campusId: u.campusId,
    email: u.email,
    fullName: u.fullName,
    role: u.role,
    isVerified: u.isVerified,
    bookingCount: u._count.bookings,
    createdAt: u.createdAt.toISOString(),
  }));
}

export async function createUserAccount(input: {
  campusId: string;
  email: string;
  fullName: string;
  password: string;
  role: UserRole;
}): Promise<AdminUserDTO> {
  const campusId = input.campusId.trim();
  const rawEmail = input.email.trim();
  const fullName = input.fullName.trim();
  const password = input.password;

  if (!fullName || !campusId || !rawEmail || !password) {
    throw new BookingRuleError("All user fields are required.", 400);
  }
  if (!BINUS_EMAIL_REGEX.test(rawEmail)) {
    throw new BookingRuleError(
      "Only @binus.ac.id email accounts are permitted.",
      400
    );
  }
  if (password.length < 6) {
    throw new BookingRuleError(
      "Password must be at least 6 characters.",
      400
    );
  }
  if (!VALID_ROLES.has(input.role)) {
    throw new BookingRuleError("Invalid user role.", 400);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const email = rawEmail.toLowerCase();

  try {
    const created = await prisma.user.create({
      data: {
        campusId,
        email,
        fullName,
        passwordHash,
        role: input.role,
        studentNumber: input.role === "STUDENT" ? campusId : null,
        lecturerId: input.role === "LECTURER" ? campusId : null,
        staffId: input.role === "STAFF" ? campusId : null,
        isVerified: true,
      },
    });

    return {
      id: created.id,
      campusId: created.campusId,
      email: created.email,
      fullName: created.fullName,
      role: created.role,
      isVerified: created.isVerified,
      bookingCount: 0,
      createdAt: created.createdAt.toISOString(),
    };
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw new BookingRuleError(
        "A user with that email or Campus ID already exists.",
        409
      );
    }
    throw error;
  }
}

export async function updateUserVerification(
  targetUserId: string,
  currentAdminId: string,
  isVerified: boolean
): Promise<AdminUserDTO> {
  if (targetUserId === currentAdminId && !isVerified) {
    throw new BookingRuleError(
      "You cannot unverify your own active admin account.",
      400
    );
  }

  const existing = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!existing) {
    throw new BookingRuleError("User not found.", 404);
  }

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: { isVerified },
    include: { _count: { select: { bookings: true } } },
  });

  return {
    id: updated.id,
    campusId: updated.campusId,
    email: updated.email,
    fullName: updated.fullName,
    role: updated.role,
    isVerified: updated.isVerified,
    bookingCount: updated._count.bookings,
    createdAt: updated.createdAt.toISOString(),
  };
}

export async function deleteUserAccount(
  targetUserId: string,
  currentAdminId: string
): Promise<void> {
  if (targetUserId === currentAdminId) {
    throw new BookingRuleError(
      "You cannot delete your own active admin account.",
      400
    );
  }

  const existing = await prisma.user.findUnique({
    where: { id: targetUserId },
    include: { _count: { select: { bookings: true } } },
  });

  if (!existing) {
    throw new BookingRuleError("User not found.", 404);
  }

  if (existing._count.bookings > 0) {
    throw new BookingRuleError(
      "Cannot delete a user with existing booking records. Unverify the account instead.",
      400
    );
  }

  await prisma.user.delete({ where: { id: targetUserId } });
}

export async function listAllFacilities(): Promise<AdminFacilityDTO[]> {
  const facilities = await prisma.sportsFacility.findMany({
    orderBy: [{ isActive: "desc" }, { code: "asc" }],
    include: {
      _count: { select: { bookings: true } },
    },
  });

  return facilities.map((f) => ({
    id: f.id,
    code: f.code,
    name: f.name,
    type: f.type,
    description: f.description,
    isActive: f.isActive,
    bookingCount: f._count.bookings,
  }));
}

export async function createFacility(input: {
  code?: string;
  name: string;
  type: string;
  description?: string;
}): Promise<AdminFacilityDTO> {
  const name = input.name.trim();
  const type = input.type.trim() || "Indoor Court";
  const description = input.description?.trim() || null;
  const code = (
    input.code?.trim() ||
    `FAC-${name.toUpperCase().replace(/[^A-Z0-9]+/g, "-").slice(0, 16)}`
  ).toUpperCase();

  if (!name) {
    throw new BookingRuleError("Facility name is required.", 400);
  }

  try {
    const created = await prisma.sportsFacility.create({
      data: { code, name, type, description, isActive: true },
    });
    return { ...created, bookingCount: 0 };
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw new BookingRuleError(
        "A facility with that name or code already exists.",
        409
      );
    }
    throw error;
  }
}

export async function updateFacility(
  id: string,
  input: {
    name?: string;
    type?: string;
    description?: string | null;
    isActive?: boolean;
  }
): Promise<AdminFacilityDTO> {
  const existing = await prisma.sportsFacility.findUnique({ where: { id } });
  if (!existing) {
    throw new BookingRuleError("Facility not found.", 404);
  }

  const name = input.name !== undefined ? input.name.trim() : existing.name;
  const type = input.type !== undefined ? input.type.trim() : existing.type;
  if (!name || !type) {
    throw new BookingRuleError("Facility name and type cannot be empty.", 400);
  }

  try {
    const updated = await prisma.sportsFacility.update({
      where: { id },
      data: {
        name,
        type,
        description:
          input.description !== undefined
            ? input.description?.trim() || null
            : existing.description,
        isActive:
          input.isActive !== undefined ? input.isActive : existing.isActive,
      },
      include: { _count: { select: { bookings: true } } },
    });
    return {
      id: updated.id,
      code: updated.code,
      name: updated.name,
      type: updated.type,
      description: updated.description,
      isActive: updated.isActive,
      bookingCount: updated._count.bookings,
    };
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw new BookingRuleError(
        "Another facility already uses that name.",
        409
      );
    }
    throw error;
  }
}

export async function deleteOrDeactivateFacility(id: string): Promise<{
  mode: "deleted" | "deactivated";
  facilityId: string;
}> {
  const existing = await prisma.sportsFacility.findUnique({
    where: { id },
    include: { _count: { select: { bookings: true } } },
  });

  if (!existing) {
    throw new BookingRuleError("Facility not found.", 404);
  }

  if (existing._count.bookings > 0) {
    await prisma.sportsFacility.update({
      where: { id },
      data: { isActive: false },
    });
    return { mode: "deactivated", facilityId: id };
  }

  await prisma.sportsFacility.delete({ where: { id } });
  return { mode: "deleted", facilityId: id };
}

export async function listSchedules(): Promise<AdminScheduleDTO[]> {
  const schedules = await prisma.schedule.findMany({
    include: { facility: { select: { name: true } } },
    orderBy: [{ operatingDate: "asc" }, { scopeKey: "asc" }],
  });

  return schedules.map((s) => ({
    id: s.id,
    scopeKey: s.scopeKey,
    facilityId: s.facilityId,
    facilityName: s.facility?.name ?? null,
    operatingDate: s.operatingDate,
    openingTime: s.openingTime,
    closingTime: s.closingTime,
    slotDuration: s.slotDuration,
    isClosed: s.isClosed,
  }));
}

export async function upsertOperatingSchedule(input: {
  facilityId?: string | null;
  operatingDate?: string | null;
  openingTime: string;
  closingTime: string;
  slotDuration?: number;
  isClosed?: boolean;
}): Promise<AdminScheduleDTO> {
  const facilityId = input.facilityId?.trim() || null;
  const operatingDate = input.operatingDate?.trim() || null;
  const isClosed = Boolean(input.isClosed);
  const slotDuration = input.slotDuration ?? 60;

  if (operatingDate && !isValidDateString(operatingDate)) {
    throw new BookingRuleError("Invalid operatingDate. Expected YYYY-MM-DD.", 400);
  }
  if (!isValidTimeString(input.openingTime) || !isValidTimeString(input.closingTime)) {
    throw new BookingRuleError("Invalid time format. Expected HH:mm.", 400);
  }
  if (!isClosed && timeToMinutes(input.openingTime) >= timeToMinutes(input.closingTime)) {
    throw new BookingRuleError(
      "Opening time must be earlier than closing time.",
      400
    );
  }
  if (slotDuration <= 0 || slotDuration > 240) {
    throw new BookingRuleError("Slot duration must be between 1 and 240 minutes.", 400);
  }

  if (facilityId) {
    const fac = await prisma.sportsFacility.findUnique({ where: { id: facilityId } });
    if (!fac) {
      throw new BookingRuleError("Selected facility not found.", 404);
    }
  }

  let scopeKey = "DEFAULT";
  if (facilityId && operatingDate) {
    scopeKey = `FAC:${facilityId}:${operatingDate}`;
  } else if (operatingDate) {
    scopeKey = `DATE:${operatingDate}`;
  } else if (facilityId) {
    scopeKey = `FAC:${facilityId}`;
  }

  const saved = await prisma.schedule.upsert({
    where: { scopeKey },
    update: {
      facilityId,
      operatingDate,
      openingTime: input.openingTime,
      closingTime: input.closingTime,
      slotDuration,
      isClosed,
    },
    create: {
      scopeKey,
      facilityId,
      operatingDate,
      openingTime: input.openingTime,
      closingTime: input.closingTime,
      slotDuration,
      isClosed,
    },
    include: { facility: { select: { name: true } } },
  });

  return {
    id: saved.id,
    scopeKey: saved.scopeKey,
    facilityId: saved.facilityId,
    facilityName: saved.facility?.name ?? null,
    operatingDate: saved.operatingDate,
    openingTime: saved.openingTime,
    closingTime: saved.closingTime,
    slotDuration: saved.slotDuration,
    isClosed: saved.isClosed,
  };
}

export async function deleteScheduleOverride(scopeKey: string): Promise<void> {
  if (!scopeKey || scopeKey === "DEFAULT") {
    throw new BookingRuleError("Cannot delete the DEFAULT operating schedule.", 400);
  }
  await prisma.schedule.delete({ where: { scopeKey } });
}

export async function listAdminBookings(filters: {
  date?: string;
  startTime?: string;
  facilityId?: string;
  status?: BookingStatus | "ALL";
  q?: string;
}): Promise<AdminBookingDTO[]> {
  await syncCompletedBookings(prisma, getJakartaNow());

  const where: Record<string, unknown> = {};
  if (filters.date && isValidDateString(filters.date)) {
    where.bookingDate = filters.date;
  }
  if (filters.startTime && isValidTimeString(filters.startTime)) {
    where.startTime = filters.startTime;
  }
  if (filters.facilityId) {
    where.facilityId = filters.facilityId;
  }
  if (filters.status && filters.status !== "ALL") {
    where.status = filters.status;
  }
  if (filters.q?.trim()) {
    const q = filters.q.trim();
    where.OR = [
      { bookingCode: { contains: q } },
      { user: { fullName: { contains: q } } },
      { user: { campusId: { contains: q } } },
      { participants: { some: { nim: { contains: q } } } },
      { facility: { name: { contains: q } } },
    ];
  }

  const rows = await prisma.booking.findMany({
    where,
    include: {
      facility: { select: { id: true, code: true, name: true } },
      participants: { select: { nim: true, fullName: true }, orderBy: { createdAt: "asc" } },
      user: {
        select: {
          id: true,
          campusId: true,
          fullName: true,
          email: true,
          role: true,
        },
      },
    },
    orderBy: [{ bookingDate: "desc" }, { startTime: "desc" }, { createdAt: "desc" }],
    take: 200,
  });

  return rows.map((r) => ({
    id: r.id,
    bookingCode: r.bookingCode,
    bookingDate: r.bookingDate,
    startTime: r.startTime,
    endTime: r.endTime,
    status: r.status,
    matchFormat: r.matchFormat,
    isLateCancel: r.isLateCancel,
    participants: r.participants,
    notes: r.notes,
    createdAt: r.createdAt.toISOString(),
    facility: r.facility,
    user: r.user,
  }));
}

export async function adminUpdateBooking(
  bookingId: string,
  adminUserId: string,
  input: {
    facilityId?: string;
    bookingDate?: string;
    startTime?: string;
    status?: BookingStatus;
    notes?: string | null;
  }
): Promise<AdminBookingDTO> {
  try {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!existing) {
        throw new BookingRuleError("Booking record not found.", 404);
      }

      const nextFacilityId = input.facilityId ?? existing.facilityId;
      const nextDate = input.bookingDate ?? existing.bookingDate;
      const nextStartTime = input.startTime ?? existing.startTime;
      const nextStatus = input.status ?? existing.status;

      if (!isValidDateString(nextDate)) {
        throw new BookingRuleError("Invalid bookingDate. Expected YYYY-MM-DD.", 400);
      }
      if (!isValidTimeString(nextStartTime)) {
        throw new BookingRuleError("Invalid startTime. Expected HH:mm.", 400);
      }

      const scheduleChanged =
        nextFacilityId !== existing.facilityId ||
        nextDate !== existing.bookingDate ||
        nextStartTime !== existing.startTime;

      let nextEndTime = existing.endTime;

      if (nextStatus === "ACTIVE" && (scheduleChanged || existing.status !== "ACTIVE")) {
        const facility = await tx.sportsFacility.findUnique({
          where: { id: nextFacilityId },
        });
        if (!facility || !facility.isActive) {
          throw new BookingRuleError("Target facility is not active.", 400);
        }

        const effective = await getEffectiveSchedule(nextDate, nextFacilityId, tx);
        if (effective.isClosed) {
          throw new BookingRuleError("Target facility is closed on that date.", 400);
        }

        const validSlots = generateTimeSlots(
          effective.openingTime,
          effective.closingTime,
          effective.slotDuration
        );
        const slot = validSlots.find((s) => s.startTime === nextStartTime);
        if (!slot) {
          throw new BookingRuleError(
            `Start time must be a valid slot within ${effective.openingTime}–${effective.closingTime}.`,
            400
          );
        }
        nextEndTime = addMinutesToTime(nextStartTime, effective.slotDuration);

        const facilityConflict = await tx.booking.findFirst({
          where: {
            id: { not: existing.id },
            facilityId: nextFacilityId,
            bookingDate: nextDate,
            startTime: nextStartTime,
            status: "ACTIVE",
          },
        });
        if (facilityConflict) {
          throw new BookingRuleError(
            "Target facility slot is already occupied by another active booking.",
            409
          );
        }

        const userConflict = await tx.booking.findFirst({
          where: {
            id: { not: existing.id },
            userId: existing.userId,
            bookingDate: nextDate,
            startTime: nextStartTime,
            status: "ACTIVE",
          },
        });
        if (userConflict) {
          throw new BookingRuleError(
            "The booking owner already has another active booking at that date and time.",
            409
          );
        }
      }

      return tx.booking.update({
        where: { id: existing.id },
        data: {
          facilityId: nextFacilityId,
          bookingDate: nextDate,
          startTime: nextStartTime,
          endTime: nextEndTime,
          status: nextStatus,
          notes:
            input.notes !== undefined
              ? input.notes?.trim() || null
              : existing.notes,
          cancelledAt:
            nextStatus === "CANCELLED"
              ? existing.cancelledAt ?? new Date()
              : null,
          updatedById: adminUserId,
        },
        include: {
          facility: { select: { id: true, code: true, name: true } },
          participants: { select: { nim: true, fullName: true }, orderBy: { createdAt: "asc" } },
          user: {
            select: {
              id: true,
              campusId: true,
              fullName: true,
              email: true,
              role: true,
            },
          },
        },
      });
    });

    return {
      id: updated.id,
      bookingCode: updated.bookingCode,
      bookingDate: updated.bookingDate,
      startTime: updated.startTime,
      endTime: updated.endTime,
      status: updated.status,
      matchFormat: updated.matchFormat,
      isLateCancel: updated.isLateCancel,
      participants: updated.participants,
      notes: updated.notes,
      createdAt: updated.createdAt.toISOString(),
      facility: updated.facility,
      user: updated.user,
    };
  } catch (error) {
    if (error instanceof BookingRuleError) throw error;
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw new BookingRuleError(
        "Reschedule failed due to a slot or user time conflict.",
        409
      );
    }
    throw error;
  }
}

export async function generateReport(input: {
  type: "daily" | "monthly";
  period: string;
}): Promise<AdminReportDTO> {
  await syncCompletedBookings(prisma, getJakartaNow());

  if (input.type === "daily" && !isValidDateString(input.period)) {
    throw new BookingRuleError("Invalid report date. Expected YYYY-MM-DD.", 400);
  }
  if (input.type === "monthly" && !MONTH_REGEX.test(input.period)) {
    throw new BookingRuleError("Invalid report month. Expected YYYY-MM.", 400);
  }

  const where =
    input.type === "daily"
      ? { bookingDate: input.period }
      : { bookingDate: { startsWith: `${input.period}-` } };

  const [facilities, bookings] = await Promise.all([
    prisma.sportsFacility.findMany({ orderBy: [{ code: "asc" }] }),
    prisma.booking.findMany({
      where,
      include: {
        facility: { select: { id: true, code: true, name: true } },
        participants: { select: { nim: true, fullName: true }, orderBy: { createdAt: "asc" } },
        user: {
          select: {
            id: true,
            campusId: true,
            fullName: true,
            email: true,
            role: true,
          },
        },
      },
      orderBy: [{ bookingDate: "asc" }, { startTime: "asc" }],
    }),
  ]);

  let totalActive = 0;
  let totalCompleted = 0;
  let totalCancelled = 0;

  const facilityMap = new Map(
    facilities.map((f) => [
      f.id,
      {
        facilityId: f.id,
        facilityName: f.name,
        active: 0,
        completed: 0,
        cancelled: 0,
        total: 0,
      },
    ])
  );

  for (const b of bookings) {
    const bucket = facilityMap.get(b.facilityId);
    if (b.status === "ACTIVE") {
      totalActive++;
      if (bucket) bucket.active++;
    } else if (b.status === "COMPLETED") {
      totalCompleted++;
      if (bucket) bucket.completed++;
    } else {
      totalCancelled++;
      if (bucket) bucket.cancelled++;
    }
    if (bucket) bucket.total++;
  }

  return {
    type: input.type,
    period: input.period,
    totalBookings: bookings.length,
    totalActive,
    totalCompleted,
    totalCancelled,
    byFacility: Array.from(facilityMap.values()),
    bookings: bookings.map((r) => ({
      id: r.id,
      bookingCode: r.bookingCode,
      bookingDate: r.bookingDate,
      startTime: r.startTime,
      endTime: r.endTime,
      status: r.status,
      matchFormat: r.matchFormat,
      isLateCancel: r.isLateCancel,
      participants: r.participants,
      notes: r.notes,
      createdAt: r.createdAt.toISOString(),
      facility: r.facility,
      user: r.user,
    })),
  };
}
