import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";
import { requireActiveUser } from "@/lib/auth/guards";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireActiveUser();
  // Brand/admin setup wizard — standard members use portal only; skip modal for them.
  const needsOnboarding = profile.app_role === "admin" && profile.onboarding_completed_at === null;

  const navUser = {
    firstName: profile.first_name,
    lastName: profile.last_name,
    email: profile.email,
    avatarUrl: profile.avatar_url,
  };

  return (
    <TooltipProvider>
      <SidebarProvider className="h-svh !min-h-0 overflow-hidden">
        <AppSidebar user={navUser} appRole={profile.app_role} />
        <SidebarInset className="overflow-hidden">
          <SiteHeader />
          <main id="main-content" className="min-w-0 flex-1 overflow-y-auto">
            {children}
          </main>
          {needsOnboarding && <OnboardingFlow open isAdmin={profile.app_role === "admin"} />}
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
