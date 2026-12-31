"use client";

import type { ReactNode } from "react";

import { LocalDateTime } from "@/components/viewer-time";
import { useIsUsable, type ExpiringInvitation } from "@/lib/hooks/use-is-usable";

interface InvitedCellProps {
  invitation: ExpiringInvitation & { email: string };
  closedText: string;
  roleBadge: ReactNode;
}

export function InvitedCell({ invitation, closedText, roleBadge }: InvitedCellProps) {
  const isUsable = useIsUsable(invitation);
  return (
    <div className="flex min-w-0 flex-col whitespace-normal">
      <span className="text-sm font-medium wrap-anywhere">{invitation.email}</span>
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
