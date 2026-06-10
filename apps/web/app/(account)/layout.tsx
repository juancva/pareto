import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { profileKeys, toProfile } from "@repo/hooks";

import { requireActiveUser } from "@/lib/auth/guards";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";
import { SiteHeader } from "@/components/site-header";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createClient } from "@/lib/supabase/server";
import { getQueryClient } from "@/lib/get-query-client";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const [{ profile }, { appName }] = await Promise.all([
    requireActiveUser(),
    getPublicAppSettings(),
  ]);

  // Live Query seed (Mechanism A): same pattern as the (app) layout — SiteHeader
  // reads useProfile(), so the cache is seeded with the row the guard already fetched.
  const supabase = await createClient();
  const queryClient = getQueryClient();
  queryClient.setQueryData(profileKeys.mine(), toProfile(profile, supabase));

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <TooltipProvider>
        <div className="flex h-svh flex-col overflow-hidden">
          <SiteHeader hasSidebar={false} appName={appName} />
          <main id="main-content" className="min-w-0 flex-1 overflow-y-auto">
            {children}
          </main>
        </div>
      </TooltipProvider>
    </HydrationBoundary>
  );
}
