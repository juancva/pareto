import { HydrationBoundary } from "@tanstack/react-query";

import { requireActiveUser } from "@/lib/auth/guards";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";
import { SiteHeader } from "@/components/site-header";
import { TooltipProvider } from "@/components/ui/tooltip";
import { dehydratedProfileState } from "@/lib/auth/profile-cache";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const [{ profile }, { appName }] = await Promise.all([
    requireActiveUser(),
    getPublicAppSettings(),
  ]);

  return (
    <HydrationBoundary state={await dehydratedProfileState(profile)}>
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
