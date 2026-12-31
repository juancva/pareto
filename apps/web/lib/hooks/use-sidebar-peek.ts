import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";

const OPEN_DELAY_MS = 200;
const CLOSE_DELAY_MS = 500;

export interface SidebarPeek {
  isPeeking: boolean;
  panelRef: RefObject<HTMLDivElement | null>;
  onPointerEnter: (event: PointerEvent) => void;
  onPointerLeave: () => void;
  onMenuOpenChange: (isOpen: boolean) => void;
  close: () => void;
}

export function useSidebarPeek(isRail: boolean): SidebarPeek {
  const [isPeeking, setIsPeeking] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const isMenuOpen = useRef(false);
  const timer = useRef<number>(undefined);

  const settle = useCallback((shouldPeek: boolean) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => {
        const isHovered = panelRef.current?.matches(":hover") ?? false;
        if (!isMenuOpen.current && isHovered === shouldPeek) setIsPeeking(shouldPeek);
      },
      shouldPeek ? OPEN_DELAY_MS : CLOSE_DELAY_MS,
    );
  }, []);

  const close = useCallback(() => {
    window.clearTimeout(timer.current);
    setIsPeeking(false);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!isPeeking) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isMenuOpen.current) close();
    };
    window.addEventListener("keydown", closeOnEscape, { capture: true });
    return () => window.removeEventListener("keydown", closeOnEscape, { capture: true });
  }, [isPeeking, close]);

  return {
    isPeeking,
    panelRef,
    onPointerEnter: ({ pointerType, buttons }) => {
      if (isRail && pointerType === "mouse" && buttons === 0) settle(true);
    },
    onPointerLeave: () => settle(false),
    onMenuOpenChange: (isOpen) => {
      isMenuOpen.current = isOpen;
      if (!isOpen) settle(false);
    },
    close,
  };
}
