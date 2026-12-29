import { cookies } from "next/headers";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { myOrganizationsQueryOptions } from "@repo/hooks";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { ThemeSync } from "@/components/theme-sync";
import { ActivityHeartbeat } from "@/components/activity-heartbeat";
import { DeactivationGuard } from "@/components/deactivation-guard";
import { requireActiveUser } from "@/lib/auth/guards";
import { getQueryClient } from "@/lib/get-query-client";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";
import { seedMyProfile } from "@/lib/auth/profile-cache";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [{ profile }, { appName }, cookieStore] = await Promise.all([
    requireActiveUser(),
    getPublicAppSettings(),
    cookies(),
  ]);
  const queryClient = getQueryClient();
  await seedMyProfile(queryClient, profile);
  await queryClient.prefetchQuery(myOrganizationsQueryOptions(await createClient()));

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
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
    </HydrationBoundary>
  );
}
