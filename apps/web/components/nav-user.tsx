"use client";

import type { AppRole } from "@pareto/types";
import { EllipsisVerticalIcon } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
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
import { useNavMenuItems } from "@/lib/hooks/use-nav-menu-items";
import { NavUserDropdownItems } from "@/components/auth/nav-user-dropdown-items";

export interface NavUserProps {
  user: NavUserBase;
  appRole: AppRole;
}

export function NavUser({ user, appRole }: NavUserProps) {
  const { isMobile, setOpenMobile } = useSidebar();
  const sections = useNavMenuItems(appRole);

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
            <DropdownMenuSeparator />
            <NavUserDropdownItems sections={sections} onNavigate={() => setOpenMobile(false)} />
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
