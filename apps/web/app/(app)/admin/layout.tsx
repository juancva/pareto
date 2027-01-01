import type { ReactNode } from "react";
import { AdminGate } from "@/components/admin/admin-gate";
import { requireRole } from "@/lib/auth/guards";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireRole("admin");
  return <AdminGate>{children}</AdminGate>;
}
