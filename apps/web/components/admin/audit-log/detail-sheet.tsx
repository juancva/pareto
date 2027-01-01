"use client";

import { useId, type ReactNode } from "react";

import { Separator } from "@/components/ui/separator";
import { AuditActor } from "@/components/admin/audit-log/audit-actor";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { auditActionLabel, entityTypeLabel } from "@/lib/audit/types";
import { formatExactDateTime } from "@repo/utils";
import { useViewerTimeZone } from "@/lib/hooks/use-viewer-time-zone";
import type { AuditLogEntry } from "@repo/hooks";

interface AuditLogDetailSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry: AuditLogEntry | null;
  isOnPage: boolean;
  onCloseAutoFocus?: (event: Event) => void;
}

export function AuditLogDetailSheet({
  open,
  onOpenChange,
  entry,
  isOnPage,
  onCloseAutoFocus,
}: AuditLogDetailSheetProps) {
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
            <EntryFacts entry={entry} isOnPage={isOnPage} />

            <Separator />

            <div className="flex flex-col gap-3">
              <h3 className="text-sm font-medium">Changes</h3>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <Snapshot label="Before" data={entry.beforeData} />
                <Snapshot label="After" data={entry.afterData} />
              </div>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

interface EntryProps {
  entry: AuditLogEntry;
  isOnPage: boolean;
}

function EntryFacts({ entry, isOnPage }: EntryProps) {
  const timeZone = useViewerTimeZone();

  return (
    <div className="flex flex-col gap-3">
      <Fact label="Action">
        <span className="min-w-0 flex-1 text-sm">{auditActionLabel(entry.action)}</span>
      </Fact>
      <Fact label="User">
        <EntryUser entry={entry} isOnPage={isOnPage} />
      </Fact>
      <Fact label="Time">
        <span className="min-w-0 flex-1 text-sm">
          {formatExactDateTime(entry.createdAt, timeZone) || "Unknown date"}
        </span>
      </Fact>
      <Fact label="Entity">
        <span className="min-w-0 flex-1 text-sm break-words">
          {entry.entityType ? entityTypeLabel(entry.entityType) : "N/A"}
          {entry.entityId && <span className="text-muted-foreground ml-1">({entry.entityId})</span>}
        </span>
      </Fact>
      {entry.organizationPublicId && entry.entityType !== "organization" && (
        <Fact label="Organization">
          <span className="min-w-0 flex-1 text-sm break-all">{entry.organizationPublicId}</span>
        </Fact>
      )}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <span className="text-muted-foreground w-20 shrink-0 pt-0.5 text-sm">{label}</span>
      {children}
    </div>
  );
}

function EntryUser({ entry, isOnPage }: EntryProps) {
  if (isOnPage || !entry.actorPublicId) return <AuditActor entry={entry} />;
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1 wrap-anywhere">
      <span className="text-sm">{entry.actorPublicId}</span>
      <span className="text-muted-foreground text-xs">
        This entry moved to another page. Open it there to see who this person is now.
      </span>
    </div>
  );
}

function Snapshot({ label, data }: { label: string; data: AuditLogEntry["beforeData"] }) {
  const labelId = useId();

  return (
    <div>
      <p id={labelId} className="text-muted-foreground mb-1 text-xs">
        {label}
      </p>
      {data ? (
        <pre
          role="region"
          aria-labelledby={labelId}
          tabIndex={0}
          className="bg-muted max-h-64 overflow-auto rounded-md p-4 text-xs"
        >
          {JSON.stringify(data, null, 2)}
        </pre>
      ) : (
        <p className="text-muted-foreground text-sm">N/A</p>
      )}
    </div>
  );
}
