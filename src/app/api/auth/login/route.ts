import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  ALL_VALID_ROLES,
  getDefaultHomeForRole,
  setSessionCookie,
} from "@/lib/auth";

const BINUS_EMAIL_REGEX = /^[^\s@]+@binus\.ac\.id$/i;

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      identifier?: unknown;
      email?: unknown;
      password?: unknown;
    } | null;

    const rawEmail =
      typeof body?.email === "string"
        ? body.email.trim()
        : typeof body?.identifier === "string"
          ? body.identifier.trim()
          : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!rawEmail || !password) {
      return NextResponse.json(
        { error: "Please enter both your @binus.ac.id email and password." },
        { status: 400 }
      );
    }

    if (!BINUS_EMAIL_REGEX.test(rawEmail)) {
      return NextResponse.json(
        { error: "Only @binus.ac.id email accounts are permitted." },
        { status: 400 }
      );
    }

    const normalizedEmail = rawEmail.toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Invalid credentials. Account not found." },
        { status: 401 }
      );
    }

    const passwordValid = await bcrypt.compare(password, user.passwordHash);
    if (!passwordValid) {
      return NextResponse.json(
        { error: "Invalid credentials. Incorrect password." },
        { status: 401 }
      );
    }

    if (!ALL_VALID_ROLES.includes(user.role)) {
      return NextResponse.json(
        { error: "Invalid user role. Access denied." },
        { status: 403 }
      );
    }

    if (!user.isVerified) {
      return NextResponse.json(
        {
          error:
            "Your account is not verified as an active BINUS student, lecturer, or staff member.",
        },
        { status: 403 }
      );
    }

    await setSessionCookie({
      id: user.id,
      campusId: user.campusId,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    });

    return NextResponse.json({
      user: {
        id: user.id,
        campusId: user.campusId,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        studentNumber: user.studentNumber,
        lecturerId: user.lecturerId,
        staffId: user.staffId,
        isVerified: user.isVerified,
      },
      redirectTo: getDefaultHomeForRole(user.role),
    });
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "An unexpected error occurred during login." },
      { status: 500 }
    );
  }
}
