"use client";

import { usePathname } from "next/navigation";
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { NavUserMenu } from "@/components/auth/nav-user-menu";
import { NavUserMobile } from "@/components/auth/nav-user-mobile";
import { AppBreadcrumbs } from "@/components/app-breadcrumbs";
import { profileToNavUserBase, type NavUserBase } from "@/components/auth/nav-user-profile";
import { useProfile } from "@repo/hooks";
import type { AppRole } from "@repo/types";

interface NavUserSlotProps {
  user: NavUserBase;
  role: AppRole;
  compact?: boolean;
}

function NavUserSlot({ user, role, compact = false }: NavUserSlotProps) {
  if (compact) {
    return <NavUserMenu user={user} role={role} compact />;
  }
  return (
    <>
      <NavUserMenu user={user} role={role} className="hidden lg:flex" />
      <NavUserMobile user={user} role={role} className="lg:hidden" />
    </>
  );
}

export function SiteHeader() {
  const { data: profile } = useProfile();
  const pathname = usePathname();
  const { state, isMobile } = useSidebar();

  const user: NavUserBase | null = profile ? profileToNavUserBase(profile) : null;
  const role: AppRole | null = profile?.appRole ?? null;
  const showNavUser = user !== null && role !== null && (isMobile || state === "collapsed");

  return (
    <header
      aria-label="Page header"
      className="flex h-14 shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-10"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 px-4">
        <SidebarTrigger className="-ml-1 min-h-11 min-w-11" />
        <AppBreadcrumbs pathname={pathname} />
        {showNavUser && (
          <div className="ml-auto flex shrink-0 items-center">
            <NavUserSlot user={user} role={role} compact />
          </div>
        )}
      </div>
    </header>
  );
}
