import { NextResponse } from "next/server";
import {
  getCurrentUser,
  isAdminRole,
  type AuthenticatedUser,
} from "@/lib/auth";

export async function requireApiUser(): Promise<AuthenticatedUser | NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required or account is not verified." },
      { status: 401 }
    );
  }
  return user;
}

export async function requireApiAdmin(): Promise<AuthenticatedUser | NextResponse> {
  const userOrResponse = await requireApiUser();
  if (userOrResponse instanceof NextResponse) {
    return userOrResponse;
  }
  if (!isAdminRole(userOrResponse.role)) {
    return NextResponse.json(
      { error: "Access denied. Administrator or Facility Manager role required." },
      { status: 403 }
    );
  }
  return userOrResponse;
}
