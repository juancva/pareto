import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import React from "react";

import { useHorizontalOverflow } from "@/lib/hooks/use-horizontal-overflow";

describe("useHorizontalOverflow", () => {
  const roCallbacks: Array<() => void> = [];

  beforeEach(() => {
    roCallbacks.length = 0;
    global.ResizeObserver = class {
      constructor(cb: ResizeObserverCallback) {
        roCallbacks.push(() => {
          cb([], this as unknown as ResizeObserver);
        });
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    } as unknown as typeof ResizeObserver;
    vi.spyOn(window, "addEventListener").mockImplementation(() => {});
    vi.spyOn(window, "removeEventListener").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns false when disabled", () => {
    const ref = React.createRef<HTMLDivElement>();
    const { result } = renderHook(() => useHorizontalOverflow(ref, false));
    expect(result.current).toBe(false);
  });

  it("returns false when enabled but ref is null", () => {
    const ref = React.createRef<HTMLDivElement>();
    const { result } = renderHook(() => useHorizontalOverflow(ref, true));
    expect(result.current).toBe(false);
  });

  it("returns true when scrollWidth exceeds clientWidth", async () => {
    const el = document.createElement("div");
    const inner = document.createElement("table");
    el.appendChild(inner);
    Object.defineProperty(el, "clientWidth", { value: 100, configurable: true });
    Object.defineProperty(el, "scrollWidth", { value: 200, configurable: true });

    const ref = { current: el };
    const { result } = renderHook(() => useHorizontalOverflow(ref, true));

    expect(result.current).toBe(true);

    Object.defineProperty(el, "scrollWidth", { value: 100, configurable: true });
    roCallbacks.forEach((cb) => cb());
    await waitFor(() => {
      expect(result.current).toBe(false);
    });
  });

  it("returns false when overflow delta is below threshold (8px)", () => {
    const el = document.createElement("div");
    const inner = document.createElement("table");
    el.appendChild(inner);
    Object.defineProperty(el, "clientWidth", { value: 100, configurable: true });
    Object.defineProperty(el, "scrollWidth", { value: 105, configurable: true });

    const ref = { current: el };
    const { result } = renderHook(() => useHorizontalOverflow(ref, true));

    expect(result.current).toBe(false);
  });
});
