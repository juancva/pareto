import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { profileKeys, toProfile } from "@repo/hooks";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { ThemeSync } from "@/components/theme-sync";
import { ActivityHeartbeat } from "@/components/activity-heartbeat";
import { DeactivationGuard } from "@/components/deactivation-guard";
import { requireActiveUser } from "@/lib/auth/guards";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";
import { createClient } from "@/lib/supabase/server";
import { getQueryClient } from "@/lib/get-query-client";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [{ profile }, { appName }] = await Promise.all([
    requireActiveUser(),
    getPublicAppSettings(),
  ]);

  // Live Query seed (Mechanism A): reuse the row requireActiveUser already fetched
  // to populate the cache slot useProfile() reads — zero extra fetch. The client is
  // only needed by toProfile to derive the public avatar URL.
  const supabase = await createClient();
  const queryClient = getQueryClient();
  queryClient.setQueryData(profileKeys.mine(), toProfile(profile, supabase));

  const navUser = {
    firstName: profile.first_name,
    lastName: profile.last_name,
    email: profile.email,
    avatarUrl: profile.avatar_url,
  };

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <TooltipProvider>
        <ThemeSync />
        <ActivityHeartbeat />
        <DeactivationGuard />
        <SidebarProvider className="h-svh !min-h-0 overflow-hidden">
          <AppSidebar user={navUser} appRole={profile.app_role} appName={appName} />
          <SidebarInset className="overflow-hidden">
            <SiteHeader user={navUser} role={profile.app_role} hasSidebar={true} />
            <main id="main-content" className="min-w-0 flex-1 overflow-y-auto">
              {children}
            </main>
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    </HydrationBoundary>
  );
}
