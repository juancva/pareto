import { requireActiveUser } from "@/lib/auth/guards";
import { SiteHeader } from "@/components/site-header";
import { TooltipProvider } from "@/components/ui/tooltip";

export default async function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireActiveUser();

  const navUser = {
    firstName: profile.first_name,
    lastName: profile.last_name,
    email: profile.email,
    avatarUrl: profile.avatar_url,
  };

  return (
    <TooltipProvider>
      <SiteHeader user={navUser} role={profile.app_role} hasSidebar={false} />
      <main id="main-content" className="min-w-0 flex-1 overflow-y-auto">
        {children}
      </main>
    </TooltipProvider>
  );
}
