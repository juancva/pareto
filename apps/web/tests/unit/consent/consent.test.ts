// @vitest-environment jsdom
/**
 * Unit tests for lib/consent/index.ts
 * P1 — consent gating controls observability initialization for GDPR/CCPA compliance.
 * A broken consent gate means analytics fire before user consent.
 *
 * getConsentStatus: reads from localStorage, returns null for unknown values.
 * setConsentStatus: persists to localStorage, returns false on failure.
 * subscribeToConsentChanges: registers storage event listener for cross-tab sync.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  getConsentStatus,
  setConsentStatus,
  subscribeToConsentChanges,
  CONSENT_GRANTED_EVENT,
} from "@/lib/consent";

describe("CONSENT_GRANTED_EVENT", () => {
  it("is the expected event name string", () => {
    expect(CONSENT_GRANTED_EVENT).toBe("cookie-consent-granted");
  });
});

// ─── getConsentStatus ─────────────────────────────────────────────────────────

describe("getConsentStatus", () => {
  beforeEach(() => localStorage.clear());

  it("returns null when no consent has been set", () => {
    expect(getConsentStatus()).toBeNull();
  });

  it("returns 'granted' when localStorage has 'granted'", () => {
    localStorage.setItem("cookie-consent", "granted");
    expect(getConsentStatus()).toBe("granted");
  });

  it("returns 'denied' when localStorage has 'denied'", () => {
    localStorage.setItem("cookie-consent", "denied");
    expect(getConsentStatus()).toBe("denied");
  });

  it("returns null for an unrecognized value (not 'granted' or 'denied')", () => {
    localStorage.setItem("cookie-consent", "yes");
    expect(getConsentStatus()).toBeNull();
  });

  it("returns null when localStorage throws (e.g. storage restricted)", () => {
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    expect(getConsentStatus()).toBeNull();
    spy.mockRestore();
  });
});

// ─── setConsentStatus ─────────────────────────────────────────────────────────

describe("setConsentStatus", () => {
  beforeEach(() => localStorage.clear());

  it("persists 'granted' to localStorage and returns true", () => {
    const result = setConsentStatus("granted");
    expect(result).toBe(true);
    expect(localStorage.getItem("cookie-consent")).toBe("granted");
  });

  it("persists 'denied' to localStorage and returns true", () => {
    const result = setConsentStatus("denied");
    expect(result).toBe(true);
    expect(localStorage.getItem("cookie-consent")).toBe("denied");
  });

  it("overwrites a previous consent decision", () => {
    setConsentStatus("granted");
    setConsentStatus("denied");
    expect(localStorage.getItem("cookie-consent")).toBe("denied");
  });

  it("returns false when localStorage throws (full storage / restricted)", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    const result = setConsentStatus("granted");
    expect(result).toBe(false);
    spy.mockRestore();
  });
});

// ─── subscribeToConsentChanges ────────────────────────────────────────────────

describe("subscribeToConsentChanges", () => {
  let cleanup: (() => void) | null = null;

  afterEach(() => {
    cleanup?.();
    cleanup = null;
  });

  function fireStorageEvent(key: string | null, newValue: string | null) {
    const event = new StorageEvent("storage", { key, newValue });
    window.dispatchEvent(event);
  }

  it("calls callback with 'granted' when storage event sets key to 'granted'", () => {
    const callback = vi.fn();
    cleanup = subscribeToConsentChanges(callback);

    fireStorageEvent("cookie-consent", "granted");

    expect(callback).toHaveBeenCalledWith("granted");
  });

  it("calls callback with 'denied' when storage event sets key to 'denied'", () => {
    const callback = vi.fn();
    cleanup = subscribeToConsentChanges(callback);

    fireStorageEvent("cookie-consent", "denied");

    expect(callback).toHaveBeenCalledWith("denied");
  });

  it("calls callback with null when storage event clears the consent key", () => {
    const callback = vi.fn();
    cleanup = subscribeToConsentChanges(callback);

    fireStorageEvent("cookie-consent", null);

    expect(callback).toHaveBeenCalledWith(null);
  });

  it("calls callback with null when localStorage.clear() fires (e.key === null)", () => {
    const callback = vi.fn();
    cleanup = subscribeToConsentChanges(callback);

    // localStorage.clear() dispatches storage event with key=null
    fireStorageEvent(null, null);

    expect(callback).toHaveBeenCalledWith(null);
  });

  it("does NOT call callback for unrelated storage key changes", () => {
    const callback = vi.fn();
    cleanup = subscribeToConsentChanges(callback);

    fireStorageEvent("some-other-key", "some-value");

    expect(callback).not.toHaveBeenCalled();
  });

  it("stops calling callback after cleanup function is called", () => {
    const callback = vi.fn();
    const unsubscribe = subscribeToConsentChanges(callback);
    unsubscribe();
    cleanup = null; // already cleaned up

    fireStorageEvent("cookie-consent", "granted");

    expect(callback).not.toHaveBeenCalled();
  });

  it("returns a no-op cleanup function (does not throw) when called multiple times", () => {
    const callback = vi.fn();
    const unsubscribe = subscribeToConsentChanges(callback);

    expect(() => {
      unsubscribe();
      unsubscribe(); // second call should be safe
    }).not.toThrow();
  });
});
