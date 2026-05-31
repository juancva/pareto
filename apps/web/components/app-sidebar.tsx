"use client";

import { useCallback, type ComponentProps } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HomeIcon, UsersIcon, ScrollTextIcon, SettingsIcon, UserCircleIcon } from "lucide-react";
import { ParetoLogo } from "@/components/pareto-logo";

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
  useSidebar,
} from "@/components/ui/sidebar";
import { NavUser, type NavUserProps } from "@/components/nav-user";
import type { AppRole } from "@pareto/types/auth";
import { MARKETING_LOGO } from "@/lib/marketing/site-config";
import { ADMIN_ROUTES, PORTAL_ROUTES, isUnderAdmin } from "@/lib/routes";

const adminItems = [
  { title: "Users", url: ADMIN_ROUTES.users, icon: UsersIcon },
  { title: "Audit logs", url: ADMIN_ROUTES.auditLogs, icon: ScrollTextIcon },
  { title: "App settings", url: ADMIN_ROUTES.settings, icon: SettingsIcon },
];

interface AppSidebarProps extends ComponentProps<typeof Sidebar> {
  user: NavUserProps["user"];
  appRole: AppRole;
  appName: string;
}

export function AppSidebar({ user, appRole, appName, ...props }: AppSidebarProps) {
  const pathname = usePathname();
  const onAdmin = isUnderAdmin(pathname);
  const showAdminSection = appRole === "admin" && onAdmin;
  const dashboardUrl = onAdmin ? ADMIN_ROUTES.dashboard : PORTAL_ROUTES.dashboard;
  const { setOpenMobile } = useSidebar();

  const closeMobileSidebar = useCallback(() => {
    setOpenMobile(false);
  }, [setOpenMobile]);

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild className="data-[slot=sidebar-menu-button]:p-1.5!">
              <Link href={MARKETING_LOGO.url} onClick={closeMobileSidebar}>
                <ParetoLogo className="size-5!" />
                <span className="text-base font-semibold">{appName}</span>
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
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={pathname === dashboardUrl}
                  aria-current={pathname === dashboardUrl ? "page" : undefined}
                  tooltip="Dashboard"
                >
                  <Link href={dashboardUrl} onClick={closeMobileSidebar}>
                    <HomeIcon />
                    <span>Dashboard</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={pathname.startsWith(PORTAL_ROUTES.profile)}
                  aria-current={pathname.startsWith(PORTAL_ROUTES.profile) ? "page" : undefined}
                  tooltip="Profile"
                >
                  <Link href={PORTAL_ROUTES.profile} onClick={closeMobileSidebar}>
                    <UserCircleIcon />
                    <span>Profile</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {showAdminSection && (
          <SidebarGroup>
            <SidebarGroupLabel>Admin</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {adminItems.map((item) => (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={pathname.startsWith(item.url)}
                      aria-current={pathname.startsWith(item.url) ? "page" : undefined}
                      tooltip={item.title}
                    >
                      <Link href={item.url} onClick={closeMobileSidebar}>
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
        <NavUser user={user} appRole={appRole} />
      </SidebarFooter>
    </Sidebar>
  );
}
