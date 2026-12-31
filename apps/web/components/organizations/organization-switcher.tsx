"use client";

import type { ReactNode } from "react";
import { Building2Icon, CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import type { MyOrganization } from "@repo/hooks";

import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { EagerLink } from "@/components/eager-link";
import { SidebarDropdown } from "@/components/sidebar-dropdown";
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
  return (
    <SidebarDropdown
      tooltip={current?.name ?? "Choose an organization"}
      onOpenChange={onOpenChange}
      trigger={
        <>
          <span className="sr-only">Switch organization</span>
          {current ? (
            <OrganizationSummary organization={current} />
          ) : (
            <>
              <OrganizationTile>
                <Building2Icon />
              </OrganizationTile>
              <span className="flex-1 truncate font-medium">Choose an organization</span>
            </>
          )}
          <ChevronsUpDownIcon className="ml-auto" aria-hidden="true" />
        </>
      }
    >
      <DropdownMenuContent
        align="start"
        className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
      >
        <DropdownMenuLabel className="text-muted-foreground text-xs">
          Organizations
        </DropdownMenuLabel>
        {organizations.map((organization) => (
          <DropdownMenuItem key={organization.id} asChild className="gap-3">
            <EagerLink
              href={organizationRoot(organization.publicId)}
              aria-current={organization === current ? "true" : undefined}
              onClick={onSwitch}
            >
              <OrganizationSummary organization={organization} />
              {organization === current && <CheckIcon className="ml-auto" aria-hidden="true" />}
            </EagerLink>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </SidebarDropdown>
  );
}

function OrganizationTile({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="bg-muted text-foreground flex size-8 shrink-0 items-center justify-center rounded-md border text-xs font-semibold uppercase"
    >
      {children}
    </span>
  );
}

function OrganizationSummary({
  organization: { name, orgRole },
}: {
  organization: MyOrganization;
}) {
  return (
    <>
      <OrganizationTile>{Array.from(name)[0]}</OrganizationTile>
      <span className="grid min-w-0 flex-1 text-left leading-tight">
        <span className="truncate text-sm font-medium">{name}</span>
        <span className="text-muted-foreground text-xs">{ORG_ROLE_LABEL[orgRole]}</span>
      </span>
    </>
  );
}
