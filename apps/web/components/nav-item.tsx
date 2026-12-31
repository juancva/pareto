import type { ComponentType } from "react";

import { EagerLink } from "@/components/eager-link";
import { SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";

export interface NavLink {
  title: string;
  url: string;
  icon: ComponentType;
}

interface NavItemProps extends NavLink {
  isActive: boolean;
  onNavigate: () => void;
}

export function NavItem({ title, url, icon: Icon, isActive, onNavigate }: NavItemProps) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={isActive}
        aria-current={isActive ? "page" : undefined}
        tooltip={title}
      >
        <EagerLink href={url} onClick={onNavigate}>
          <Icon />
          <span>{title}</span>
        </EagerLink>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
