import type { Metadata } from "next";

import { requireActiveUser } from "@/lib/auth/guards";
import { DashboardHome } from "@/components/dashboard/dashboard-home";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "The home page of your organization, ready for the content of your app.",
};

export default async function DashboardPage() {
  await requireActiveUser();
  return <DashboardHome />;
}
