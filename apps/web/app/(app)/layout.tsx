import { HydrationBoundary } from "@tanstack/react-query";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { ThemeSync } from "@/components/theme-sync";
import { ActivityHeartbeat } from "@/components/activity-heartbeat";
import { DeactivationGuard } from "@/components/deactivation-guard";
import { requireActiveUser } from "@/lib/auth/guards";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";
import { dehydratedProfileState } from "@/lib/auth/profile-cache";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [{ profile }, { appName }] = await Promise.all([
    requireActiveUser(),
    getPublicAppSettings(),
  ]);

  return (
    <HydrationBoundary state={await dehydratedProfileState(profile)}>
      <TooltipProvider>
        <ThemeSync />
        <ActivityHeartbeat />
        <DeactivationGuard />
        <SidebarProvider className="h-svh !min-h-0 overflow-hidden">
          <AppSidebar appName={appName} />
          <SidebarInset className="overflow-hidden">
            <SiteHeader hasSidebar={true} />
            <main id="main-content" className="min-w-0 flex-1 overflow-y-auto">
              {children}
            </main>
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    </HydrationBoundary>
  );
}
