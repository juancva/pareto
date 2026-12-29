"use client";

import { useEffect, useState } from "react";

export function useCooldown(seconds: number) {
  const [endsAt, setEndsAt] = useState(() => Date.now() + seconds * 1000);
  const [now, setNow] = useState(() => Date.now());
  const remaining = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const isRunning = remaining > 0;

  useEffect(() => {
    if (!isRunning) return;
    const readClock = () => setNow(Date.now());
    const id = setInterval(readClock, 1000);
    document.addEventListener("visibilitychange", readClock);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", readClock);
    };
  }, [isRunning]);

  const start = () => {
    const startedAt = Date.now();
    setNow(startedAt);
    setEndsAt(startedAt + seconds * 1000);
  };

  return { remaining, start };
}
