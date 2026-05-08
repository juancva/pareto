"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboardIcon, LogOutIcon, ShieldIcon, UserIcon } from "lucide-react";
import type { AppRole } from "@pareto/types";
import { cn } from "@pareto/utils";

import { Separator } from "@/components/ui/separator";
import { UserAvatar } from "@/components/user-avatar";
import { ADMIN_ROUTES, AUTH_ROUTES, PORTAL_ROUTES } from "@/lib/routes";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export interface NavUserMobileProps {
  user: {
    firstName: string | null;
    lastName: string | null;
    email: string;
    avatarUrl: string | null;
  };
  role: AppRole;
  className?: string;
}

const itemClass =
  "flex min-h-11 items-center gap-3 rounded-md px-2 text-sm font-medium hover:bg-muted focus-visible:bg-muted focus-visible:outline-none [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground";

export function NavUserMobile({ user, role, className }: NavUserMobileProps) {
  const pathname = usePathname() ?? "";

  const isOnAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const isOnPortal = pathname === "/portal" || pathname.startsWith("/portal/");
  const showAdminLink = role === "admin" && !isOnAdmin;
  const showPortalLink = role !== "admin" && !isOnPortal;

  const displayName =
    user.firstName && user.lastName
      ? `${user.firstName} ${user.lastName}`
      : (user.firstName ?? user.email);

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {(showAdminLink || showPortalLink) && (
        <>
          <nav aria-label="Main Navigation" className="flex flex-col gap-1">
            {showAdminLink ? (
              <Link href={ADMIN_ROUTES.users} className={itemClass}>
                <ShieldIcon aria-hidden="true" />
                Admin Portal
              </Link>
            ) : null}
            {showPortalLink ? (
              <Link href={PORTAL_ROUTES.dashboard} className={itemClass}>
                <LayoutDashboardIcon aria-hidden="true" />
                Portal
              </Link>
            ) : null}
          </nav>
          <Separator />
        </>
      )}

      <Accordion type="single" collapsible className="w-full">
        <AccordionItem value="user-menu" className="border-b-0">
          <AccordionTrigger className="hover:bg-muted min-h-11 items-center rounded-md px-2 py-2 hover:no-underline">
            <div className="flex items-center gap-3 text-left">
              <UserAvatar
                src={user.avatarUrl}
                firstName={user.firstName ?? undefined}
                lastName={user.lastName ?? undefined}
                email={user.email}
                size="md"
              />
              <div className="grid min-w-0 flex-1 leading-tight">
                <span className="truncate text-sm font-medium">{displayName}</span>
                <span className="text-muted-foreground truncate text-xs">{user.email}</span>
              </div>
            </div>
          </AccordionTrigger>
          <AccordionContent className="pt-2 pb-0 [&_a]:no-underline">
            <nav aria-label="Account" className="flex flex-col gap-1">
              <Link
                href={isOnAdmin ? ADMIN_ROUTES.account : PORTAL_ROUTES.account}
                className={itemClass}
              >
                <UserIcon aria-hidden="true" />
                Account
              </Link>
              <Link
                href={AUTH_ROUTES.logout}
                className={cn(
                  itemClass,
                  "text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10 [&>svg]:text-destructive",
                )}
              >
                <LogOutIcon aria-hidden="true" />
                Log out
              </Link>
            </nav>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
