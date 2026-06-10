"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ParetoLogo } from "@/components/pareto-logo";
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { MARKETING_LOGO } from "@/lib/marketing/site-config";
import { NavUserMenu } from "@/components/auth/nav-user-menu";
import { NavUserMobile } from "@/components/auth/nav-user-mobile";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { AppBreadcrumbs } from "@/components/app-breadcrumbs";
import type { NavUserBase } from "@/components/auth/nav-user-profile";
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

interface SiteHeaderProps {
  hasSidebar: boolean;
  appName?: string;
}

interface SiteHeaderVariantProps {
  user: NavUserBase | null;
  role: AppRole | null;
}

function SiteHeaderWithSidebar({ user, role }: SiteHeaderVariantProps) {
  const pathname = usePathname();
  const { state, isMobile } = useSidebar();

  const showNavUser = user !== null && role !== null && (isMobile || state === "collapsed");

  return (
    <header
      aria-label="Page header"
      className="flex h-14 shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-10"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 px-4">
        <SidebarTrigger className="-ml-1 min-h-11 min-w-11" />
        <AppBreadcrumbs pathname={pathname} />
        {user !== null && role !== null && (
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <NotificationBell />
            {showNavUser && <NavUserSlot user={user} role={role} compact />}
          </div>
        )}
      </div>
    </header>
  );
}

function SiteHeaderStandalone({
  user,
  role,
  appName,
}: SiteHeaderVariantProps & Pick<SiteHeaderProps, "appName">) {
  return (
    <header aria-label="Page header" className="flex h-14 shrink-0 items-center gap-2 border-b">
      <div className="flex min-w-0 flex-1 items-center gap-2 px-4">
        <Link
          href={MARKETING_LOGO.url}
          className="focus-visible:ring-ring inline-flex min-h-9 min-w-0 items-center gap-2 rounded-md p-1 transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:outline-none"
        >
          <ParetoLogo className="size-5 shrink-0" />
          <span className="truncate text-base font-semibold">
            {appName?.trim() || MARKETING_LOGO.title}
          </span>
        </Link>
        {user !== null && role !== null && (
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <NotificationBell />
            <NavUserSlot user={user} role={role} compact />
          </div>
        )}
      </div>
    </header>
  );
}

/**
 * Live Query consumer (Mechanism A): the user slot derives from useProfile()
 * instead of static RSC props, so profile edits broadcast from any tab render
 * here live. While the cache is unseeded (data == null) both variants fall back
 * to their existing null render (header without user slot); the layouts seed
 * the cache server-side, so that frame is not visible in practice.
 */
export function SiteHeader({ hasSidebar, appName }: SiteHeaderProps) {
  const { data: profile } = useProfile();

  const user: NavUserBase | null = profile
    ? {
        firstName: profile.firstName,
        lastName: profile.lastName,
        email: profile.email,
        avatarUrl: profile.avatarUrl,
      }
    : null;
  const role: AppRole | null = profile?.appRole ?? null;

  if (hasSidebar) {
    return <SiteHeaderWithSidebar user={user} role={role} />;
  }
  return <SiteHeaderStandalone user={user} role={role} appName={appName} />;
}
