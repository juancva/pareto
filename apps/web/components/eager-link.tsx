"use client";

import { useState, type ComponentProps } from "react";
import Link from "next/link";

export function EagerLink({ onPointerEnter, onFocus, ...props }: ComponentProps<typeof Link>) {
  const [isLikelyNext, setIsLikelyNext] = useState(false);

  return (
    <Link
      {...props}
      prefetch={isLikelyNext || null}
      onPointerEnter={(event) => {
        setIsLikelyNext(true);
        onPointerEnter?.(event);
      }}
      onFocus={(event) => {
        setIsLikelyNext(true);
        onFocus?.(event);
      }}
    />
  );
}
