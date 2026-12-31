"use client";

import { usePathname } from "next/navigation";
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { NavUserMenu } from "@/components/auth/nav-user-menu";
import { AppBreadcrumbs } from "@/components/app-breadcrumbs";
import { ConnectionNotice } from "@/components/connection-notice";
import { useProfile } from "@repo/hooks";

export function SiteHeader() {
  const { data: profile } = useProfile();
  const pathname = usePathname();
  const { state, isMobile } = useSidebar();

  return (
    <header
      aria-label="Page header"
      className="flex h-14 shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-10"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 px-4">
        <SidebarTrigger className="-ml-1" />
        <AppBreadcrumbs pathname={pathname} />
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <ConnectionNotice />
          {profile && (isMobile || state === "collapsed") && (
            <NavUserMenu user={profile} role={profile.appRole} compact />
          )}
        </div>
      </div>
    </header>
  );
}
