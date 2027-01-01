"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { UsersIcon } from "lucide-react";
import { useQueryStates } from "nuqs";
import { useWorkspaceMembers, type MyWorkspace, type WorkspaceMember } from "@repo/hooks";
import { personName } from "@repo/utils";

import {
  membersSearchParams,
  toMembersParams,
} from "@/app/(app)/portal/w/[workspaceId]/workspace/search-params";
import type { WorkspaceRole } from "@repo/types/auth";
import { DataTable } from "@/components/data-table/data-table";
import { ListDetails } from "@/components/data-table/list-details";
import { SearchInput } from "@/components/data-table/search-input";
import { LoadedContent } from "@/components/loaded-content";
import { ChangeRoleDialog } from "@/components/workspaces/change-role-dialog";
import { WorkspaceRoleBadge } from "@/components/workspaces/workspace-role-badge";
import { RemoveMemberDialog } from "@/components/workspaces/remove-member-dialog";
import { RowMenu } from "@/components/row-menu";
import { PersonCell } from "@/components/person-cell";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { statusLabel } from "@/lib/admin/utils";
import { REPLACE_ENTRY } from "@/lib/data-table/replace-entry";
import { MEMBERS_TOOLBAR } from "@/lib/data-table/toolbar-shapes";
import { useSearchText } from "@/lib/hooks/use-search-text";
import { managesWorkspace, rolesManagedBy } from "@/lib/workspaces/workspace-roles";

interface MembersTableProps {
  workspace: MyWorkspace;
  viewerId: string;
}

type DialogTarget = { action: "change-role" | "remove"; member: WorkspaceMember };

export function MembersTable({ workspace, viewerId }: MembersTableProps) {
  const [filters, setFilters] = useQueryStates(membersSearchParams);
  const { search, searchBoxKey, changeSearch, clearSearch } = useSearchText();
  const [target, setTarget] = useState<DialogTarget | null>(null);
  const query = useWorkspaceMembers(workspace.id, toMembersParams(filters, search));
  const { data, isLoading, isPlaceholderData } = query;
  const columns = useMemo(
    () => memberColumns(workspace.workspaceRole, viewerId, setTarget),
    [workspace.workspaceRole, viewerId],
  );
  const searchableBy = managesWorkspace(workspace.workspaceRole) ? "name or email" : "name";
  const Dialog = target?.action === "remove" ? RemoveMemberDialog : ChangeRoleDialog;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="@container">
        <div className={MEMBERS_TOOLBAR.row}>
          <SearchInput
            key={searchBoxKey}
            onChange={(text) => {
              changeSearch(text);
              void setFilters({ page: null }, REPLACE_ENTRY);
            }}
            placeholder={searchableBy === "name" ? "Name..." : "Name or email..."}
            aria-label="Search members"
            className={MEMBERS_TOOLBAR.slots.search}
          />
        </div>
      </div>
      <LoadedContent name="the members" query={query}>
        <DataTable
          columns={columns}
          data={data?.members ?? []}
          isLoading={isLoading}
          isShowingPreviousRows={isPlaceholderData}
          emptyStates={{
            filtered: {
              title: "No matching members",
              description: `Try another ${searchableBy}, or clear the search.`,
              onClear: clearSearch,
            },
            empty: {
              icon: UsersIcon,
              title: "No members yet",
              description: "People who join this workspace show up here.",
            },
          }}
          hasActiveFilters={search !== ""}
          pageCount={data?.totalPages ?? 0}
          totalCount={data?.total}
          pagination={{ pageIndex: filters.page - 1, pageSize: filters["page-size"] }}
          onPaginationChange={({ pageIndex, pageSize }, options) =>
            void setFilters({ page: pageIndex + 1, "page-size": pageSize }, options)
          }
        />
      </LoadedContent>
      {target && (
        <Dialog
          workspace={workspace}
          member={data?.members.find(({ id }) => id === target.member.id) ?? target.member}
          onClose={() => setTarget(null)}
        />
      )}
    </div>
  );
}

function MemberBadges({ member }: { member: WorkspaceMember }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <WorkspaceRoleBadge workspaceRole={member.workspaceRole} />
      {!member.isActive && <span className="text-sm">{statusLabel(false)}</span>}
    </span>
  );
}

function canManage(
  viewerRole: WorkspaceRole,
  viewerId: string,
  { id, workspaceRole }: WorkspaceMember,
) {
  const isOwnRow = id === viewerId;
  return (
    rolesManagedBy(viewerRole).includes(workspaceRole) && (!isOwnRow || viewerRole === "owner")
  );
}

export function memberColumns(
  viewerRole: WorkspaceRole,
  viewerId: string,
  onAction: (target: DialogTarget) => void,
): ColumnDef<WorkspaceMember>[] {
  const columns: ColumnDef<WorkspaceMember>[] = [
    {
      id: "member",
      header: "Member",
      cell: ({ row: { original } }) => (
        <PersonCell
          person={original}
          isViewer={original.id === viewerId}
          onOpen={
            canManage(viewerRole, viewerId, original)
              ? () => onAction({ action: "change-role", member: original })
              : undefined
          }
        >
          <ListDetails>
            <MemberBadges member={original} />
          </ListDetails>
        </PersonCell>
      ),
    },
    {
      id: "role",
      header: "Role",
      meta: { showsFrom: "table" },
      cell: ({ row: { original } }) => <MemberBadges member={original} />,
    },
  ];
  if (!managesWorkspace(viewerRole)) return columns;

  return [
    ...columns,
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row: { original: member } }) =>
        canManage(viewerRole, viewerId, member) && (
          <RowMenu about={personName(member)}>
            <DropdownMenuItem onSelect={() => onAction({ action: "change-role", member })}>
              Change role
            </DropdownMenuItem>
            {member.id !== viewerId && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive"
                  onSelect={() => onAction({ action: "remove", member })}
                >
                  Remove from workspace
                </DropdownMenuItem>
              </>
            )}
          </RowMenu>
        ),
    },
  ];
}
