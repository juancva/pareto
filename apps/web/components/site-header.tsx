"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ParetoLogo } from "@/components/pareto-logo";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { MARKETING_LOGO } from "@/lib/marketing/site-config";
import { ADMIN_BREADCRUMB_SEGMENTS } from "@/lib/routes";
import { NavUserMenu } from "@/components/auth/nav-user-menu";
import { NavUserMobile } from "@/components/auth/nav-user-mobile";
import type { NavUserBase } from "@/components/auth/nav-user-profile";
import type { AppRole } from "@pareto/types";

const ROUTE_LABELS: Record<string, string> = {
  portal: "Portal",
  dashboard: "Dashboard",
  account: "Account",
  admin: "Admin",
  [ADMIN_BREADCRUMB_SEGMENTS.users]: "Users",
  [ADMIN_BREADCRUMB_SEGMENTS.auditLogs]: "Audit logs",
  [ADMIN_BREADCRUMB_SEGMENTS.settings]: "Settings",
};

interface Crumb {
  label: string;
  href: string;
}

function buildCrumbs(pathname: string): Crumb[] {
  const segments = pathname.split("/").filter(Boolean);
  return segments.map((seg, i) => {
    const isAppAreaRoot = i === 0 && (seg === "portal" || seg === "admin");
    return {
      label: ROUTE_LABELS[seg] ?? seg,
      href: isAppAreaRoot ? MARKETING_LOGO.url : `/${segments.slice(0, i + 1).join("/")}`,
    };
  });
}

interface NavUserSlotProps {
  user: NavUserBase;
  role: AppRole;
  compact?: boolean;
}

function NavUserSlot({ user, role, compact = false }: NavUserSlotProps) {
  if (compact) {
    return (
      <div className="ml-auto flex shrink-0 items-center">
        <NavUserMenu user={user} role={role} compact />
      </div>
    );
  }
  return (
    <div className="ml-auto flex shrink-0 items-center">
      <NavUserMenu user={user} role={role} className="hidden lg:flex" />
      <NavUserMobile user={user} role={role} className="lg:hidden" />
    </div>
  );
}

interface SiteHeaderProps {
  user: NavUserBase | null;
  role: AppRole | null;
  hasSidebar: boolean;
  appName?: string;
}

function SiteHeaderWithSidebar({ user, role }: Pick<SiteHeaderProps, "user" | "role">) {
  const pathname = usePathname();
  const crumbs = buildCrumbs(pathname);
  const { state, isMobile } = useSidebar();

  const showNavUser = user !== null && role !== null && (isMobile || state === "collapsed");

  return (
    <header
      aria-label="Page header"
      className="flex h-14 shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-10"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 px-4">
        <SidebarTrigger className="-ml-1 min-h-11 min-w-11" />
        {crumbs.length > 0 && (
          <>
            <Separator
              orientation="vertical"
              className="mr-2 data-vertical:h-4 data-vertical:self-auto"
            />
            <Breadcrumb>
              <BreadcrumbList>
                {crumbs.flatMap((crumb, index) => {
                  const isLast = index === crumbs.length - 1;
                  const item = (
                    <BreadcrumbItem
                      key={crumb.href}
                      className={isLast ? undefined : "hidden md:block"}
                    >
                      {isLast ? (
                        <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                      ) : (
                        <BreadcrumbLink asChild>
                          <Link href={crumb.href}>{crumb.label}</Link>
                        </BreadcrumbLink>
                      )}
                    </BreadcrumbItem>
                  );
                  if (isLast) return [item];
                  return [
                    item,
                    <BreadcrumbSeparator key={`sep-${crumb.href}`} className="hidden md:block" />,
                  ];
                })}
              </BreadcrumbList>
            </Breadcrumb>
          </>
        )}
        {showNavUser && <NavUserSlot user={user} role={role} compact />}
      </div>
    </header>
  );
}

function SiteHeaderStandalone({
  user,
  role,
  appName,
}: Pick<SiteHeaderProps, "user" | "role" | "appName">) {
  return (
    <header
      aria-label="Page header"
      className="flex h-14 shrink-0 items-center gap-2 border-b"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 px-4">
        <Link
          href={MARKETING_LOGO.url}
          className="hover:opacity-80 focus-visible:ring-ring inline-flex min-h-9 min-w-0 items-center gap-2 rounded-md p-1 transition-opacity focus-visible:ring-2 focus-visible:outline-none"
        >
          <ParetoLogo className="size-5 shrink-0" />
          <span className="truncate text-base font-semibold">
            {appName?.trim() || MARKETING_LOGO.title}
          </span>
        </Link>
        {user !== null && role !== null && <NavUserSlot user={user} role={role} compact />}
      </div>
    </header>
  );
}

export function SiteHeader({ user, role, hasSidebar, appName }: SiteHeaderProps) {
  if (hasSidebar) {
    return <SiteHeaderWithSidebar user={user} role={role} />;
  }
  return <SiteHeaderStandalone user={user} role={role} appName={appName} />;
}
