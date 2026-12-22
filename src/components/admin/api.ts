import type {
  AdminFacilityDTO,
  AdminScheduleDTO,
  AdminUserDTO,
} from "@/lib/admin-service";

// Error responses may have an empty or non-JSON body; treat those as "no fields".
export async function readJson<T extends object>(res: Response): Promise<Partial<T>> {
  try {
    return (await res.json()) as Partial<T>;
  } catch {
    return {};
  }
}

export function jsonRequest(method: "POST" | "PUT" | "PATCH", body: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

// The refreshers keep the previous list when the request fails, as the console always has.
export async function fetchFacilities(): Promise<AdminFacilityDTO[] | null> {
  const res = await fetch("/api/admin/facilities", { cache: "no-store" });
  if (!res.ok) return null;
  const data = (await res.json()) as { facilities: AdminFacilityDTO[] };
  return data.facilities;
}

export async function fetchSchedules(): Promise<AdminScheduleDTO[] | null> {
  const res = await fetch("/api/admin/schedule", { cache: "no-store" });
  if (!res.ok) return null;
  const data = (await res.json()) as { schedules: AdminScheduleDTO[] };
  return data.schedules;
}

export async function fetchUsers(): Promise<AdminUserDTO[] | null> {
  const res = await fetch("/api/admin/users", { cache: "no-store" });
  if (!res.ok) return null;
  const data = (await res.json()) as { users: AdminUserDTO[] };
  return data.users;
}
