import type { Metadata } from "next";

import { DashboardHome } from "@/components/dashboard/dashboard-home";

export const metadata: Metadata = {
  title: "Dashboard",
  description:
    "Your home base. Manage your account, view notifications, and access your tools, integrations, and settings all in one place.",
  openGraph: {
    title: "Dashboard",
    description:
      "Your home base. Manage your account, view notifications, and access your tools, integrations, and settings all in one place.",
  },
};

export default function DashboardPage() {
  return <DashboardHome />;
}
