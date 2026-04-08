/**
 * Unit tests for CACHE_TIERS in @blueprint/hooks.
 * P1 — incorrect cache values silently degrade UX (stale data shown too long)
 * or hammer the DB (staleTime=0 on non-realtime queries).
 *
 * Rules verified:
 *   - All expected tiers exist
 *   - staleTime > 0 for non-realtime tiers (REALTIME is the only intentional 0)
 *   - GC >= every staleTime (data must not be evicted before it goes stale)
 *   - Tiers are ordered: REALTIME < FRESH < STANDARD < STABLE
 */

import { describe, it, expect } from "vitest";
import { CACHE_TIERS } from "../src/index";

describe("CACHE_TIERS", () => {
  it("exports all expected tiers", () => {
    expect(CACHE_TIERS).toHaveProperty("REALTIME");
    expect(CACHE_TIERS).toHaveProperty("FRESH");
    expect(CACHE_TIERS).toHaveProperty("STANDARD");
    expect(CACHE_TIERS).toHaveProperty("STABLE");
    expect(CACHE_TIERS).toHaveProperty("GC");
  });

  it("REALTIME is 0 (always-fresh for polling/realtime data)", () => {
    expect(CACHE_TIERS.REALTIME).toBe(0);
  });

  it("FRESH is greater than 0", () => {
    expect(CACHE_TIERS.FRESH).toBeGreaterThan(0);
  });

  it("STANDARD is greater than 0", () => {
    expect(CACHE_TIERS.STANDARD).toBeGreaterThan(0);
  });

  it("STABLE is greater than 0", () => {
    expect(CACHE_TIERS.STABLE).toBeGreaterThan(0);
  });

  it("GC is greater than 0", () => {
    expect(CACHE_TIERS.GC).toBeGreaterThan(0);
  });

  it("tiers are ordered: FRESH < STANDARD < STABLE", () => {
    expect(CACHE_TIERS.FRESH).toBeLessThan(CACHE_TIERS.STANDARD);
    expect(CACHE_TIERS.STANDARD).toBeLessThan(CACHE_TIERS.STABLE);
  });

  it("GC is >= STABLE (inactive data lives at least as long as it takes to go stale)", () => {
    expect(CACHE_TIERS.GC).toBeGreaterThanOrEqual(CACHE_TIERS.STABLE);
  });

  it("GC is >= STANDARD", () => {
    expect(CACHE_TIERS.GC).toBeGreaterThanOrEqual(CACHE_TIERS.STANDARD);
  });

  it("GC is >= FRESH", () => {
    expect(CACHE_TIERS.GC).toBeGreaterThanOrEqual(CACHE_TIERS.FRESH);
  });

  it("values are in milliseconds (STABLE should be at least 60 seconds)", () => {
    // Guards against accidental use of seconds instead of milliseconds
    expect(CACHE_TIERS.STABLE).toBeGreaterThanOrEqual(60_000);
  });

  it("FRESH is at least 10 seconds (fast-changing but not realtime)", () => {
    expect(CACHE_TIERS.FRESH).toBeGreaterThanOrEqual(10_000);
  });
});
