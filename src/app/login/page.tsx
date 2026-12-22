import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoginClient } from "@/components/LoginClient";
import { getCurrentUser, getDefaultHomeForRole } from "@/lib/auth";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(getDefaultHomeForRole(user.role));
  }
  return (
    <Suspense>
      <LoginClient />
    </Suspense>
  );
}
