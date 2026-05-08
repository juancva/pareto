"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { AppRole } from "@pareto/types";
import { ADMIN_ROUTES, AUTH_ROUTES, PORTAL_ROUTES } from "@/lib/routes";
import {
  LayoutDashboardIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  ShieldIcon,
  SunIcon,
  UserIcon,
} from "lucide-react";
import { useTheme } from "next-themes";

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
  const { setTheme, theme } = useTheme();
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
            className="focus-visible:ring-ring inline-flex min-h-11 min-w-11 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
            aria-label={`Open user menu for ${displayName}`}
          >
            <UserAvatar
              src={user.avatarUrl}
              firstName={user.firstName ?? undefined}
              lastName={user.lastName ?? undefined}
              email={user.email}
              size="sm"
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
          <DropdownMenuGroup>
            <DropdownMenuLabel>Theme</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={setTheme}>
              <DropdownMenuRadioItem value="light">
                <SunIcon aria-hidden="true" />
                Light
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark">
                <MoonIcon aria-hidden="true" />
                Dark
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="system">
                <MonitorIcon aria-hidden="true" />
                System
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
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
            <Link href={role === "admin" ? ADMIN_ROUTES.account : PORTAL_ROUTES.account}>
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
