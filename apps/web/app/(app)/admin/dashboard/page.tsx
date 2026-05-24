import type { Metadata } from "next";

import { DashboardHome } from "@/components/dashboard/dashboard-home";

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

export default function AdminDashboardPage() {
  return <DashboardHome />;
}
