"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboardIcon, LogOutIcon, ShieldIcon, UserIcon } from "lucide-react";
import type { AppRole } from "@pareto/types";
import { cn } from "@pareto/utils";
import { NavUserBase, NavUserProfile } from "@/components/auth/nav-user-profile";
import { ACCOUNT_ROUTE, ADMIN_ROUTES, AUTH_ROUTES, PORTAL_ROUTES } from "@/lib/routes";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export interface NavUserMobileProps {
  user: NavUserBase;
  role: AppRole;
  className?: string;
}

const itemClass =
  "flex min-h-11 items-center gap-3 rounded-md px-2 text-sm font-medium hover:bg-muted focus-visible:bg-muted focus-visible:outline-none [&>svg]:size-4 [&>svg]:shrink-0";

function NavLink({
  href,
  icon: Icon,
  children,
  className,
}: {
  href: string;
  icon: React.ElementType;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link href={href} className={cn(itemClass, className)}>
      <Icon aria-hidden="true" />
      {children}
    </Link>
  );
}

export function NavUserMobile({ user, role, className }: NavUserMobileProps) {
  const pathname = usePathname() ?? "";

  const isOnAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const isOnPortal = pathname === "/portal" || pathname.startsWith("/portal/");

  const showAdminLink = role === "admin" && !isOnAdmin;
  const showPortalLink = role !== "admin" && !isOnPortal;

  return (
    <div className={className}>
      {/* User Profile */}
      <Accordion type="single" collapsible className="w-full">
        <AccordionItem value="user-menu" className="border-b-0">
          <AccordionTrigger className="hover:bg-muted min-h-11 items-center rounded-md px-2 py-2 hover:no-underline">
            <NavUserProfile user={user} size="md" className="gap-3" />
          </AccordionTrigger>

          <AccordionContent className="pt-0 pb-2 [&_a]:no-underline">
            <div className="bg-border mx-2 mt-1 mb-2 h-px" />
            <nav aria-label="Account" className="flex flex-col gap-1">
              {showAdminLink && (
                <NavLink href={ADMIN_ROUTES.users} icon={ShieldIcon}>
                  Admin Portal
                </NavLink>
              )}
              {showPortalLink && (
                <NavLink href={PORTAL_ROUTES.dashboard} icon={LayoutDashboardIcon}>
                  Portal
                </NavLink>
              )}

              {/* Optional separator if both app links and account links are present */}
              {(showAdminLink || showPortalLink) && <div className="bg-border mx-2 my-1 h-px" />}

              <NavLink href={ACCOUNT_ROUTE} icon={UserIcon}>
                Account
              </NavLink>

              <div className="bg-border mx-2 my-1 h-px" />

              <NavLink
                href={AUTH_ROUTES.logout}
                icon={LogOutIcon}
              >
                Log out
              </NavLink>
            </nav>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
