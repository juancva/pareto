"use client";

import Link from "next/link";
import { PORTAL_ROUTES, ADMIN_ROUTES, AUTH_ROUTES } from "@/lib/routes";
import type { AppRole } from "@pareto/types";
import {
  LogOutIcon,
  EllipsisVerticalIcon,
  ShieldIcon,
  LayoutDashboardIcon,
  UserIcon,
} from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { NavUserBase, NavUserProfile } from "@/components/auth/nav-user-profile";
import { useNavState } from "@/lib/hooks/use-nav-state";

export interface NavUserProps {
  user: NavUserBase;
  appRole: AppRole;
}

export function NavUser({ user, appRole }: NavUserProps) {
  const { isMobile, setOpenMobile } = useSidebar();
  const { showAdminLink, showPortalLink, profileUrl } = useNavState(appRole);

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <NavUserProfile user={user} className="flex-1" />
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
              <NavUserProfile user={user} className="px-1 py-1.5" />
            </DropdownMenuLabel>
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
                href={profileUrl}
                onClick={() => {
                  setOpenMobile(false);
                }}
              >
                <UserIcon aria-hidden="true" />
                Profile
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
