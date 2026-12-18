import { Shell } from "@/components/shell";
import { requireAdmin } from "@/lib/session";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireAdmin();
  return <Shell user={{ name: user.name, email: user.email }}>{children}</Shell>;
}
