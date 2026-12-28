import { cookies } from "next/headers";
import { HydrationBoundary } from "@tanstack/react-query";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PublicIdOutputProvider } from "@/components/providers/public-id-output-provider";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { ThemeSync } from "@/components/theme-sync";
import { ActivityHeartbeat } from "@/components/activity-heartbeat";
import { DeactivationGuard } from "@/components/deactivation-guard";
import { requireActiveUser } from "@/lib/auth/guards";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";
import { dehydratedProfileState } from "@/lib/auth/profile-cache";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [{ profile }, { appName, publicIdOutput }, cookieStore] = await Promise.all([
    requireActiveUser(),
    getPublicAppSettings(),
    cookies(),
  ]);

  return (
    <HydrationBoundary state={await dehydratedProfileState(profile)}>
      <PublicIdOutputProvider value={publicIdOutput}>
        <TooltipProvider>
          <DeactivationGuard>
            <ThemeSync />
            <ActivityHeartbeat />
            <SidebarProvider
              defaultOpen={cookieStore.get("sidebar_state")?.value !== "false"}
              className="h-svh !min-h-0 overflow-hidden"
            >
              <AppSidebar appName={appName} />
              <SidebarInset className="overflow-hidden">
                <SiteHeader />
                <main id="main-content" className="min-w-0 flex-1 overflow-y-auto">
                  {children}
                </main>
              </SidebarInset>
            </SidebarProvider>
          </DeactivationGuard>
        </TooltipProvider>
      </PublicIdOutputProvider>
    </HydrationBoundary>
  );
}
