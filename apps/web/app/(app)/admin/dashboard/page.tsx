import type { Metadata } from "next";

import { DashboardHome } from "@/components/dashboard/dashboard-home";
import { requireRole } from "@/lib/auth/guards";

export const metadata: Metadata = {
  title: "Dashboard",
  description:
    "Admin overview: manage users, review audit logs, configure app settings, and monitor platform health metrics at a glance.",
  openGraph: {
    title: "Dashboard",
    description:
      "Admin overview: manage users, review audit logs, configure app settings, and monitor platform health metrics at a glance.",
  },
};

export default async function AdminDashboardPage() {
  await requireRole("admin");

  return <DashboardHome />;
}
