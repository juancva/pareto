import type { Metadata } from "next";

import { DashboardHome } from "@/components/dashboard/dashboard-home";

export const metadata: Metadata = {
  title: "Dashboard",
  description:
    "Your home base. Manage your account, update your profile, and access your tools, integrations, and settings in one place.",
  openGraph: {
    title: "Dashboard",
    description:
      "Your home base. Manage your account, update your profile, and access your tools, integrations, and settings in one place.",
  },
};

export default function DashboardPage() {
  return <DashboardHome />;
}
