import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api-auth";
import { lookupTeammateByNim } from "@/lib/booking-service";

export async function GET(request: Request) {
  const userOrResponse = await requireApiUser();
  if (userOrResponse instanceof NextResponse) {
    return userOrResponse;
  }

  try {
    const { searchParams } = new URL(request.url);
    const nim = searchParams.get("nim") ?? "";
    const result = await lookupTeammateByNim(nim);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Failed to lookup NIM:", error);
    return NextResponse.json(
      { error: "Unable to verify NIM." },
      { status: 500 }
    );
  }
}
