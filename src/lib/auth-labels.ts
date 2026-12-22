import type { UserRole } from "@prisma/client";

export function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case "STUDENT":
      return "Student";
    case "LECTURER":
      return "Lecturer";
    case "STAFF":
      return "Staff";
    case "ADMIN":
      return "Administrator";
    case "FACILITY_MANAGER":
      return "Facility Manager";
  }
}
