"use client";

import { useMemo } from "react";
import { MailOpenIcon } from "lucide-react";
import { useQueryStates } from "nuqs";
import { useAppInvitations, type AppInvitation } from "@repo/hooks";

import {
  appInvitationsSearchParams,
  toAppInvitationsParams,
} from "@/app/(app)/admin/users/search-params";
import { AppRoleBadge } from "@/components/admin/app-role-badge";
import { InviteButton } from "@/components/admin/invite-button";
import { DataTable } from "@/components/data-table/data-table";
import { SearchInput } from "@/components/data-table/search-input";
import { invitationColumns } from "@/components/invitation-columns";
import { LoadedContent } from "@/components/loaded-content";
import { RowMenu } from "@/components/row-menu";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { WithdrawInvitationDialog } from "@/components/withdraw-invitation-dialog";
import { REPLACE_ENTRY } from "@/lib/data-table/replace-entry";
import { useWithdrawAppInvitation } from "@/lib/hooks/use-admin-users";
import { useOpenRow } from "@/lib/hooks/use-open-row";
import { useSearchText } from "@/lib/hooks/use-search-text";

type OnInvitation = (invitation: AppInvitation) => void;

interface PendingAppInvitationsProps {
  onInvite: () => void;
  onSendAgain: OnInvitation;
}

export function PendingAppInvitations({ onInvite, onSendAgain }: PendingAppInvitationsProps) {
  const [filters, setFilters] = useQueryStates(appInvitationsSearchParams);
  const { search, searchBoxKey, changeSearch, clearSearch } = useSearchText();
  const withdrawal = useWithdrawAppInvitation();
  const query = useAppInvitations(toAppInvitationsParams(filters, search));
  const { data, isLoading, isPlaceholderData } = query;
  const [withdrawing, setWithdrawing] = useOpenRow(
    withdrawal.isIdle ? data?.invitations : undefined,
  );
  const columns = useMemo(
    () => columnsFor(onSendAgain, setWithdrawing),
    [onSendAgain, setWithdrawing],
  );

  return (
    <>
      <div className="@container">
        <div className="flex flex-col gap-2 @min-[28rem]:flex-row @min-[28rem]:justify-between">
          <SearchInput
            key={searchBoxKey}
            onChange={(text) => {
              changeSearch(text);
              void setFilters({ "pending-page": null }, REPLACE_ENTRY);
            }}
            placeholder="Name or email..."
            aria-label="Search invitations"
            className="@min-[28rem]:max-w-sm"
          />
          <InviteButton onClick={onInvite} />
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <LoadedContent name="the invitations" query={query}>
          <DataTable
            columns={columns}
            data={data?.invitations ?? []}
            isLoading={isLoading}
            isShowingPreviousRows={isPlaceholderData}
            emptyStates={{
              filtered: {
                title: "No matching invitations",
                description: "Try another name or email, or clear the search.",
                onClear: clearSearch,
              },
              empty: {
                icon: MailOpenIcon,
                title: "No pending invitations",
                description: "Invitations you send stay here until they are accepted.",
                action: <InviteButton variant="outline" size="sm" onClick={onInvite} />,
              },
            }}
            hasActiveFilters={search !== ""}
            pageCount={data?.totalPages ?? 0}
            totalCount={data?.total}
            pagination={{
              pageIndex: filters["pending-page"] - 1,
              pageSize: filters["pending-page-size"],
            }}
            onPaginationChange={({ pageIndex, pageSize }, options) =>
              void setFilters(
                { "pending-page": pageIndex + 1, "pending-page-size": pageSize },
                options,
              )
            }
          />
        </LoadedContent>
      </div>

      {withdrawing && (
        <WithdrawInvitationDialog
          invitation={withdrawing}
          withdrawal={withdrawal}
          onClose={() => setWithdrawing(null)}
        />
      )}
    </>
  );
}

function columnsFor(onSendAgain: OnInvitation, onWithdraw: OnInvitation) {
  return invitationColumns<AppInvitation>({
    roleBadge: ({ appRole }) => <AppRoleBadge appRole={appRole} />,
    closedText: () => "No longer works. Send it again.",
    onOpen: onSendAgain,
    menu: (invitation) => (
      <RowMenu about={invitation.email}>
        <DropdownMenuItem onSelect={() => onSendAgain(invitation)}>Send again</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onSelect={() => onWithdraw(invitation)}>
          Withdraw invitation
        </DropdownMenuItem>
      </RowMenu>
    ),
  });
}
