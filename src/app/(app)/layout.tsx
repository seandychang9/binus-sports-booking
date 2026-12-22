import { AppShell } from "@/components/shell/AppShell";
import { requirePageUser } from "@/lib/auth";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePageUser();
  return <AppShell user={user}>{children}</AppShell>;
}
