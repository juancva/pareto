"use client";

import { useCallback, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2Icon,
  HomeIcon,
  MailIcon,
  ScrollTextIcon,
  SettingsIcon,
  UsersIcon,
} from "lucide-react";
import { AppLogo } from "@/components/app-logo";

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
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { NavItem, type NavLink } from "@/components/nav-item";
import { NavUser } from "@/components/nav-user";
import { OrganizationSwitcher } from "@/components/organizations/organization-switcher";
import { useProfile } from "@repo/hooks";
import { cn } from "@repo/utils";
import { brand } from "@/lib/brand";
import { ADMIN_ROUTES, organizationPageOf, organizationRoot } from "@/lib/routes";
import { useNavState } from "@/lib/hooks/use-nav-state";
import type { SidebarPeek } from "@/lib/hooks/use-sidebar-peek";
import { useOpenOrganization } from "@/lib/hooks/use-open-organization";

const adminItems: NavLink[] = [
  { title: "Users", url: ADMIN_ROUTES.users, icon: UsersIcon },
  { title: "Audit logs", url: ADMIN_ROUTES.auditLogs, icon: ScrollTextIcon },
  { title: "Emails", url: ADMIN_ROUTES.emails, icon: MailIcon },
  { title: "App settings", url: ADMIN_ROUTES.settings, icon: SettingsIcon },
];

export function AppSidebar({ peek }: { peek: SidebarPeek }) {
  const pathname = usePathname();
  const { data: profile } = useProfile();
  const { isOnAdmin, dashboardUrl } = useNavState(profile?.appRole ?? "standard");
  const showAdminSection = profile?.appRole === "admin" && isOnAdmin;
  const { setOpenMobile } = useSidebar();
  const { current } = useOpenOrganization();
  const mainItems = [
    {
      title: "Dashboard",
      url: current ? organizationRoot(current.publicId) : dashboardUrl,
      isActive: pathname === dashboardUrl,
      icon: HomeIcon,
    },
  ];
  if (current) {
    mainItems.push({
      title: "Organization",
      url: organizationPageOf(organizationRoot(current.publicId)),
      isActive: pathname === organizationPageOf(dashboardUrl),
      icon: Building2Icon,
    });
  }

  const { close: closePeek } = peek;
  const closeAfterNavigating = useCallback(() => {
    setOpenMobile(false);
    closePeek();
  }, [setOpenMobile, closePeek]);

  return (
    <Sidebar
      ref={peek.panelRef}
      collapsible="icon"
      className={cn("z-30", peek.isPeeking && "shadow-xl")}
    >
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarTop
              onNavigate={closeAfterNavigating}
              onMenuOpenChange={peek.onMenuOpenChange}
            />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavSection label="Main">
          {mainItems.map((item) => (
            <NavItem key={item.title} {...item} onNavigate={closeAfterNavigating} />
          ))}
        </NavSection>
        {showAdminSection && (
          <NavSection label="Admin">
            {adminItems.map((item) => (
              <NavItem
                key={item.title}
                {...item}
                isActive={pathname.startsWith(item.url)}
                onNavigate={closeAfterNavigating}
              />
            ))}
          </NavSection>
        )}
      </SidebarContent>
      <SidebarFooter>
        <NavUser onNavigate={closeAfterNavigating} onMenuOpenChange={peek.onMenuOpenChange} />
      </SidebarFooter>
    </Sidebar>
  );
}

function NavSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <SidebarGroup>
      <SidebarGroupLabel className="duration-100 ease-out group-data-[collapsible=icon]:mt-0">
        {label}
      </SidebarGroupLabel>
      <SidebarSeparator className="absolute top-6 left-4 mx-0 w-4! opacity-0 group-data-[collapsible=icon]:opacity-100" />
      <SidebarGroupContent>
        <SidebarMenu>{children}</SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

interface SidebarTopProps {
  onNavigate: () => void;
  onMenuOpenChange: (isOpen: boolean) => void;
}

function SidebarTop({ onNavigate, onMenuOpenChange }: SidebarTopProps) {
  const { isMobile } = useSidebar();
  const { organizations, current, isLoading } = useOpenOrganization();
  if (isLoading) return <Skeleton className="h-12 w-full md:h-8" />;
  if (organizations.length > 0) {
    return (
      <OrganizationSwitcher
        organizations={organizations}
        current={current}
        onSwitch={onNavigate}
        onOpenChange={onMenuOpenChange}
      />
    );
  }

  return (
    <SidebarMenuButton
      asChild
      tooltip={isMobile ? undefined : brand.appName}
      className="data-[slot=sidebar-menu-button]:p-1.5!"
    >
      <Link href="/" onClick={onNavigate}>
        <AppLogo className="size-5!" />
        <span className="text-base font-semibold">{brand.appName}</span>
      </Link>
    </SidebarMenuButton>
  );
}
