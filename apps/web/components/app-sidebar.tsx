"use client";

import { useCallback, type ComponentProps } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HomeIcon, UsersIcon, ScrollTextIcon, SettingsIcon } from "lucide-react";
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
import { NavUser } from "@/components/nav-user";
import { useProfile } from "@repo/hooks";
import { MARKETING_LOGO } from "@/lib/marketing/site-config";
import { ADMIN_ROUTES } from "@/lib/routes";
import { useNavState } from "@/lib/hooks/use-nav-state";

const adminItems = [
  { title: "Users", url: ADMIN_ROUTES.users, icon: UsersIcon },
  { title: "Audit logs", url: ADMIN_ROUTES.auditLogs, icon: ScrollTextIcon },
  { title: "App settings", url: ADMIN_ROUTES.settings, icon: SettingsIcon },
];

interface AppSidebarProps extends ComponentProps<typeof Sidebar> {
  appName: string;
}

/**
 * Live Query consumer (Mechanism A): app_role is mutable data, so the admin
 * section derives from useProfile() instead of a static RSC prop. The layout
 * seeds the cache; "standard" only covers the unseeded frame (hides admin UI,
 * the safe default).
 */
export function AppSidebar({ appName, ...props }: AppSidebarProps) {
  const pathname = usePathname();
  const { data: profile } = useProfile();
  const { isOnAdmin, dashboardUrl } = useNavState(profile?.appRole ?? "standard");
  const showAdminSection = profile?.appRole === "admin" && isOnAdmin;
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
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  );
}
