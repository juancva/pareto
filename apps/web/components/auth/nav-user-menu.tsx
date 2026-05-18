"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { AppRole } from "@pareto/types";
import { cn } from "@pareto/utils";
import { ACCOUNT_ROUTE, ADMIN_ROUTES, AUTH_ROUTES, PORTAL_ROUTES } from "@/lib/routes";
import {
  LayoutDashboardIcon,
  LogOutIcon,
  ShieldIcon,
  UserIcon,
  ChevronDownIcon,
} from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/user-avatar";
import { NavUserBase, NavUserProfile, getDisplayName } from "@/components/auth/nav-user-profile";

export interface NavUserMenuProps {
  user: NavUserBase;
  role: AppRole;
  className?: string;
  compact?: boolean;
}

export function NavUserMenu({ user, role, className, compact = false }: NavUserMenuProps) {
  // null guard: usePathname() can be null during certain transition states
  const pathname = usePathname() ?? "";

  // Use segment-boundary check to avoid false positives on future routes
  // e.g. "/administrator" or "/portal-settings" should not match
  const isOnAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const isOnPortal = pathname === "/portal" || pathname.startsWith("/portal/");
  const showAdminLink = role === "admin" && !isOnAdmin;
  // Standard users can navigate to the portal; admins use Admin Portal instead
  const showPortalLink = role !== "admin" && !isOnPortal;

  const displayName = getDisplayName(user);

  return (
    <div className={className}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              "hover:bg-muted focus-visible:ring-ring inline-flex h-11 items-center justify-center gap-1.5 rounded-full pr-2 pl-1 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none",
              !compact && "md:rounded-md md:px-2",
            )}
            aria-label={`Open user menu for ${displayName}`}
          >
            <UserAvatar
              src={user.avatarUrl}
              firstName={user.firstName ?? undefined}
              lastName={user.lastName ?? undefined}
              email={user.email}
              size="sm"
            />
            {!compact && (
              <div className="hidden min-w-0 flex-1 text-left leading-tight md:grid">
                <span className="truncate font-medium">{displayName}</span>
              </div>
            )}
            <ChevronDownIcon
              className={cn(
                "text-muted-foreground size-4",
                !compact && "hidden md:block",
              )}
              aria-hidden="true"
            />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
          align="end"
          sideOffset={4}
        >
          <DropdownMenuLabel className="p-0 font-normal">
            <NavUserProfile user={user} className="px-1 py-1.5" />
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {showAdminLink || showPortalLink ? (
            <DropdownMenuGroup>
              {showAdminLink ? (
                <DropdownMenuItem asChild>
                  <Link href={ADMIN_ROUTES.users}>
                    <ShieldIcon aria-hidden="true" />
                    Admin Portal
                  </Link>
                </DropdownMenuItem>
              ) : null}
              {showPortalLink ? (
                <DropdownMenuItem asChild>
                  <Link href={PORTAL_ROUTES.dashboard}>
                    <LayoutDashboardIcon aria-hidden="true" />
                    Portal
                  </Link>
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuGroup>
          ) : null}
          {showAdminLink || showPortalLink ? <DropdownMenuSeparator /> : null}
          <DropdownMenuItem asChild>
            <Link href={ACCOUNT_ROUTE}>
              <UserIcon aria-hidden="true" />
              Account
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            asChild
            className="text-popover-foreground focus:text-accent-foreground [&_svg]:text-current"
          >
            <Link href={AUTH_ROUTES.logout}>
              <LogOutIcon aria-hidden="true" />
              Log out
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
