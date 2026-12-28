"use client";

import { useCallback, type ComponentProps } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2Icon, HomeIcon, UsersIcon, ScrollTextIcon, SettingsIcon } from "lucide-react";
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
import { usePublicIdOutput } from "@/components/providers/public-id-output-provider";
import { Skeleton } from "@/components/ui/skeleton";
import { NavItem, type NavLink } from "@/components/nav-item";
import { NavUser } from "@/components/nav-user";
import { OrganizationSwitcher } from "@/components/organizations/organization-switcher";
import { useProfile } from "@repo/hooks";
import { MARKETING_LOGO } from "@/lib/marketing/site-config";
import { ADMIN_ROUTES, organizationPageOf, organizationRoot } from "@/lib/routes";
import { useNavState } from "@/lib/hooks/use-nav-state";
import { useOpenOrganization } from "@/lib/hooks/use-open-organization";

const adminItems: NavLink[] = [
  { title: "Users", url: ADMIN_ROUTES.users, icon: UsersIcon },
  { title: "Audit logs", url: ADMIN_ROUTES.auditLogs, icon: ScrollTextIcon },
  { title: "App settings", url: ADMIN_ROUTES.settings, icon: SettingsIcon },
];

interface AppSidebarProps extends ComponentProps<typeof Sidebar> {
  appName: string;
}

export function AppSidebar({ appName, ...props }: AppSidebarProps) {
  const pathname = usePathname();
  const { data: profile } = useProfile();
  const { isOnAdmin, dashboardUrl } = useNavState(profile?.appRole ?? "standard");
  const showAdminSection = profile?.appRole === "admin" && isOnAdmin;
  const { setOpenMobile } = useSidebar();
  const { current } = useOpenOrganization();
  const output = usePublicIdOutput();
  const mainItems = [
    {
      title: "Dashboard",
      url: current ? organizationRoot(current, output) : dashboardUrl,
      isActive: pathname === dashboardUrl,
      icon: HomeIcon,
    },
  ];
  if (current) {
    mainItems.push({
      title: "Organization",
      url: organizationPageOf(organizationRoot(current, output)),
      isActive: pathname === organizationPageOf(dashboardUrl),
      icon: Building2Icon,
    });
  }

  const closeMobileSidebar = useCallback(() => {
    setOpenMobile(false);
  }, [setOpenMobile]);

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarTop appName={appName} onNavigate={closeMobileSidebar} />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Main</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainItems.map((item) => (
                <NavItem key={item.title} {...item} onNavigate={closeMobileSidebar} />
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {showAdminSection && (
          <SidebarGroup>
            <SidebarGroupLabel>Admin</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {adminItems.map((item) => (
                  <NavItem
                    key={item.title}
                    {...item}
                    isActive={pathname.startsWith(item.url)}
                    onNavigate={closeMobileSidebar}
                  />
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

function SidebarTop({ appName, onNavigate }: { appName: string; onNavigate: () => void }) {
  const { organizations, current, isLoading } = useOpenOrganization();
  if (isLoading) return <Skeleton className="h-12 w-full" />;
  if (organizations.length > 0) {
    return (
      <OrganizationSwitcher organizations={organizations} current={current} onSwitch={onNavigate} />
    );
  }

  return (
    <SidebarMenuButton asChild className="data-[slot=sidebar-menu-button]:p-1.5!">
      <Link href={MARKETING_LOGO.url} onClick={onNavigate}>
        <ParetoLogo className="size-5!" />
        <span className="text-base font-semibold">{appName}</span>
      </Link>
    </SidebarMenuButton>
  );
}
