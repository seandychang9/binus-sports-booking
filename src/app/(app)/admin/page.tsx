import { AdminConsoleClient } from "@/components/admin/AdminConsoleClient";
import { requirePageAdmin } from "@/lib/auth";
import {
  generateReport,
  listAdminBookings,
  listAllFacilities,
  listSchedules,
  listUsers,
} from "@/lib/admin-service";
import { getTodayJakartaDate } from "@/lib/datetime";

export default async function AdminPage() {
  const admin = await requirePageAdmin();
  const todayDate = getTodayJakartaDate();

  const [facilities, schedules, bookings, dailyReport, users] = await Promise.all([
    listAllFacilities(),
    listSchedules(),
    listAdminBookings({}),
    generateReport({ type: "daily", period: todayDate }),
    listUsers(),
  ]);

  return (
    <AdminConsoleClient
      admin={{
        id: admin.id,
        fullName: admin.fullName,
        campusId: admin.campusId,
        role: admin.role,
      }}
      todayDate={todayDate}
      initialFacilities={facilities}
      initialSchedules={schedules}
      initialBookings={bookings}
      initialReport={dailyReport}
      initialUsers={users}
    />
  );
}
