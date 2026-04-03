import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { requireActiveUser } from "@/lib/auth/guards";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireActiveUser();

  const navUser = {
    firstName: profile.first_name,
    lastName: profile.last_name,
    email: profile.email,
    avatarUrl: profile.avatar_url,
  };

  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar user={navUser} appRole={profile.app_role} />
        <SidebarInset>
          <SiteHeader />
          <main id="main-content" className="min-h-0 min-w-0 flex-1">
            {children}
          </main>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
