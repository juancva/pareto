"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { UsersIcon } from "lucide-react";
import { useQueryStates } from "nuqs";
import { useOrganizationMembers, type MyOrganization, type OrganizationMember } from "@repo/hooks";

import {
  membersSearchParams,
  toMembersParams,
} from "@/app/(app)/portal/o/[organizationId]/organization/search-params";
import type { OrgRole } from "@repo/types/auth";
import { DataTable } from "@/components/data-table/data-table";
import { ListDetails } from "@/components/data-table/list-details";
import { SearchInput } from "@/components/data-table/search-input";
import { LoadedContent } from "@/components/loaded-content";
import { ChangeRoleDialog } from "@/components/organizations/change-role-dialog";
import { OrgRoleBadge } from "@/components/organizations/org-role-badge";
import { RemoveMemberDialog } from "@/components/organizations/remove-member-dialog";
import { RowMenu } from "@/components/row-menu";
import { PersonCell } from "@/components/person-cell";
import { Badge } from "@/components/ui/badge";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { useSearchText } from "@/lib/hooks/use-search-text";
import { managesOrganization, rolesManagedBy } from "@/lib/organizations/org-roles";

interface MembersTableProps {
  organization: MyOrganization;
  viewerId: string;
}

type DialogTarget = { action: "change-role" | "remove"; member: OrganizationMember };

export function MembersTable({ organization, viewerId }: MembersTableProps) {
  const [filters, setFilters] = useQueryStates(membersSearchParams, { history: "replace" });
  const { search, searchBoxKey, changeSearch, clearSearch } = useSearchText();
  const [target, setTarget] = useState<DialogTarget | null>(null);
  const query = useOrganizationMembers(organization.id, toMembersParams(filters, search));
  const { data, isLoading, isPlaceholderData } = query;
  const columns = useMemo(
    () => memberColumns(organization.orgRole, viewerId, setTarget),
    [organization.orgRole, viewerId],
  );
  const Dialog = target?.action === "remove" ? RemoveMemberDialog : ChangeRoleDialog;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SearchInput
        key={searchBoxKey}
        onChange={(text) => {
          changeSearch(text);
          void setFilters({ page: null });
        }}
        placeholder="Search members"
        aria-label="Search members"
        className="lg:max-w-sm"
      />
      <LoadedContent name="the members" query={query}>
        <DataTable
          columns={columns}
          data={data?.members ?? []}
          isLoading={isLoading}
          isShowingPreviousRows={isPlaceholderData}
          emptyStates={{
            filtered: {
              title: "No matching members",
              description: "Try another name or email.",
            },
            empty: {
              icon: UsersIcon,
              title: "No members yet",
              description: "People who join this organization show up here.",
            },
          }}
          hasActiveFilters={search !== ""}
          onClearFilters={clearSearch}
          pageCount={data?.totalPages ?? 0}
          totalCount={data?.total}
          pagination={{ pageIndex: filters.page - 1, pageSize: filters["page-size"] }}
          onPaginationChange={({ pageIndex, pageSize }) =>
            void setFilters({ page: pageIndex + 1, "page-size": pageSize })
          }
        />
      </LoadedContent>
      {target && (
        <Dialog
          organization={organization}
          member={data?.members.find(({ id }) => id === target.member.id) ?? target.member}
          onClose={() => setTarget(null)}
        />
      )}
    </div>
  );
}

function MemberBadges({ member }: { member: OrganizationMember }) {
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      <OrgRoleBadge orgRole={member.orgRole} />
      {!member.isActive && <Badge variant="destructive">Deactivated</Badge>}
    </span>
  );
}

function canManage(viewerRole: OrgRole, viewerId: string, { id, orgRole }: OrganizationMember) {
  const isOwnRow = id === viewerId;
  return rolesManagedBy(viewerRole).includes(orgRole) && (!isOwnRow || viewerRole === "owner");
}

export function memberColumns(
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
        <PersonCell person={original} isViewer={original.id === viewerId}>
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
      enableSorting: false,
      cell: ({ row: { original } }) => <MemberBadges member={original} />,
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
                  Remove from organization
                </DropdownMenuItem>
              </>
            )}
          </RowMenu>
        ),
    },
  ];
}
