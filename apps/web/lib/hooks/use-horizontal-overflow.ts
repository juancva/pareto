"use client";

import { type RefObject, useLayoutEffect, useState } from "react";

const OVERFLOW_THRESHOLD_PX = 8;

export function useHorizontalOverflow(ref: RefObject<HTMLElement | null>): boolean {
  const [overflow, setOverflow] = useState(false);

  useLayoutEffect(() => {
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
  }, [ref]);

  return overflow;
}
