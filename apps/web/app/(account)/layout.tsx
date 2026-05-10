import { requireActiveUser } from "@/lib/auth/guards";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";
import { SiteHeader } from "@/components/site-header";
import { TooltipProvider } from "@/components/ui/tooltip";

export default async function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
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
      <div className="flex h-svh flex-col overflow-hidden">
        <SiteHeader
          user={navUser}
          role={profile.app_role}
          hasSidebar={false}
          appName={appName}
        />
        <main id="main-content" className="min-w-0 flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </TooltipProvider>
  );
}
