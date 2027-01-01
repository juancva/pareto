"use client";

import type { ReactNode } from "react";
import { Building2Icon, CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import type { MyWorkspace } from "@repo/hooks";

import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { EagerLink } from "@/components/eager-link";
import { SidebarDropdown } from "@/components/sidebar-dropdown";
import { WORKSPACE_ROLE_LABEL } from "@/lib/workspaces/workspace-roles";
import { workspaceRoot } from "@/lib/routes";

interface WorkspaceSwitcherProps {
  workspaces: MyWorkspace[];
  current: MyWorkspace | undefined;
  onSwitch: () => void;
}

export function WorkspaceSwitcher({ workspaces, current, onSwitch }: WorkspaceSwitcherProps) {
  return (
    <SidebarDropdown
      tooltip={current?.name ?? "Choose a workspace"}
      trigger={
        <>
          <span className="sr-only">Switch workspace</span>
          {current ? (
            <WorkspaceSummary workspace={current} />
          ) : (
            <>
              <WorkspaceTile>
                <Building2Icon />
              </WorkspaceTile>
              <span className="flex-1 truncate font-medium">Choose a workspace</span>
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
        <DropdownMenuLabel className="text-muted-foreground text-xs">Workspaces</DropdownMenuLabel>
        {workspaces.map((workspace) => (
          <DropdownMenuItem key={workspace.id} asChild className="gap-3">
            <EagerLink
              href={workspaceRoot(workspace.publicId)}
              aria-current={workspace === current ? "true" : undefined}
              onClick={onSwitch}
            >
              <WorkspaceSummary workspace={workspace} />
              {workspace === current && <CheckIcon className="ml-auto" aria-hidden="true" />}
            </EagerLink>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </SidebarDropdown>
  );
}

function WorkspaceTile({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="bg-muted text-foreground flex size-8 shrink-0 items-center justify-center rounded-md border text-xs font-semibold uppercase"
    >
      {children}
    </span>
  );
}

function WorkspaceSummary({ workspace: { name, workspaceRole } }: { workspace: MyWorkspace }) {
  return (
    <>
      <WorkspaceTile>{Array.from(name)[0]}</WorkspaceTile>
      <span className="grid min-w-0 flex-1 text-left leading-tight">
        <span className="truncate text-sm font-medium">{name}</span>
        <span className="text-muted-foreground text-xs">{WORKSPACE_ROLE_LABEL[workspaceRole]}</span>
      </span>
    </>
  );
}
