import { useCallback, useEffect, useRef, useState, type RefCallback } from "react";

const OPEN_DELAY_MS = 100;
const CLOSE_DELAY_MS = 300;

export interface SidebarPeek {
  isPeeking: boolean;
  panelRef: RefCallback<HTMLDivElement>;
  onMenuOpenChange: (isOpen: boolean) => void;
  close: () => void;
}

export function useSidebarPeek(isRail: boolean): SidebarPeek {
  const [isPeeking, setIsPeeking] = useState(false);
  const rail = useRef<HTMLDivElement>(null);
  const isMenuOpen = useRef(false);
  const timer = useRef<number>(undefined);

  const settle = useCallback((shouldPeek: boolean) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => {
        const isHovered = rail.current?.matches(":hover") ?? false;
        if (!isMenuOpen.current && isHovered === shouldPeek) setIsPeeking(shouldPeek);
      },
      shouldPeek ? OPEN_DELAY_MS : CLOSE_DELAY_MS,
    );
  }, []);

  const close = useCallback(() => {
    window.clearTimeout(timer.current);
    setIsPeeking(false);
  }, []);

  const panelRef = useCallback(
    (panel: HTMLDivElement | null) => {
      if (!panel || !isRail) return;
      const openSoon = ({ pointerType, buttons }: PointerEvent) => {
        if (pointerType === "mouse" && buttons === 0) settle(true);
      };
      const closeSoon = () => settle(false);
      rail.current = panel;
      panel.addEventListener("pointerenter", openSoon);
      panel.addEventListener("pointerleave", closeSoon);
      return () => {
        rail.current = null;
        panel.removeEventListener("pointerenter", openSoon);
        panel.removeEventListener("pointerleave", closeSoon);
        close();
      };
    },
    [isRail, settle, close],
  );

  const onMenuOpenChange = useCallback(
    (isOpen: boolean) => {
      isMenuOpen.current = isOpen;
      if (!isOpen) settle(false);
    },
    [settle],
  );

  useEffect(() => {
    if (!isPeeking) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isMenuOpen.current) close();
    };
    window.addEventListener("keydown", closeOnEscape, { capture: true });
    return () => window.removeEventListener("keydown", closeOnEscape, { capture: true });
  }, [isPeeking, close]);

  return { isPeeking, panelRef, onMenuOpenChange, close };
}
