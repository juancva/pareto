"use client";

import { useSyncExternalStore } from "react";

const MINUTE_MS = 60_000;
const READ_AGAIN_AFTER_MS = 1000;

const listeners = new Set<() => void>();
let now = 0;
let timer: ReturnType<typeof setInterval> | undefined;

function tick() {
  now = Date.now();
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    now = Date.now();
    timer = setInterval(tick, MINUTE_MS);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) clearInterval(timer);
  };
}

function readClock(): number {
  const isStopped = listeners.size === 0;
  if (isStopped && Math.abs(Date.now() - now) >= READ_AGAIN_AFTER_MS) now = Date.now();
  return now;
}

export function useMinuteClock(): number | null {
  return useSyncExternalStore(subscribe, readClock, () => null);
}
