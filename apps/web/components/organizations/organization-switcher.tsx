"use client";

import Link from "next/link";
import { Building2Icon, CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import type { MyOrganization } from "@repo/hooks";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenuButton, useSidebar } from "@/components/ui/sidebar";
import { ORG_ROLE_LABEL } from "@/lib/organizations/org-roles";
import { organizationRoot } from "@/lib/routes";

interface OrganizationSwitcherProps {
  organizations: MyOrganization[];
  current: MyOrganization | undefined;
  onSwitch: () => void;
  onOpenChange: (isOpen: boolean) => void;
}

export function OrganizationSwitcher({
  organizations,
  current,
  onSwitch,
  onOpenChange,
}: OrganizationSwitcherProps) {
  const { isMobile } = useSidebar();

  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton
          size="lg"
          tooltip={isMobile ? undefined : (current?.name ?? "Choose an organization")}
        >
          <span className="sr-only">Switch organization</span>
          {current ? (
            <OrganizationSummary organization={current} />
          ) : (
            <>
              <span
                aria-hidden="true"
                className="bg-muted text-foreground flex size-8 shrink-0 items-center justify-center rounded-md border"
              >
                <Building2Icon />
              </span>
              <span className="flex-1 truncate font-medium">Choose an organization</span>
            </>
          )}
          <ChevronsUpDownIcon className="ml-auto" aria-hidden="true" />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
      >
        <DropdownMenuLabel className="text-muted-foreground text-xs">
          Organizations
        </DropdownMenuLabel>
        {organizations.map((organization) => (
          <DropdownMenuItem key={organization.id} asChild className="gap-3">
            <Link
              href={organizationRoot(organization.publicId)}
              aria-current={organization === current ? "true" : undefined}
              onClick={onSwitch}
            >
              <OrganizationSummary organization={organization} />
              {organization === current && <CheckIcon className="ml-auto" aria-hidden="true" />}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function OrganizationSummary({
  organization: { name, orgRole },
}: {
  organization: MyOrganization;
}) {
  return (
    <>
      <span
        aria-hidden="true"
        className="bg-muted text-foreground flex size-8 shrink-0 items-center justify-center rounded-md border text-xs font-semibold uppercase"
      >
        {Array.from(name)[0]}
      </span>
      <span className="grid min-w-0 flex-1 text-left leading-tight">
        <span className="truncate text-sm font-medium">{name}</span>
        <span className="text-muted-foreground text-xs">{ORG_ROLE_LABEL[orgRole]}</span>
      </span>
    </>
  );
}
