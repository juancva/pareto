"use client";

import { useId } from "react";

import { Separator } from "@/components/ui/separator";
import { UserAvatar } from "@/components/user-avatar";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { getActionVariant } from "@/lib/admin/utils";
import type { AuditLogEntry } from "@pareto/hooks";

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

const DETAIL_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  dateStyle: "full",
  timeStyle: "medium",
});

function formatDetailDate(iso: string): string {
  const date = new Date(iso);
  if (isNaN(date.getTime())) return "Unknown date";
  return DETAIL_DATE_FORMATTER.format(date);
}

/* ------------------------------------------------------------------ */
/*  Props                                                              */
/* ------------------------------------------------------------------ */

interface AuditLogDetailSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry: AuditLogEntry | null;
  /** Forwarded to SheetContent so the caller can return focus to the row that
   *  opened the sheet when it closes (a11y). */
  onCloseAutoFocus?: (event: Event) => void;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function AuditLogDetailSheet({
  open,
  onOpenChange,
  entry,
  onCloseAutoFocus,
}: AuditLogDetailSheetProps) {
  // Unique per-instance ids so aria-labelledby stays valid if the sheet is ever
  // rendered more than once (e.g. comparison view, StrictMode double-render).
  const labelId = useId();
  const beforeLabelId = `${labelId}-before`;
  const afterLabelId = `${labelId}-after`;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="!w-full overflow-y-auto sm:max-w-lg"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetHeader>
          <SheetTitle>Audit log entry</SheetTitle>
          <SheetDescription>Full details for this audit entry.</SheetDescription>
        </SheetHeader>

        <Separator />

        {entry && (
          <div className="flex flex-col gap-6 px-4 pb-4">
            {/* Summary fields */}
            <div className="flex flex-col gap-3">
              <div className="flex items-start gap-2">
                <span className="text-muted-foreground w-20 shrink-0 pt-0.5 text-sm">Action</span>
                <Badge variant={getActionVariant(entry.action)}>{entry.action}</Badge>
              </div>

              <div className="flex items-start gap-2">
                <span className="text-muted-foreground w-20 shrink-0 pt-0.5 text-sm">User</span>
                {entry.userId ? (
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <UserAvatar
                        src={entry.userAvatarUrl}
                        firstName={entry.userFirstName ?? undefined}
                        lastName={entry.userLastName ?? undefined}
                        email={entry.userEmail ?? undefined}
                        size="sm"
                        className="size-6 shrink-0"
                      />
                      <span className="truncate text-sm">
                        {[entry.userFirstName, entry.userLastName].filter(Boolean).join(" ") ||
                          "Unknown"}
                      </span>
                    </div>
                    {entry.userEmail && (
                      <span className="text-muted-foreground w-full text-xs break-all">
                        {entry.userEmail}
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="text-muted-foreground text-sm italic">System</span>
                )}
              </div>

              <div className="flex items-start gap-2">
                <span className="text-muted-foreground w-20 shrink-0 pt-0.5 text-sm">Time</span>
                <span className="min-w-0 flex-1 text-sm">{formatDetailDate(entry.createdAt)}</span>
              </div>

              <div className="flex items-start gap-2">
                <span className="text-muted-foreground w-20 shrink-0 pt-0.5 text-sm">Entity</span>
                <span className="min-w-0 flex-1 text-sm break-words">
                  {entry.entityType ?? "N/A"}
                  {entry.entityId && (
                    <span className="text-muted-foreground ml-1">({entry.entityId})</span>
                  )}
                </span>
              </div>

              {entry.ipAddress && (
                <div className="flex items-start gap-2">
                  <span className="text-muted-foreground w-20 shrink-0 pt-0.5 text-sm">IP</span>
                  <span className="min-w-0 flex-1 font-mono text-sm break-all">
                    {entry.ipAddress}
                  </span>
                </div>
              )}
            </div>

            <Separator />

            {/* Changes section */}
            {/* Fork enhancement: replace with a key-diff view for richer change visualization */}
            <div className="flex flex-col gap-3">
              <h3 className="text-sm font-medium">Changes</h3>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div>
                  <p id={beforeLabelId} className="text-muted-foreground mb-1 text-xs">
                    Before
                  </p>
                  {entry.beforeData ? (
                    <pre
                      aria-labelledby={beforeLabelId}
                      tabIndex={0}
                      className="bg-muted max-h-64 overflow-auto rounded-md p-4 text-xs"
                    >
                      {JSON.stringify(entry.beforeData, null, 2)}
                    </pre>
                  ) : (
                    <p className="text-muted-foreground text-sm">N/A</p>
                  )}
                </div>

                <div>
                  <p id={afterLabelId} className="text-muted-foreground mb-1 text-xs">
                    After
                  </p>
                  {entry.afterData ? (
                    <pre
                      aria-labelledby={afterLabelId}
                      tabIndex={0}
                      className="bg-muted max-h-64 overflow-auto rounded-md p-4 text-xs"
                    >
                      {JSON.stringify(entry.afterData, null, 2)}
                    </pre>
                  ) : (
                    <p className="text-muted-foreground text-sm">N/A</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
