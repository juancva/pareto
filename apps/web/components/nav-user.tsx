"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PORTAL_ROUTES, ADMIN_ROUTES, AUTH_ROUTES } from "@/lib/routes";
import type { AppRole } from "@blueprint/types";
import {
  LogOutIcon,
  SunIcon,
  MoonIcon,
  MonitorIcon,
  EllipsisVerticalIcon,
  UserIcon,
  ShieldIcon,
  LayoutDashboardIcon,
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
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { UserAvatar } from "@/components/user-avatar";

export interface NavUserProps {
  user: {
    firstName: string | null;
    lastName: string | null;
    email: string;
    avatarUrl: string | null;
  };
  appRole: AppRole;
}

export function NavUser({ user, appRole }: NavUserProps) {
  const { isMobile, setOpenMobile } = useSidebar();
  const { setTheme, theme } = useTheme();
  const pathname = usePathname();

  const isOnAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const isOnPortal = pathname === "/portal" || pathname.startsWith("/portal/");
  const showAdminLink = appRole === "admin" && !isOnAdmin;
  const showPortalLink = appRole === "admin" && !isOnPortal;

  const displayName =
    user.firstName && user.lastName
      ? `${user.firstName} ${user.lastName}`
      : (user.firstName ?? user.email);

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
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
              <EllipsisVerticalIcon className="ml-auto size-4" aria-hidden="true" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? "bottom" : "right"}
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
            {(showAdminLink || showPortalLink) && (
              <>
                <DropdownMenuSeparator />
                {showAdminLink && (
                  <DropdownMenuItem asChild>
                    <Link
                      href={ADMIN_ROUTES.users}
                      onClick={() => {
                        setOpenMobile(false);
                      }}
                    >
                      <ShieldIcon aria-hidden="true" />
                      Admin Portal
                    </Link>
                  </DropdownMenuItem>
                )}
                {showPortalLink && (
                  <DropdownMenuItem asChild>
                    <Link
                      href={PORTAL_ROUTES.dashboard}
                      onClick={() => {
                        setOpenMobile(false);
                      }}
                    >
                      <LayoutDashboardIcon aria-hidden="true" />
                      Portal
                    </Link>
                  </DropdownMenuItem>
                )}
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link
                href={appRole === "admin" ? ADMIN_ROUTES.account : PORTAL_ROUTES.account}
                onClick={() => {
                  setOpenMobile(false);
                }}
              >
                <UserIcon aria-hidden="true" />
                Account
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              asChild
              className="text-popover-foreground focus:text-accent-foreground [&_svg]:text-current"
            >
              <Link
                href={AUTH_ROUTES.logout}
                onClick={() => {
                  setOpenMobile(false);
                }}
              >
                <LogOutIcon aria-hidden="true" />
                Log out
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
