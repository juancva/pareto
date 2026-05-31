/**
 * Unit tests for the client-IP extractor at `apps/web/lib/security/client-ip.ts`.
 *
 * @priority P1 - security: validates the guard that stops a spoofed
 *   x-forwarded-for header from reaching the Postgres `inet` column in
 *   record_consent (where an invalid cast silently drops the consent write).
 *
 * The contract: return a valid IPv4/IPv6 string, or null for anything else.
 * Header priority is x-forwarded-for (first hop) then x-real-ip.
 */

import { describe, expect, it } from "vitest";
import { getClientIp } from "@/lib/security/client-ip";

function headers(map: Record<string, string>): { get(name: string): string | null } {
  return { get: (name: string) => map[name] ?? null };
}

describe("getClientIp", () => {
  it("returns the first hop of a valid x-forwarded-for chain", () => {
    expect(getClientIp(headers({ "x-forwarded-for": "203.0.113.7, 70.41.3.18" }))).toBe(
      "203.0.113.7",
    );
  });

  it("falls back to x-real-ip when x-forwarded-for is absent", () => {
    expect(getClientIp(headers({ "x-real-ip": "198.51.100.22" }))).toBe("198.51.100.22");
  });

  it("accepts a valid IPv6 address", () => {
    expect(getClientIp(headers({ "x-forwarded-for": "2001:db8::1" }))).toBe("2001:db8::1");
  });

  it("returns null for a spoofed non-IP value (the security case)", () => {
    expect(getClientIp(headers({ "x-forwarded-for": "spoofed-value, 1.2.3.4" }))).toBeNull();
  });

  it("returns null for an injection-style string", () => {
    expect(getClientIp(headers({ "x-forwarded-for": "'); DROP TABLE consents;--" }))).toBeNull();
  });

  it("returns null when no IP headers are present", () => {
    expect(getClientIp(headers({}))).toBeNull();
  });

  it("returns null for an empty x-forwarded-for and ignores blank x-real-ip", () => {
    expect(getClientIp(headers({ "x-forwarded-for": "", "x-real-ip": "  " }))).toBeNull();
  });

  it("rejects an out-of-range IPv4 octet", () => {
    expect(getClientIp(headers({ "x-forwarded-for": "999.1.1.1" }))).toBeNull();
  });

  it("falls back to a valid x-real-ip when the x-forwarded-for first hop is garbage", () => {
    // A spoofed non-IP first hop must NOT suppress the trusted-proxy x-real-ip.
    expect(getClientIp(headers({ "x-forwarded-for": "garbage", "x-real-ip": "9.9.9.9" }))).toBe(
      "9.9.9.9",
    );
  });

  it("rejects a zone-id IPv6 (passes node:net isIP but invalid for Postgres inet)", () => {
    expect(getClientIp(headers({ "x-forwarded-for": "fe80::1%eth0" }))).toBeNull();
  });
});
