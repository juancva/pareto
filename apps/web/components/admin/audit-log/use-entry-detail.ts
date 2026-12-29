import { useRef, useState } from "react";
import type { AuditLogEntry } from "@repo/hooks";

export function useEntryDetail(entriesOnPage: AuditLogEntry[] | undefined) {
  const [entry, setEntry] = useState<AuditLogEntry | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const openedRow = useRef<HTMLTableRowElement | null>(null);

  const latest = entriesOnPage?.find(({ id }) => id === entry?.id);
  if (latest && latest !== entry) setEntry(latest);

  return {
    openEntry: (opened: AuditLogEntry, row: HTMLTableRowElement) => {
      openedRow.current = row;
      setEntry(opened);
      setIsOpen(true);
    },
    sheet: {
      open: isOpen,
      onOpenChange: setIsOpen,
      entry,
      isOnPage: latest !== undefined,
      onCloseAutoFocus: (event: Event) => {
        if (!openedRow.current?.isConnected) return;
        event.preventDefault();
        openedRow.current.focus();
      },
    },
  };
}
