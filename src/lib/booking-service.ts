import crypto from "node:crypto";
import type { BookingStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  computePenaltyAfterCancel,
  formatJakartaDateTime,
  getSportFormats,
  isWithinLateCancelWindow,
  normalizeNim,
  resolveUserPenalty,
  validateParticipantNims,
  type UserPenaltyDTO,
} from "@/lib/booking-rules";
import {
  addMinutesToTime,
  getJakartaNow,
  hasSessionStarted,
  isValidDateString,
  isValidTimeString,
  minutesToTime,
  timeToMinutes,
  type JakartaNow,
} from "@/lib/datetime";

export type SlotAvailabilityState =
  | "AVAILABLE"
  | "BOOKED_BY_YOU"
  | "UNAVAILABLE"
  | "USER_CONFLICT"
  | "PAST"
  | "CLOSED";

export interface BookingParticipantDTO {
  nim: string;
  fullName: string | null;
}

export interface ScheduleSlotDTO {
  startTime: string;
  endTime: string;
  status: SlotAvailabilityState;
  isAvailable: boolean;
  bookedByCurrentUser: boolean;
  userHasConflict: boolean;
  bookingCode: string | null;
  bookingId: string | null;
  matchFormat: string | null;
  participants: BookingParticipantDTO[];
  canCancel: boolean;
}

export interface FacilityScheduleDTO {
  id: string;
  code: string;
  name: string;
  type: string;
  description: string | null;
  openingTime: string;
  closingTime: string;
  slotDuration: number;
  isClosed: boolean;
  slots: ScheduleSlotDTO[];
}

export interface DailyScheduleDTO {
  date: string;
  nowDate: string;
  nowTime: string;
  penalty: UserPenaltyDTO | null;
  facilities: FacilityScheduleDTO[];
}

export interface UserBookingDTO {
  id: string;
  bookingCode: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  status: BookingStatus;
  matchFormat: string | null;
  isLateCancel: boolean;
  participants: BookingParticipantDTO[];
  notes: string | null;
  cancelledAt: string | null;
  createdAt: string;
  canCancel: boolean;
  facility: {
    id: string;
    code: string;
    name: string;
    type: string;
  };
}

export interface CancelBookingResultDTO {
  booking: UserBookingDTO;
  penalty: UserPenaltyDTO;
  isLateCancel: boolean;
  triggeredSuspension: boolean;
}

export class BookingRuleError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "BookingRuleError";
    this.statusCode = statusCode;
  }
}

type DbClient = Prisma.TransactionClient | typeof prisma;

export async function getUserPenaltyStatus(
  userId: string,
  db: DbClient = prisma,
  nowDate: Date = new Date()
): Promise<UserPenaltyDTO> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      lateCancelStrikes: true,
      bookingSuspendedUntil: true,
    },
  });

  if (!user) {
    return {
      activeStrikes: 0,
      maxStrikes: 3,
      isSuspended: false,
      suspendedUntil: null,
    };
  }

  return resolveUserPenalty(user, nowDate);
}

export async function lookupTeammateByNim(
  rawNim: string,
  nowDate: Date = new Date()
): Promise<{
  found: boolean;
  nim: string;
  fullName: string | null;
  isVerified: boolean;
  isSuspended: boolean;
}> {
  const nim = normalizeNim(rawNim);
  if (!nim) {
    return { found: false, nim: "", fullName: null, isVerified: false, isSuspended: false };
  }

  const matched = await prisma.user.findFirst({
    where: {
      OR: [{ campusId: nim }, { studentNumber: nim }],
    },
    select: {
      campusId: true,
      fullName: true,
      isVerified: true,
      lateCancelStrikes: true,
      bookingSuspendedUntil: true,
    },
  });

  if (!matched) {
    return { found: false, nim, fullName: null, isVerified: true, isSuspended: false };
  }

  const penalty = resolveUserPenalty(matched, nowDate);
  return {
    found: true,
    nim: matched.campusId,
    fullName: matched.fullName,
    isVerified: matched.isVerified,
    isSuspended: penalty.isSuspended,
  };
}

export async function syncCompletedBookings(
  db: DbClient = prisma,
  now: JakartaNow = getJakartaNow()
): Promise<number> {
  const result = await db.booking.updateMany({
    where: {
      status: "ACTIVE",
      OR: [
        { bookingDate: { lt: now.date } },
        {
          bookingDate: now.date,
          endTime: { lte: now.time },
        },
      ],
    },
    data: {
      status: "COMPLETED",
    },
  });

  return result.count;
}

export async function getEffectiveSchedule(
  date: string,
  facilityId?: string,
  db: DbClient = prisma
): Promise<{
  openingTime: string;
  closingTime: string;
  slotDuration: number;
  isClosed: boolean;
}> {
  const scopeKeys = [
    ...(facilityId ? [`FAC:${facilityId}:${date}`] : []),
    `DATE:${date}`,
    ...(facilityId ? [`FAC:${facilityId}`] : []),
    "DEFAULT",
  ];

  const schedules = await db.schedule.findMany({
    where: { scopeKey: { in: scopeKeys } },
  });

  const byScope = new Map(schedules.map((s) => [s.scopeKey, s]));
  for (const key of scopeKeys) {
    const match = byScope.get(key);
    if (match) {
      return {
        openingTime: match.openingTime,
        closingTime: match.closingTime,
        slotDuration: match.slotDuration,
        isClosed: match.isClosed,
      };
    }
  }

  return {
    openingTime: "06:00",
    closingTime: "19:00",
    slotDuration: 60,
    isClosed: false,
  };
}

export function generateTimeSlots(
  openingTime: string,
  closingTime: string,
  slotDuration = 60
): Array<{ startTime: string; endTime: string }> {
  const openMins = timeToMinutes(openingTime);
  const closeMins = timeToMinutes(closingTime);
  if (slotDuration <= 0 || openMins >= closeMins) {
    return [];
  }

  const slots: Array<{ startTime: string; endTime: string }> = [];
  for (let current = openMins; current + slotDuration <= closeMins; current += slotDuration) {
    slots.push({
      startTime: minutesToTime(current),
      endTime: minutesToTime(current + slotDuration),
    });
  }
  return slots;
}

export async function getDailySchedule(
  date: string,
  currentUserId?: string
): Promise<DailyScheduleDTO> {
  if (!isValidDateString(date)) {
    throw new BookingRuleError("Invalid date format. Expected YYYY-MM-DD.", 400);
  }

  const realNow = new Date();
  const now = getJakartaNow(realNow);

  const [facilities, schedules, activeBookings, currentUser] = await Promise.all([
    prisma.sportsFacility.findMany({
      where: { isActive: true },
      orderBy: [{ code: "asc" }],
    }),
    prisma.schedule.findMany({
      where: {
        OR: [{ operatingDate: null }, { operatingDate: date }],
      },
    }),
    prisma.booking.findMany({
      where: {
        bookingDate: date,
        status: "ACTIVE",
      },
      select: {
        id: true,
        bookingCode: true,
        facilityId: true,
        userId: true,
        startTime: true,
        matchFormat: true,
        participants: {
          select: { nim: true, fullName: true },
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    currentUserId
      ? prisma.user.findUnique({
          where: { id: currentUserId },
          select: {
            id: true,
            campusId: true,
            lateCancelStrikes: true,
            bookingSuspendedUntil: true,
          },
        })
      : Promise.resolve(null),
  ]);

  const scheduleByScope = new Map(schedules.map((s) => [s.scopeKey, s]));
  const currentUserNim = currentUser ? normalizeNim(currentUser.campusId) : null;
  const penalty = currentUser ? resolveUserPenalty(currentUser, realNow) : null;

  const bookingByFacilityAndTime = new Map<
    string,
    {
      id: string;
      bookingCode: string;
      userId: string;
      matchFormat: string | null;
      participants: BookingParticipantDTO[];
    }
  >();
  const userBookingByTime = new Map<string, string>();

  for (const booking of activeBookings) {
    bookingByFacilityAndTime.set(
      `${booking.facilityId}|${booking.startTime}`,
      booking
    );
    const isOwner = Boolean(currentUserId && booking.userId === currentUserId);
    const isListedParticipant = Boolean(
      currentUserNim &&
        booking.participants.some((p) => normalizeNim(p.nim) === currentUserNim)
    );
    if (isOwner || isListedParticipant) {
      userBookingByTime.set(booking.startTime, booking.facilityId);
    }
  }

  const facilitySchedules: FacilityScheduleDTO[] = facilities.map((facility) => {
    const matchedSchedule =
      scheduleByScope.get(`FAC:${facility.id}:${date}`) ??
      scheduleByScope.get(`DATE:${date}`) ??
      scheduleByScope.get(`FAC:${facility.id}`) ??
      scheduleByScope.get("DEFAULT");

    const effective = matchedSchedule
      ? {
          openingTime: matchedSchedule.openingTime,
          closingTime: matchedSchedule.closingTime,
          slotDuration: matchedSchedule.slotDuration,
          isClosed: matchedSchedule.isClosed,
        }
      : {
          openingTime: "06:00",
          closingTime: "19:00",
          slotDuration: 60,
          isClosed: false,
        };

    const rawSlots = generateTimeSlots(
      effective.openingTime,
      effective.closingTime,
      effective.slotDuration
    );

    const slots: ScheduleSlotDTO[] = rawSlots.map(({ startTime, endTime }) => {
      const existing = bookingByFacilityAndTime.get(
        `${facility.id}|${startTime}`
      );
      const bookedByCurrentUser = Boolean(
        currentUserId && existing?.userId === currentUserId
      );
      const userBookedFacilityAtTime = userBookingByTime.get(startTime);
      const userHasConflict = Boolean(
        currentUserId &&
          userBookedFacilityAtTime &&
          userBookedFacilityAtTime !== facility.id
      );
      const isPast = hasSessionStarted(date, startTime, now);

      let status: SlotAvailabilityState;
      if (effective.isClosed) {
        status = "CLOSED";
      } else if (bookedByCurrentUser) {
        status = "BOOKED_BY_YOU";
      } else if (existing) {
        status = "UNAVAILABLE";
      } else if (isPast) {
        status = "PAST";
      } else if (userHasConflict) {
        status = "USER_CONFLICT";
      } else {
        status = "AVAILABLE";
      }

      return {
        startTime,
        endTime,
        status,
        isAvailable: status === "AVAILABLE",
        bookedByCurrentUser,
        userHasConflict,
        bookingCode: bookedByCurrentUser ? existing?.bookingCode ?? null : null,
        bookingId: bookedByCurrentUser ? existing?.id ?? null : null,
        matchFormat: bookedByCurrentUser ? existing?.matchFormat ?? null : null,
        participants: bookedByCurrentUser ? existing?.participants ?? [] : [],
        canCancel: bookedByCurrentUser && !isPast,
      };
    });

    return {
      id: facility.id,
      code: facility.code,
      name: facility.name,
      type: facility.type,
      description: facility.description,
      openingTime: effective.openingTime,
      closingTime: effective.closingTime,
      slotDuration: effective.slotDuration,
      isClosed: effective.isClosed,
      slots,
    };
  });

  return {
    date,
    nowDate: now.date,
    nowTime: now.time,
    penalty,
    facilities: facilitySchedules,
  };
}

function generateBookingCode(bookingDate: string): string {
  const compactDate = bookingDate.replaceAll("-", "");
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `BK-${compactDate}-${suffix}`;
}

export async function createBooking(input: {
  userId: string;
  facilityId: string;
  bookingDate: string;
  startTime: string;
  matchFormat?: string;
  participantNims?: string[];
  notes?: string;
}): Promise<UserBookingDTO> {
  const { userId, facilityId, bookingDate, startTime } = input;
  const trimmedNotes = input.notes?.trim() ? input.notes.trim().slice(0, 200) : null;

  if (!facilityId) {
    throw new BookingRuleError("Facility is required.", 400);
  }
  if (!isValidDateString(bookingDate)) {
    throw new BookingRuleError("Invalid booking date. Expected YYYY-MM-DD.", 400);
  }
  if (!isValidTimeString(startTime)) {
    throw new BookingRuleError("Invalid start time. Expected HH:mm.", 400);
  }

  const realNow = new Date();
  const now = getJakartaNow(realNow);
  if (hasSessionStarted(bookingDate, startTime, now)) {
    throw new BookingRuleError(
      "Booking failed: cannot reserve a session that has already started or passed.",
      400
    );
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      await syncCompletedBookings(tx, now);

      const booker = await tx.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          campusId: true,
          lateCancelStrikes: true,
          bookingSuspendedUntil: true,
        },
      });

      if (!booker) {
        throw new BookingRuleError("User account not found.", 404);
      }

      const bookerPenalty = resolveUserPenalty(booker, realNow);
      if (bookerPenalty.isSuspended && bookerPenalty.suspendedUntil) {
        throw new BookingRuleError(
          `Court booking is locked for 7 days until ${formatJakartaDateTime(bookerPenalty.suspendedUntil, "en")} due to 3 late cancellations within 30 minutes of start time.`,
          403
        );
      }

      const facility = await tx.sportsFacility.findUnique({
        where: { id: facilityId },
      });

      if (!facility || !facility.isActive) {
        throw new BookingRuleError("Facility not found or currently inactive.", 404);
      }

      const formats = getSportFormats(facility.name);
      const selectedFormat = formats.find((f) => f.id === input.matchFormat);
      if (!selectedFormat) {
        throw new BookingRuleError(
          "Select a match format (for example 3on3 or Full Court) before booking.",
          400
        );
      }

      const rawNims = Array.isArray(input.participantNims) ? input.participantNims : [];
      const nimCheck = validateParticipantNims({
        rawNims,
        bookerCampusId: booker.campusId,
        format: selectedFormat,
      });
      if (!nimCheck.ok) {
        throw new BookingRuleError(nimCheck.messageEn, 400);
      }
      const friendNims = nimCheck.nims;

      // Check registered friend accounts for verification or active suspension.
      const matchedFriends = await tx.user.findMany({
        where: {
          OR: [
            { campusId: { in: friendNims } },
            { studentNumber: { in: friendNims } },
          ],
        },
        select: {
          campusId: true,
          studentNumber: true,
          fullName: true,
          isVerified: true,
          lateCancelStrikes: true,
          bookingSuspendedUntil: true,
        },
      });

      const nameByNim = new Map<string, string>();
      for (const friend of matchedFriends) {
        const key = normalizeNim(friend.campusId);
        if (!friend.isVerified) {
          throw new BookingRuleError(
            `Booking failed: NIM ${key} belongs to an unverified campus account.`,
            400
          );
        }
        const friendPenalty = resolveUserPenalty(friend, realNow);
        if (friendPenalty.isSuspended) {
          throw new BookingRuleError(
            `Booking failed: NIM ${key} is currently suspended from court bookings.`,
            400
          );
        }
        nameByNim.set(key, friend.fullName);
        if (friend.studentNumber) {
          nameByNim.set(normalizeNim(friend.studentNumber), friend.fullName);
        }
      }

      const effective = await getEffectiveSchedule(bookingDate, facility.id, tx);
      if (effective.isClosed) {
        throw new BookingRuleError(
          "Booking failed: this facility is closed on the selected date.",
          400
        );
      }

      const validSlots = generateTimeSlots(
        effective.openingTime,
        effective.closingTime,
        effective.slotDuration
      );
      const matchingSlot = validSlots.find((slot) => slot.startTime === startTime);

      if (!matchingSlot) {
        throw new BookingRuleError(
          `Booking failed: time slot must be a valid ${effective.slotDuration}-minute slot within operating hours (${effective.openingTime}-${effective.closingTime}).`,
          400
        );
      }

      const facilityOccupied = await tx.booking.findFirst({
        where: {
          facilityId: facility.id,
          bookingDate,
          startTime,
          status: "ACTIVE",
        },
      });

      if (facilityOccupied) {
        throw new BookingRuleError(
          "Booking failed: this facility slot is already booked.",
          409
        );
      }

      // Check time-slot conflicts for both the host and every listed friend NIM.
      const bookerNim = normalizeNim(booker.campusId);
      const allRosterNims = [bookerNim, ...friendNims];

      const sameHourActiveBookings = await tx.booking.findMany({
        where: {
          bookingDate,
          startTime,
          status: "ACTIVE",
        },
        include: {
          facility: { select: { name: true } },
          user: { select: { id: true, campusId: true } },
          participants: { select: { nim: true } },
        },
      });

      for (const active of sameHourActiveBookings) {
        const activeHostNim = normalizeNim(active.user.campusId);
        if (active.userId === userId || active.participants.some((p) => normalizeNim(p.nim) === bookerNim)) {
          throw new BookingRuleError(
            `Booking failed: you are already registered on ${active.facility.name} at ${bookingDate} ${startTime}.`,
            409
          );
        }
        const conflictingFriend = allRosterNims.find(
          (nim) =>
            nim !== bookerNim &&
            (activeHostNim === nim ||
              active.participants.some((p) => normalizeNim(p.nim) === nim))
        );
        if (conflictingFriend) {
          throw new BookingRuleError(
            `Booking failed: teammate NIM ${conflictingFriend} is already registered on ${active.facility.name} at ${bookingDate} ${startTime}.`,
            409
          );
        }
      }

      const bookingCode = generateBookingCode(bookingDate);
      const endTime = addMinutesToTime(startTime, effective.slotDuration);

      return tx.booking.create({
        data: {
          bookingCode,
          userId,
          facilityId: facility.id,
          bookingDate,
          startTime,
          endTime,
          status: "ACTIVE",
          matchFormat: selectedFormat.id,
          notes: trimmedNotes,
          participants: {
            create: friendNims.map((nim) => ({
              nim,
              fullName: nameByNim.get(nim) ?? null,
            })),
          },
        },
        include: {
          facility: {
            select: { id: true, code: true, name: true, type: true },
          },
          participants: {
            select: { nim: true, fullName: true },
            orderBy: { createdAt: "asc" },
          },
        },
      });
    });

    return {
      id: created.id,
      bookingCode: created.bookingCode,
      bookingDate: created.bookingDate,
      startTime: created.startTime,
      endTime: created.endTime,
      status: created.status,
      matchFormat: created.matchFormat,
      isLateCancel: created.isLateCancel,
      participants: created.participants,
      notes: created.notes,
      cancelledAt: created.cancelledAt ? created.cancelledAt.toISOString() : null,
      createdAt: created.createdAt.toISOString(),
      canCancel: !hasSessionStarted(created.bookingDate, created.startTime, now),
      facility: created.facility,
    };
  } catch (error) {
    if (error instanceof BookingRuleError) {
      throw error;
    }
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw new BookingRuleError(
        "Booking failed: the selected slot or your time slot was just reserved. Please refresh and try again.",
        409
      );
    }
    throw error;
  }
}

export async function cancelBooking(input: {
  bookingIdOrCode: string;
  userId: string;
  allowAdminOverride?: boolean;
}): Promise<CancelBookingResultDTO> {
  const { bookingIdOrCode, userId, allowAdminOverride = false } = input;
  const realNow = new Date();
  const now = getJakartaNow(realNow);

  const txResult = await prisma.$transaction(async (tx) => {
    await syncCompletedBookings(tx, now);

    const booking = await tx.booking.findFirst({
      where: {
        OR: [{ id: bookingIdOrCode }, { bookingCode: bookingIdOrCode }],
      },
      include: {
        facility: {
          select: { id: true, code: true, name: true, type: true },
        },
      },
    });

    if (!booking) {
      throw new BookingRuleError("Reservation not found.", 404);
    }

    if (!allowAdminOverride && booking.userId !== userId) {
      throw new BookingRuleError(
        "Reservation not found or does not belong to your account.",
        403
      );
    }

    if (booking.status === "CANCELLED") {
      throw new BookingRuleError(
        "This reservation has already been cancelled.",
        400
      );
    }

    if (booking.status === "COMPLETED") {
      throw new BookingRuleError(
        "Cancellation failed: this session has already been completed.",
        400
      );
    }

    if (hasSessionStarted(booking.bookingDate, booking.startTime, now)) {
      throw new BookingRuleError(
        "Cancellation failed: session start time has already begun or passed.",
        400
      );
    }

    const owner = await tx.user.findUnique({
      where: { id: booking.userId },
      select: {
        id: true,
        lateCancelStrikes: true,
        bookingSuspendedUntil: true,
      },
    });

    const isLate =
      !allowAdminOverride &&
      isWithinLateCancelWindow(booking.bookingDate, booking.startTime, now);

    const penaltyOutcome = computePenaltyAfterCancel(
      owner ?? { lateCancelStrikes: 0, bookingSuspendedUntil: null },
      isLate,
      realNow
    );

    if (owner && !allowAdminOverride) {
      await tx.user.update({
        where: { id: owner.id },
        data: {
          lateCancelStrikes: penaltyOutcome.nextStrikes,
          bookingSuspendedUntil: penaltyOutcome.nextSuspendedUntil,
        },
      });
    }

    const updated = await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: "CANCELLED",
        isLateCancel: penaltyOutcome.isLateCancel,
        cancelledAt: realNow,
        ...(allowAdminOverride ? { updatedById: userId } : {}),
      },
      include: {
        facility: {
          select: { id: true, code: true, name: true, type: true },
        },
        participants: {
          select: { nim: true, fullName: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    return {
      updated,
      penalty: penaltyOutcome.penalty,
      isLateCancel: penaltyOutcome.isLateCancel,
      triggeredSuspension: penaltyOutcome.triggeredSuspension,
    };
  });

  const { updated } = txResult;
  return {
    booking: {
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
      cancelledAt: updated.cancelledAt ? updated.cancelledAt.toISOString() : null,
      createdAt: updated.createdAt.toISOString(),
      canCancel: false,
      facility: updated.facility,
    },
    penalty: txResult.penalty,
    isLateCancel: txResult.isLateCancel,
    triggeredSuspension: txResult.triggeredSuspension,
  };
}

export async function getBookingHistory(userId: string): Promise<UserBookingDTO[]> {
  const now = getJakartaNow();
  await syncCompletedBookings(prisma, now);

  const bookings = await prisma.booking.findMany({
    where: { userId },
    include: {
      facility: {
        select: { id: true, code: true, name: true, type: true },
      },
      participants: {
        select: { nim: true, fullName: true },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: [{ bookingDate: "desc" }, { startTime: "desc" }, { createdAt: "desc" }],
  });

  return bookings.map((booking) => ({
    id: booking.id,
    bookingCode: booking.bookingCode,
    bookingDate: booking.bookingDate,
    startTime: booking.startTime,
    endTime: booking.endTime,
    status: booking.status,
    matchFormat: booking.matchFormat,
    isLateCancel: booking.isLateCancel,
    participants: booking.participants,
    notes: booking.notes,
    cancelledAt: booking.cancelledAt ? booking.cancelledAt.toISOString() : null,
    createdAt: booking.createdAt.toISOString(),
    canCancel:
      booking.status === "ACTIVE" &&
      !hasSessionStarted(booking.bookingDate, booking.startTime, now),
    facility: booking.facility,
  }));
}
