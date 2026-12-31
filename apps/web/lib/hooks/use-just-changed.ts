import { useEffect, useState } from "react";

export function useJustChanged(value: unknown, milliseconds: number): boolean {
  const [settled, setSettled] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), milliseconds);
    return () => clearTimeout(timer);
  }, [value, milliseconds]);

  return settled !== value;
}
