import type { Metadata } from "next";

import { DashboardHome } from "@/components/dashboard/dashboard-home";
import { requireRole } from "@/lib/auth/guards";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "The admin home page, ready for the content of your app.",
  openGraph: {
    title: "Dashboard",
    description: "The admin home page, ready for the content of your app.",
  },
};

export default async function AdminDashboardPage() {
  await requireRole("admin");

  return <DashboardHome />;
}
