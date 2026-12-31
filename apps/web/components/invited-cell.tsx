"use client";

import type { ReactNode } from "react";

import type { Person } from "@repo/utils";
import { PersonName } from "@/components/person-cell";
import { LocalDateTime } from "@/components/viewer-time";
import { useIsUsable, type ExpiringInvitation } from "@/lib/hooks/use-is-usable";

interface InvitedCellProps {
  invitation: ExpiringInvitation & Pick<Person, "email"> & Partial<Person>;
  closedText: string;
  roleBadge: ReactNode;
  onOpen?: () => void;
}

export function InvitedCell({ invitation, closedText, roleBadge, onOpen }: InvitedCellProps) {
  const isUsable = useIsUsable(invitation);
  return (
    <div className="flex min-w-0 flex-col whitespace-normal">
      <PersonName person={{ firstName: null, lastName: null, ...invitation }} onOpen={onOpen} />
      <span className="text-muted-foreground text-xs">
        {isUsable ? (
          <>
            Expires <LocalDateTime iso={invitation.expiresAt} />
          </>
        ) : (
          closedText
        )}
      </span>
      <div className="pt-1 sm:hidden">{roleBadge}</div>
    </div>
  );
}
