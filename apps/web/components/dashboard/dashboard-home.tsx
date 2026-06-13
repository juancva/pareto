import { LayoutDashboard } from "lucide-react";

import { PageShell } from "@/components/page-shell";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

export function DashboardHome() {
  return (
    <PageShell
      title="Dashboard"
      description="Welcome to your portal. This is where your app content goes."
    >
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <LayoutDashboard />
          </EmptyMedia>
          <EmptyTitle>Your content goes here</EmptyTitle>
          <EmptyDescription>
            Replace this placeholder with your app&apos;s main dashboard: stats, recent activity, or
            whatever your users need first.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </PageShell>
  );
}
