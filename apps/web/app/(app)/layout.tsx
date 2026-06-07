import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { ThemeSync } from "@/components/theme-sync";
import { ActivityHeartbeat } from "@/components/activity-heartbeat";
import { DeactivationGuard } from "@/components/deactivation-guard";
import { requireActiveUser } from "@/lib/auth/guards";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [{ profile }, { appName }] = await Promise.all([
    requireActiveUser(),
    getPublicAppSettings(),
  ]);

  const navUser = {
    firstName: profile.first_name,
    lastName: profile.last_name,
    email: profile.email,
    avatarUrl: profile.avatar_url,
  };

  return (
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
  );
}
