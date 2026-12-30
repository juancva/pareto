import { cookies } from "next/headers";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { myOrganizationsQueryOptions } from "@repo/hooks";

import { TooltipProvider } from "@/components/ui/tooltip";
import { AppFrame } from "@/components/app-frame";
import { ThemeSync } from "@/components/theme-sync";
import { ActivityHeartbeat } from "@/components/activity-heartbeat";
import { DeactivationGuard } from "@/components/deactivation-guard";
import { requireActiveUser } from "@/lib/auth/guards";
import { getQueryClient } from "@/lib/get-query-client";
import { brand } from "@/lib/brand";
import { seedMyProfile } from "@/lib/auth/profile-cache";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [{ profile }, cookieStore] = await Promise.all([requireActiveUser(), cookies()]);
  const queryClient = getQueryClient();
  await seedMyProfile(queryClient, profile);
  await queryClient.prefetchQuery(myOrganizationsQueryOptions(await createClient()));

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <TooltipProvider>
        <DeactivationGuard>
          <ThemeSync />
          <ActivityHeartbeat />
          <AppFrame
            appName={brand.appName}
            isSidebarOpen={cookieStore.get("sidebar_state")?.value !== "false"}
          >
            {children}
          </AppFrame>
        </DeactivationGuard>
      </TooltipProvider>
    </HydrationBoundary>
  );
}
