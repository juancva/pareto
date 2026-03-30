"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CommandIcon,
  HomeIcon,
  UserIcon,
  UsersIcon,
  ScrollTextIcon,
  SettingsIcon,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { NavUser, type NavUserProps } from "@/components/nav-user";
import type { AppRole } from "@/lib/auth/types";

const mainItems = [
  { title: "Dashboard", url: "/portal/dashboard", icon: HomeIcon },
  { title: "Account", url: "/portal/account", icon: UserIcon },
];

const adminItems = [
  { title: "Users", url: "/admin/users", icon: UsersIcon },
  { title: "Audit Log", url: "/admin/audit-log", icon: ScrollTextIcon },
  { title: "App Settings", url: "/admin/settings", icon: SettingsIcon },
];

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  user: NavUserProps["user"];
  appRole: AppRole;
}

export function AppSidebar({ user, appRole, ...props }: AppSidebarProps) {
  const pathname = usePathname();
  const isAdmin = appRole === "admin";

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild className="data-[slot=sidebar-menu-button]:p-1.5!">
              <Link href="/portal/dashboard">
                <CommandIcon className="size-5!" />
                <span className="text-base font-semibold">Blueprint</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Main</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild isActive={pathname === item.url} tooltip={item.title}>
                    <Link href={item.url}>
                      <item.icon />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {isAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>Admin</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {adminItems.map((item) => (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={pathname.startsWith(item.url)}
                      tooltip={item.title}
                    >
                      <Link href={item.url}>
                        <item.icon />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
    </Sidebar>
  );
}
