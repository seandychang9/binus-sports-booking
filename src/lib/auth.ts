import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const SESSION_COOKIE_NAME = "binus_booking_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export const ADMIN_ROLES: readonly UserRole[] = ["ADMIN", "FACILITY_MANAGER"];
export const REGULAR_USER_ROLES: readonly UserRole[] = ["STUDENT", "LECTURER", "STAFF"];
export const ALL_VALID_ROLES: readonly UserRole[] = [...REGULAR_USER_ROLES, ...ADMIN_ROLES];

export interface SessionPayload {
  userId: string;
  campusId: string;
  email: string;
  fullName: string;
  role: UserRole;
  exp: number;
}

export interface AuthenticatedUser {
  id: string;
  campusId: string;
  email: string;
  fullName: string;
  role: UserRole;
  studentNumber: string | null;
  lecturerId: string | null;
  staffId: string | null;
  isVerified: boolean;
}

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 16) {
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be configured in production.");
  }
  return "binus-malang-sports-booking-local-dev-secret";
}

function encodeBase64Url(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function decodeBase64Url(input: string): string {
  return Buffer.from(input, "base64url").toString("utf8");
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(encodedPayload)
    .digest("base64url");
}

export function isAdminRole(role: UserRole): boolean {
  return ADMIN_ROLES.includes(role);
}

export function getDefaultHomeForRole(role: UserRole): string {
  return isAdminRole(role) ? "/admin" : "/home";
}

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

export function createSessionToken(user: {
  id: string;
  campusId: string;
  email: string;
  fullName: string;
  role: UserRole;
}): string {
  const payload: SessionPayload = {
    userId: user.id,
    campusId: user.campusId,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  };
  const encoded = encodeBase64Url(JSON.stringify(payload));
  const signature = signPayload(encoded);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = signPayload(encodedPayload);
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(decodeBase64Url(encodedPayload)) as SessionPayload;
    if (
      !parsed.userId ||
      !parsed.role ||
      !ALL_VALID_ROLES.includes(parsed.role) ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function setSessionCookie(user: {
  id: string;
  campusId: string;
  email: string;
  fullName: string;
  role: UserRole;
}): Promise<void> {
  const token = createSessionToken(user);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const session = await getSession();
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      campusId: true,
      email: true,
      fullName: true,
      role: true,
      studentNumber: true,
      lecturerId: true,
      staffId: true,
      isVerified: true,
    },
  });

  if (!user || !user.isVerified || !ALL_VALID_ROLES.includes(user.role)) {
    return null;
  }

  return user;
}

export async function requirePageUser(): Promise<AuthenticatedUser> {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?session=invalid");
  }
  return user;
}

export async function requirePageAdmin(): Promise<AuthenticatedUser> {
  const user = await requirePageUser();
  if (!isAdminRole(user.role)) {
    redirect("/schedule");
  }
  return user;
}
