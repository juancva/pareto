"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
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

export function SiteHeader() {
  const pathname = usePathname();
  const crumbs = buildCrumbs(pathname);

  return (
    <header
      aria-label="Page header"
      className="flex h-14 shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-10"
    >
      <div className="flex items-center gap-2 px-4">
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
      </div>
    </header>
  );
}
