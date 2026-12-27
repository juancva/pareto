"use client";

import { type RefObject, useLayoutEffect, useState } from "react";

const OVERFLOW_THRESHOLD_PX = 8;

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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ref identity is stable
  }, [enabled]);

  if (!enabled) {
    return false;
  }

  return overflow;
}
