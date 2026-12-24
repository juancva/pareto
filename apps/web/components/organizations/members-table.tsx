"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { useQueryStates } from "nuqs";
import { errorText } from "@repo/db/errors";
import { useOrganizationMembers, type MyOrganization, type OrganizationMember } from "@repo/hooks";

import {
  membersSearchParams,
  toMembersParams,
} from "@/app/(app)/portal/o/[organizationId]/organization/search-params";
import type { OrgRole } from "@repo/types/auth";
import { DataTable } from "@/components/data-table/data-table";
import { SearchInput } from "@/components/data-table/search-input";
import { ErrorState } from "@/components/error-state";
import { ChangeRoleDialog } from "@/components/organizations/change-role-dialog";
import { OrgRoleBadge } from "@/components/organizations/org-role-badge";
import { RemoveMemberDialog } from "@/components/organizations/remove-member-dialog";
import { RowMenu } from "@/components/row-menu";
import { PersonCell } from "@/components/person-cell";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { managesOrganization, rolesManagedBy } from "@/lib/organizations/org-roles";

interface MembersTableProps {
  organization: MyOrganization;
  viewerId: string;
}

type DialogTarget = { action: "change-role" | "remove"; member: OrganizationMember };

export function MembersTable({ organization, viewerId }: MembersTableProps) {
  const [filters, setFilters] = useQueryStates(membersSearchParams, { history: "replace" });
  const [target, setTarget] = useState<DialogTarget | null>(null);
  const { data, isLoading, error, refetch } = useOrganizationMembers(
    organization.id,
    toMembersParams(filters),
  );
  const columns = useMemo(
    () => columnsFor(organization.orgRole, viewerId, setTarget),
    [organization.orgRole, viewerId],
  );
  const Dialog = target?.action === "remove" ? RemoveMemberDialog : ChangeRoleDialog;

  if (error && !data) {
    return (
      <ErrorState
        title="Could not load the members"
        description={errorText(error)}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SearchInput
        defaultValue={filters.search}
        onChange={(search) => void setFilters({ search: search || null, page: null })}
        placeholder="Search members"
        aria-label="Search members"
      />
      <DataTable
        columns={columns}
        data={data?.members ?? []}
        isLoading={isLoading}
        emptyMessage={{ filtered: "No members match your search.", empty: "No members yet." }}
        hasActiveFilters={filters.search !== ""}
        pageCount={data?.totalPages ?? 0}
        totalCount={data?.total}
        pagination={{ pageIndex: filters.page - 1, pageSize: filters["page-size"] }}
        onPaginationChange={({ pageIndex, pageSize }) =>
          void setFilters({ page: pageIndex + 1, "page-size": pageSize })
        }
      />
      {target && (
        <Dialog
          organization={organization}
          member={target.member}
          onClose={() => setTarget(null)}
        />
      )}
    </div>
  );
}

function canManage(viewerRole: OrgRole, viewerId: string, { id, orgRole }: OrganizationMember) {
  const isOwnRow = id === viewerId;
  return rolesManagedBy(viewerRole).includes(orgRole) && (!isOwnRow || viewerRole === "owner");
}

function columnsFor(
  viewerRole: OrgRole,
  viewerId: string,
  onAction: (target: DialogTarget) => void,
): ColumnDef<OrganizationMember>[] {
  const columns: ColumnDef<OrganizationMember>[] = [
    {
      id: "member",
      header: "Member",
      enableSorting: false,
      cell: ({ row: { original } }) => (
        <PersonCell
          person={original}
          isViewer={original.id === viewerId}
          badgeBelowSm={<OrgRoleBadge orgRole={original.orgRole} />}
        />
      ),
    },
    {
      id: "role",
      header: "Role",
      meta: { hideBelowSm: true },
      enableSorting: false,
      cell: ({ row: { original } }) => <OrgRoleBadge orgRole={original.orgRole} />,
    },
  ];
  if (!managesOrganization(viewerRole)) return columns;

  return [
    ...columns,
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      enableSorting: false,
      cell: ({ row: { original: member } }) =>
        canManage(viewerRole, viewerId, member) && (
          <RowMenu about={member.email}>
            <DropdownMenuItem
              className="min-h-11"
              onSelect={() => onAction({ action: "change-role", member })}
            >
              Change role
            </DropdownMenuItem>
            {member.id !== viewerId && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive min-h-11"
                  onSelect={() => onAction({ action: "remove", member })}
                >
                  Remove from organization
                </DropdownMenuItem>
              </>
            )}
          </RowMenu>
        ),
    },
  ];
}
