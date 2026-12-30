"use client";

import { useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";

type Leave = () => void;

interface UnsavedChangesGuardProps {
  isDirty: boolean;
  keepsChangesAt?: (pathname: string) => boolean;
}

const losesChangesAnywhere = () => false;

function linkThatLeaves(event: MouseEvent): HTMLAnchorElement | null {
  const isPlainClick =
    event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
  const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!isPlainClick || !(link instanceof HTMLAnchorElement)) return null;
  const staysOpen = link.target !== "" && link.target !== "_self";
  const isSamePage = link.pathname === location.pathname && link.search === location.search;
  const isWrittenText = link.closest('[contenteditable="true"]') !== null;
  return staysOpen || isSamePage || isWrittenText ? null : link;
}

export function UnsavedChangesGuard({
  isDirty,
  keepsChangesAt = losesChangesAnywhere,
}: UnsavedChangesGuardProps) {
  const [leave, setLeave] = useState<{ go: Leave } | null>(null);
  const isLeaving = useRef(false);

  useEffect(() => {
    if (!isDirty) return;

    function askBeforeUnload(event: BeforeUnloadEvent) {
      if (!isLeaving.current) event.preventDefault();
    }

    function askBeforeLink(event: MouseEvent) {
      const link = linkThatLeaves(event);
      if (!link || isLeaving.current || keepsChangesAt(link.pathname)) return;
      event.preventDefault();
      event.stopPropagation();
      setLeave({ go: () => link.click() });
    }

    function askBeforeHistory(event: NavigateEvent) {
      if (event.navigationType !== "traverse" || !event.cancelable || isLeaving.current) return;
      const { key, sameDocument, url } = event.destination;
      if (sameDocument && keepsChangesAt(new URL(url).pathname)) return;
      event.preventDefault();
      setLeave({ go: () => window.navigation.traverseTo(key) });
    }

    function askAgain() {
      isLeaving.current = false;
    }

    const history: Navigation | undefined = window.navigation;
    window.addEventListener("beforeunload", askBeforeUnload);
    window.addEventListener("click", askBeforeLink, { capture: true });
    window.addEventListener("pointerdown", askAgain, { capture: true });
    window.addEventListener("keydown", askAgain, { capture: true });
    history?.addEventListener("navigate", askBeforeHistory);
    return () => {
      window.removeEventListener("beforeunload", askBeforeUnload);
      window.removeEventListener("click", askBeforeLink, { capture: true });
      window.removeEventListener("pointerdown", askAgain, { capture: true });
      window.removeEventListener("keydown", askAgain, { capture: true });
      history?.removeEventListener("navigate", askBeforeHistory);
    };
  }, [isDirty, keepsChangesAt]);

  if (!leave) return null;
  return (
    <ConfirmDialog
      title="Leave without saving?"
      verb="Leave"
      onClose={() => setLeave(null)}
      onConfirm={() => {
        isLeaving.current = true;
        setLeave(null);
        leave.go();
      }}
    >
      Your changes were not saved, and leaving loses them.
    </ConfirmDialog>
  );
}
