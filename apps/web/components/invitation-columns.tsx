"use client";

import type { ReactNode } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import type { Person } from "@repo/utils";

import { ListDetails } from "@/components/data-table/list-details";
import { TimestampCell } from "@/components/data-table/timestamp-cell";
import { PersonName } from "@/components/person-cell";
import { LocalDateTime } from "@/components/viewer-time";
import { useIsUsable, type ExpiringInvitation } from "@/lib/hooks/use-is-usable";

type ListedInvitation = ExpiringInvitation &
  Pick<Person, "email"> &
  Partial<Person> & { invitedAt: string };

interface InvitationColumns<Invitation> {
  roleBadge: (invitation: Invitation) => ReactNode;
  closedText: (invitation: Invitation) => string;
  onOpen?: (invitation: Invitation) => void;
  menu: (invitation: Invitation) => ReactNode;
}

interface ExpiryProps {
  invitation: ExpiringInvitation;
  label?: string;
  closedText: string;
}

function Expiry({ invitation, label, closedText }: ExpiryProps) {
  if (!useIsUsable(invitation)) return <span>{closedText}</span>;
  return (
    <span>
      {label} <LocalDateTime iso={invitation.expiresAt} />
    </span>
  );
}

export function invitationColumns<Invitation extends ListedInvitation>({
  roleBadge,
  closedText,
  onOpen,
  menu,
}: InvitationColumns<Invitation>): ColumnDef<Invitation>[] {
  return [
    {
      id: "email",
      header: "Invitation",
      enableSorting: false,
      cell: ({ row: { original } }) => (
        <PersonName
          person={{ firstName: null, lastName: null, ...original }}
          onOpen={onOpen && (() => onOpen(original))}
        >
          <ListDetails>
            {roleBadge(original)}
            <Expiry invitation={original} label="Expires" closedText={closedText(original)} />
            <span>
              Invited <LocalDateTime iso={original.invitedAt} />
            </span>
          </ListDetails>
        </PersonName>
      ),
    },
    {
      id: "role",
      header: "Role",
      meta: { showsFrom: "table" },
      enableSorting: false,
      cell: ({ row: { original } }) => roleBadge(original),
    },
    {
      id: "expires",
      header: "Expires",
      meta: { showsFrom: "table" },
      enableSorting: false,
      cell: ({ row: { original } }) => (
        <div className="text-muted-foreground text-sm whitespace-normal">
          <Expiry invitation={original} closedText={closedText(original)} />
        </div>
      ),
    },
    {
      id: "invited",
      header: "Invited",
      meta: { showsFrom: "table" },
      enableSorting: false,
      cell: ({ row: { original } }) => <TimestampCell iso={original.invitedAt} />,
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      enableSorting: false,
      cell: ({ row: { original } }) => menu(original),
    },
  ];
}
