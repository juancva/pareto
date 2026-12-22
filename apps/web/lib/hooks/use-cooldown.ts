"use client";

import { useEffect, useState } from "react";

export function useCooldown(seconds: number, initialSeconds = 0) {
  const [remaining, setRemaining] = useState(initialSeconds);

  useEffect(() => {
    if (remaining <= 0) return;
    const id = setTimeout(() => setRemaining((current) => current - 1), 1000);
    return () => clearTimeout(id);
  }, [remaining]);

  return { remaining, start: () => setRemaining(seconds) };
}
