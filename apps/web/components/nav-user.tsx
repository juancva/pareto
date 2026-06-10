"use client";

import { useProfile } from "@repo/hooks";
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
import { Skeleton } from "@/components/ui/skeleton";
import { NavUserProfile } from "@/components/auth/nav-user-profile";
import { useNavMenuItems } from "@/lib/hooks/use-nav-menu-items";
import { NavUserDropdownItems } from "@/components/auth/nav-user-dropdown-items";

/**
 * Live Query consumer (Mechanism A): reads the canonical useProfile() hook so
 * name/avatar/role updates broadcast from any tab render here without refresh.
 * The (app) layout seeds the cache server-side, so `data` is present on first
 * paint; the skeleton branch only covers the unseeded edge (e.g. cache reset).
 */
export function NavUser() {
  const { isMobile, setOpenMobile } = useSidebar();
  const { data: profile } = useProfile();
  // "standard" only feeds menu-item URL resolution during the unseeded frame,
  // which the guard below never renders.
  const sections = useNavMenuItems(profile?.appRole ?? "standard");

  if (!profile) {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton size="lg" disabled aria-hidden="true">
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

  const user = {
    firstName: profile.firstName,
    lastName: profile.lastName,
    email: profile.email,
    avatarUrl: profile.avatarUrl,
  };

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
