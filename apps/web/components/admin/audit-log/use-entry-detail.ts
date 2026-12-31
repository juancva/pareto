import { useRef, useState } from "react";
import type { AuditLogEntry } from "@repo/hooks";

export function useEntryDetail(entriesOnPage: AuditLogEntry[] | undefined) {
  const [entry, setEntry] = useState<AuditLogEntry | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);

  const latest = entriesOnPage?.find(({ id }) => id === entry?.id);
  if (latest && latest !== entry) setEntry(latest);

  return {
    openEntry: (opened: AuditLogEntry, openedFrom: HTMLElement) => {
      opener.current = openedFrom;
      setEntry(opened);
      setIsOpen(true);
    },
    sheet: {
      open: isOpen,
      onOpenChange: setIsOpen,
      entry,
      isOnPage: latest !== undefined,
      onCloseAutoFocus: (event: Event) => {
        if (!opener.current?.isConnected) return;
        event.preventDefault();
        opener.current.focus();
      },
    },
  };
}
