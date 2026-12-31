"use client";

import { useProfile } from "@repo/hooks";
import { personName } from "@repo/utils";
import { EllipsisVerticalIcon } from "lucide-react";

import {
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { AS_HIGH_AS_IN_THE_RAIL, SidebarDropdown } from "@/components/sidebar-dropdown";
import { NavUserProfile } from "@/components/auth/nav-user-profile";
import { useNavMenuItems } from "@/lib/hooks/use-nav-menu-items";
import { NavUserDropdownItems } from "@/components/auth/nav-user-dropdown-items";

interface NavUserProps {
  onNavigate: () => void;
  onMenuOpenChange: (isOpen: boolean) => void;
}

export function NavUser({ onNavigate, onMenuOpenChange }: NavUserProps) {
  const { isMobile } = useSidebar();
  const { data: profile } = useProfile();
  const sections = useNavMenuItems(profile?.appRole ?? "standard");

  if (!profile) {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            size="lg"
            disabled
            aria-hidden="true"
            className={AS_HIGH_AS_IN_THE_RAIL}
          >
            <Skeleton className="size-8 rounded-full" />
            <div className="grid flex-1 gap-1">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-32" />
            </div>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarDropdown
          tooltip={personName(profile)}
          onOpenChange={onMenuOpenChange}
          trigger={
            <>
              <NavUserProfile user={profile} className="flex-1" />
              <EllipsisVerticalIcon className="ml-auto size-4" aria-hidden="true" />
            </>
          }
        >
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <NavUserProfile user={profile} className="px-1 py-1.5" />
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <NavUserDropdownItems sections={sections} onNavigate={onNavigate} />
          </DropdownMenuContent>
        </SidebarDropdown>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
