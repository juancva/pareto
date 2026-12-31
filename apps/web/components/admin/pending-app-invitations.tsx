"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { UserPlus } from "lucide-react";
import { useQueryStates } from "nuqs";
import { useAppInvitations, type AppInvitation } from "@repo/hooks";
import type { AppRole } from "@repo/types/auth";

import {
  appInvitationsSearchParams,
  toAppInvitationsParams,
} from "@/app/(app)/admin/users/search-params";
import { WithdrawAppInvitationDialog } from "@/components/admin/withdraw-app-invitation-dialog";
import { DataTable } from "@/components/data-table/data-table";
import { SearchInput } from "@/components/data-table/search-input";
import { LoadedContent } from "@/components/loaded-content";
import { RowMenu } from "@/components/row-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { LocalDateTime } from "@/components/viewer-time";
import { APP_ROLE_LABEL, getRoleBadgeVariant } from "@/lib/admin/utils";
import { useIsUsable } from "@/lib/hooks/use-is-usable";
import { useSearchText } from "@/lib/hooks/use-search-text";

type OnInvitation = (invitation: AppInvitation) => void;

interface PendingAppInvitationsProps {
  onInvite: () => void;
  onSendAgain: OnInvitation;
}

export function PendingAppInvitations({ onInvite, onSendAgain }: PendingAppInvitationsProps) {
  const [filters, setFilters] = useQueryStates(appInvitationsSearchParams, { history: "replace" });
  const { search, searchBoxKey, changeSearch, clearSearch } = useSearchText();
  const [withdrawing, setWithdrawing] = useState<AppInvitation | null>(null);
  const query = useAppInvitations(toAppInvitationsParams(filters, search));
  const { data, isLoading, isPlaceholderData } = query;
  const columns = useMemo(() => columnsFor(onSendAgain, setWithdrawing), [onSendAgain]);

  return (
    <>
      <div className="border-border-divider @container border-b pb-6">
        <div className="flex flex-col gap-2 @min-[28rem]:flex-row @min-[28rem]:justify-between">
          <SearchInput
            key={searchBoxKey}
            onChange={(text) => {
              changeSearch(text);
              void setFilters({ "pending-page": null });
            }}
            placeholder="Email..."
            aria-label="Search invitations"
            className="@min-[28rem]:max-w-sm"
          />
          <Button onClick={onInvite}>
            <UserPlus />
            Invite a user
          </Button>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <LoadedContent name="the invitations" query={query}>
          <DataTable
            columns={columns}
            data={data?.invitations ?? []}
            isLoading={isLoading}
            isShowingPreviousRows={isPlaceholderData}
            emptyMessage={{
              filtered: "No pending invitations match your search.",
              empty: "No pending invitations.",
            }}
            hasActiveFilters={search !== ""}
            onClearFilters={clearSearch}
            pageCount={data?.totalPages ?? 0}
            totalCount={data?.total}
            pagination={{
              pageIndex: filters["pending-page"] - 1,
              pageSize: filters["pending-page-size"],
            }}
            onPaginationChange={({ pageIndex, pageSize }) =>
              void setFilters({ "pending-page": pageIndex + 1, "pending-page-size": pageSize })
            }
          />
        </LoadedContent>
      </div>

      {withdrawing && (
        <WithdrawAppInvitationDialog
          invitation={
            data?.invitations.find(({ email }) => email === withdrawing.email) ?? withdrawing
          }
          onClose={() => setWithdrawing(null)}
        />
      )}
    </>
  );
}

function InvitedCell({ invitation }: { invitation: AppInvitation }) {
  const isUsable = useIsUsable(invitation);
  return (
    <div className="flex min-w-0 flex-col whitespace-normal sm:whitespace-nowrap">
      <span className="text-sm font-medium wrap-anywhere">{invitation.email}</span>
      <span className="text-muted-foreground text-xs">
        {isUsable ? (
          <>
            Expires <LocalDateTime iso={invitation.expiresAt} />
          </>
        ) : (
          "No longer works. Send it again."
        )}
      </span>
      <div className="pt-1 sm:hidden">
        <AppRoleBadge appRole={invitation.appRole} />
      </div>
    </div>
  );
}

function AppRoleBadge({ appRole }: { appRole: AppRole }) {
  return <Badge variant={getRoleBadgeVariant(appRole)}>{APP_ROLE_LABEL[appRole]}</Badge>;
}

function columnsFor(
  onSendAgain: OnInvitation,
  onWithdraw: OnInvitation,
): ColumnDef<AppInvitation>[] {
  return [
    {
      id: "email",
      header: "Email",
      enableSorting: false,
      cell: ({ row: { original } }) => <InvitedCell invitation={original} />,
    },
    {
      id: "role",
      header: "Role",
      meta: { hideBelowSm: true },
      enableSorting: false,
      cell: ({ row: { original } }) => <AppRoleBadge appRole={original.appRole} />,
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      enableSorting: false,
      cell: ({ row: { original } }) => (
        <RowMenu about={original.email}>
          <DropdownMenuItem onSelect={() => onSendAgain(original)}>Send again</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive" onSelect={() => onWithdraw(original)}>
            Withdraw invitation
          </DropdownMenuItem>
        </RowMenu>
      ),
    },
  ];
}
