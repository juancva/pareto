// @vitest-environment jsdom

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getConsentStatus, setConsentStatus, subscribeToConsentChanges } from "@/lib/consent";

describe("getConsentStatus", () => {
  beforeEach(() => localStorage.clear());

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

describe("setConsentStatus", () => {
  beforeEach(() => localStorage.clear());

  it("keeps a refusal that could not be saved until the person accepts in any tab", () => {
    setConsentStatus("granted");
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    setConsentStatus("denied");
    expect(getConsentStatus()).toBe("denied");
    setConsentStatus("granted");
    expect(getConsentStatus()).toBe("denied");
    spy.mockRestore();

    const stopHearing = subscribeToConsentChanges(() => {});
    window.dispatchEvent(
      new StorageEvent("storage", { key: "cookie-consent", newValue: "granted" }),
    );
    expect(getConsentStatus()).toBe("granted");
    stopHearing();
  });
});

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

  it.each([
    ["cookie-consent", "granted", "granted"],
    ["cookie-consent", "denied", "denied"],
    ["cookie-consent", null, null],
    [null, null, null],
  ])("hears another tab that changes %s to %s", (key, newValue, status) => {
    const callback = vi.fn();
    cleanup = subscribeToConsentChanges(callback);

    fireStorageEvent(key, newValue);

    expect(callback).toHaveBeenCalledExactlyOnceWith(status);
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
    cleanup = null;

    fireStorageEvent("cookie-consent", "granted");

    expect(callback).not.toHaveBeenCalled();
  });
});
