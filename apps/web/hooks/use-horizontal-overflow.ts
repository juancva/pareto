"use client";

import { type RefObject, useLayoutEffect, useState } from "react";

/** Ignore sub-pixel jitter and "1px" overflow that does not read as scrollable in the UI. */
const OVERFLOW_THRESHOLD_PX = 8;

/**
 * True when the element's content overflows horizontally (native scrollbar would scroll).
 * Observes the element and its first child (e.g. <table>) for size changes.
 *
 * Web-only: relies on DOM APIs (HTMLElement, ResizeObserver, useLayoutEffect).
 * Lives in apps/web/ intentionally — not suitable for cross-platform packages/.
 */
export function useHorizontalOverflow(
  ref: RefObject<HTMLElement | null>,
  enabled: boolean,
): boolean {
  const [overflow, setOverflow] = useState(false);

  useLayoutEffect(() => {
    if (!enabled) {
      return;
    }

    const el = ref.current;
    if (!el) {
      return;
    }

    const check = () => {
      setOverflow(el.scrollWidth > el.clientWidth + OVERFLOW_THRESHOLD_PX);
    };

    const ro = new ResizeObserver(check);
    ro.observe(el);
    const inner = el.firstElementChild;
    if (inner) {
      ro.observe(inner);
    }

    check();

    return () => {
      ro.disconnect();
    };
    // ref is a stable object; we read .current inside the effect when enabled changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ref identity is stable
  }, [enabled]);

  if (!enabled) {
    return false;
  }

  return overflow;
}
