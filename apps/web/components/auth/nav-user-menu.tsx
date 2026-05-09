"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { AppRole } from "@pareto/types";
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
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/user-avatar";

export interface NavUserMenuProps {
  user: {
    firstName: string | null;
    lastName: string | null;
    email: string;
    avatarUrl: string | null;
  };
  role: AppRole;
  className?: string;
}

export function NavUserMenu({ user, role, className }: NavUserMenuProps) {
  // null guard: usePathname() can be null during certain transition states
  const pathname = usePathname() ?? "";

  // Use segment-boundary check to avoid false positives on future routes
  // e.g. "/administrator" or "/portal-settings" should not match
  const isOnAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const isOnPortal = pathname === "/portal" || pathname.startsWith("/portal/");
  const showAdminLink = role === "admin" && !isOnAdmin;
  // Standard users can navigate to the portal; admins use Admin Portal instead
  const showPortalLink = role !== "admin" && !isOnPortal;

  const displayName =
    user.firstName && user.lastName
      ? `${user.firstName} ${user.lastName}`
      : (user.firstName ?? user.email);

  return (
    <div className={className}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="hover:bg-muted focus-visible:ring-ring inline-flex h-10 items-center justify-center gap-2 rounded-full text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none md:rounded-md md:px-2"
            aria-label={`Open user menu for ${displayName}`}
          >
            <UserAvatar
              src={user.avatarUrl}
              firstName={user.firstName ?? undefined}
              lastName={user.lastName ?? undefined}
              email={user.email}
              size="sm"
            />
            <div className="hidden min-w-0 flex-1 text-left leading-tight md:grid">
              <span className="truncate font-medium">{displayName}</span>
            </div>
            <ChevronDownIcon
              className="text-muted-foreground hidden size-4 md:block"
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
            <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
              <UserAvatar
                src={user.avatarUrl}
                firstName={user.firstName ?? undefined}
                lastName={user.lastName ?? undefined}
                email={user.email}
                size="sm"
              />
              <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{displayName}</span>
                <span className="text-muted-foreground truncate text-xs">{user.email}</span>
              </div>
            </div>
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
