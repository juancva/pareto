import type { Metadata } from "next";

import { DashboardHome } from "@/components/dashboard/dashboard-home";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "The home page of your organization, ready for the content of your app.",
  openGraph: {
    title: "Dashboard",
    description: "The home page of your organization, ready for the content of your app.",
  },
};

export default function DashboardPage() {
  return <DashboardHome />;
}
