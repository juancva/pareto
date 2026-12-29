import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useCooldown } from "@/lib/hooks/use-cooldown";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("counts the seconds down and starts again", () => {
  const { result } = renderHook(() => useCooldown(60));
  expect(result.current.remaining).toBe(60);
  act(() => vi.advanceTimersByTime(1_000));
  expect(result.current.remaining).toBe(59);
  act(() => vi.advanceTimersByTime(59_000));
  expect(result.current.remaining).toBe(0);

  act(() => result.current.start());
  expect(result.current.remaining).toBe(60);
  act(() => vi.advanceTimersByTime(10_000));
  expect(result.current.remaining).toBe(50);
});

it("is over when the person comes back to a tab whose timers slept", () => {
  const { result } = renderHook(() => useCooldown(60));
  vi.setSystemTime(Date.now() + 90_000);
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  expect(result.current.remaining).toBe(0);
});
