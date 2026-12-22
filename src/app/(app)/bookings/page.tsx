import { MyBookingsClient } from "@/components/bookings/MyBookingsClient";
import { requirePageUser } from "@/lib/auth";
import { getBookingHistory, getUserPenaltyStatus } from "@/lib/booking-service";
import { getJakartaNow } from "@/lib/datetime";

export default async function BookingsPage() {
  const user = await requirePageUser();
  const [bookings, penalty] = await Promise.all([
    getBookingHistory(user.id),
    getUserPenaltyStatus(user.id),
  ]);
  const now = getJakartaNow();

  return (
    <MyBookingsClient
      initialBookings={bookings}
      initialPenalty={penalty}
      now={now}
      user={{ fullName: user.fullName, role: user.role, campusId: user.campusId }}
    />
  );
}
