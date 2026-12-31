import { useEffect, useState } from "react";

export function useJustChanged(value: unknown, milliseconds: number): boolean {
  const [latest, setLatest] = useState(value);
  const [isRecent, setIsRecent] = useState(false);
  if (latest !== value) {
    setLatest(value);
    setIsRecent(true);
  }

  useEffect(() => {
    if (!isRecent) return;
    const timer = setTimeout(() => setIsRecent(false), milliseconds);
    return () => clearTimeout(timer);
  }, [value, isRecent, milliseconds]);

  return isRecent;
}
