import type { UserRole } from "@prisma/client";
import type {
  AdminBookingDTO,
  AdminFacilityDTO,
  AdminReportDTO,
  AdminScheduleDTO,
  AdminUserDTO,
} from "@/lib/admin-service";

export interface AdminIdentity {
  id: string;
  fullName: string;
  campusId: string;
  role: UserRole;
}

export interface AdminConsoleClientProps {
  admin: AdminIdentity;
  todayDate: string;
  initialFacilities: AdminFacilityDTO[];
  initialSchedules: AdminScheduleDTO[];
  initialBookings: AdminBookingDTO[];
  initialReport: AdminReportDTO;
  initialUsers: AdminUserDTO[];
}

export type AdminTab = "BOOKINGS" | "FACILITIES" | "SCHEDULE" | "REPORTS" | "USERS";

export interface BannerState {
  tone: "success" | "error";
  title: string;
}

// Passing null clears the console banner.
export type Notify = (banner: BannerState | null) => void;
