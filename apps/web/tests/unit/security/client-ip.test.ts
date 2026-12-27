// @vitest-environment node

import { describe, expect, it } from "vitest";
import { getClientIp } from "@/lib/security/client-ip";

function headers(map: Record<string, string>): { get(name: string): string | null } {
  return { get: (name: string) => map[name] ?? null };
}

describe("getClientIp", () => {
  it.each([["203.0.113.7"], [" 198.51.100.22 "], ["2001:db8::1"]])(
    "reads the one address Vercel writes: %s",
    (value) => {
      expect(getClientIp(headers({ "x-forwarded-for": value }))).toBe(value.trim());
    },
  );

  it.each<[string, Record<string, string>]>([
    ["a list, which Vercel never writes", { "x-forwarded-for": "10.0.0.1, 203.0.113.7" }],
    ["x-real-ip alone", { "x-real-ip": "9.9.9.9" }],
    ["x-real-ip after a broken address", { "x-forwarded-for": "garbage", "x-real-ip": "9.9.9.9" }],
    ["text that is not an address", { "x-forwarded-for": "'); --" }],
    ["an octet out of range", { "x-forwarded-for": "999.1.1.1" }],
    ["a zone id, which Postgres inet rejects", { "x-forwarded-for": "fe80::1%eth0" }],
    ["an empty header", { "x-forwarded-for": "" }],
    ["no header", {}],
  ])("answers null for %s", (_case, values) => {
    expect(getClientIp(headers(values))).toBeNull();
  });
});
