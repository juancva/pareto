"use client";

import { usePathname } from "next/navigation";
import { SidebarToggle } from "@/components/sidebar-toggle";
import { useSidebar } from "@/components/ui/sidebar";
import { NavUserMenu } from "@/components/auth/nav-user-menu";
import { AppBreadcrumbs } from "@/components/app-breadcrumbs";
import { ConnectionNotice } from "@/components/connection-notice";
import { useProfile } from "@repo/hooks";

export function SiteHeader() {
  const { data: profile } = useProfile();
  const pathname = usePathname();
  const { isMobile } = useSidebar();

  return (
    <header aria-label="Page header" className="flex h-12 shrink-0 items-center gap-2 border-b">
      <div className="flex min-w-0 flex-1 items-center gap-2 px-4">
        <SidebarToggle />
        <AppBreadcrumbs pathname={pathname} />
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <ConnectionNotice />
          {profile && isMobile && <NavUserMenu user={profile} role={profile.appRole} compact />}
        </div>
      </div>
    </header>
  );
}
