"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ConfirmDialog } from "@/components/confirm-dialog";

interface Leave {
  go: () => void;
  stay?: () => void;
}

interface UnsavedChangesGuardProps {
  isDirty: boolean;
  keepsChangesAt?: (pathname: string) => boolean;
  onAsking?: (isAsking: boolean) => void;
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

function onScreen(link: HTMLAnchorElement): HTMLAnchorElement {
  if (link.isConnected) return link;
  const links = [...document.querySelectorAll<HTMLAnchorElement>("a[href]")];
  return links.findLast(({ href }) => href === link.href) ?? link;
}

export function UnsavedChangesGuard({ isDirty, ...guard }: UnsavedChangesGuardProps) {
  return isDirty && <GuardWhileDirty {...guard} />;
}

function GuardWhileDirty({
  keepsChangesAt = losesChangesAnywhere,
  onAsking,
}: Omit<UnsavedChangesGuardProps, "isDirty">) {
  const [leave, setLeave] = useState<Leave | null>(null);
  const isLeaving = useRef(false);

  useEffect(() => () => onAsking?.(false), [onAsking]);

  useEffect(() => {
    function ask(next: Leave) {
      setLeave(next);
      onAsking?.(true);
    }

    function askBeforeUnload(event: BeforeUnloadEvent) {
      if (!isLeaving.current) event.preventDefault();
    }

    function askBeforeLink(event: MouseEvent) {
      const link = linkThatLeaves(event);
      if (!link || isLeaving.current || keepsChangesAt(link.pathname)) return;
      event.preventDefault();
      event.stopPropagation();
      ask({ go: () => onScreen(link).click(), stay: () => onScreen(link).focus() });
    }

    function askBeforeHistory(event: NavigateEvent) {
      if (event.navigationType !== "traverse" || !event.cancelable || isLeaving.current) return;
      const { key, sameDocument, url } = event.destination;
      if (sameDocument && keepsChangesAt(new URL(url).pathname)) return;
      event.preventDefault();
      ask({ go: () => window.navigation.traverseTo(key) });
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
  }, [keepsChangesAt, onAsking]);

  function close() {
    flushSync(() => {
      setLeave(null);
      onAsking?.(false);
    });
  }

  if (!leave) return null;
  return (
    <ConfirmDialog
      title="Leave without saving?"
      verb="Leave"
      onClose={() => {
        close();
        leave.stay?.();
      }}
      onConfirm={() => {
        isLeaving.current = true;
        close();
        leave.go();
      }}
    >
      Your changes were not saved, and leaving loses them.
    </ConfirmDialog>
  );
}
