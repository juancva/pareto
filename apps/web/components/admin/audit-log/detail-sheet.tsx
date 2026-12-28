"use client";

import { useId, type ReactNode } from "react";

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
import { usePublicIdOutput } from "@/components/providers/public-id-output-provider";
import { describeAuditActor } from "@/lib/admin/utils";
import { formatExactDateTime } from "@repo/utils";
import { useViewerTimeZone } from "@/lib/hooks/use-viewer-time-zone";
import type { AuditLogEntry } from "@repo/hooks";

interface AuditLogDetailSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry: AuditLogEntry | null;
  onCloseAutoFocus?: (event: Event) => void;
}

export function AuditLogDetailSheet({
  open,
  onOpenChange,
  entry,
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
            <EntryFacts entry={entry} />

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

function EntryFacts({ entry }: { entry: AuditLogEntry }) {
  const timeZone = useViewerTimeZone();

  return (
    <div className="flex flex-col gap-3">
      <Fact label="Action">
        <Badge variant="secondary">{entry.action}</Badge>
      </Fact>
      <Fact label="User">
        <EntryUser entry={entry} />
      </Fact>
      <Fact label="Time">
        <span className="min-w-0 flex-1 text-sm">
          {formatExactDateTime(entry.createdAt, timeZone) || "Unknown date"}
        </span>
      </Fact>
      <Fact label="Entity">
        <span className="min-w-0 flex-1 text-sm break-words">
          {entry.entityType ?? "N/A"}
          {entry.entityId && <span className="text-muted-foreground ml-1">({entry.entityId})</span>}
        </span>
      </Fact>
      {entry.ipAddress && (
        <Fact label="IP">
          <span className="min-w-0 flex-1 font-mono text-sm break-all">{entry.ipAddress}</span>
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

function EntryUser({ entry }: { entry: AuditLogEntry }) {
  const output = usePublicIdOutput();
  if (!entry.userId) {
    return <span className="text-muted-foreground text-sm italic">System</span>;
  }
  const { name, detail } = describeAuditActor(entry, output);

  return (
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
        <span className="truncate text-sm">{name}</span>
      </div>
      <span className="text-muted-foreground w-full text-xs break-all">{detail}</span>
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
