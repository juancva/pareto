import { LayoutDashboard } from "lucide-react";

import { PageShell } from "@/components/page-shell";
import { EmptyState } from "@/components/empty-state";

export function DashboardHome() {
  return (
    <PageShell
      title="Dashboard"
      description="Welcome to your portal. This is where your app content goes."
    >
      <EmptyState
        className="border"
        icon={LayoutDashboard}
        title="Your content goes here"
        description="Replace this placeholder with your app's main dashboard: stats, recent activity, or whatever your users need first."
      />
    </PageShell>
  );
}
