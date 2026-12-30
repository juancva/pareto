// @vitest-environment node

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { unstable_doesMiddlewareMatch as reachesProxy } from "next/experimental/testing/server";
import { expect, it, vi } from "vitest";
import { z } from "zod/v4";
import { emailSchema } from "@repo/validators";
import { brand } from "@/lib/brand";
import { REPO_ROOT } from "@/tests/utils/checkout-addresses";

vi.mock("@/lib/supabase/proxy", () => ({ updateSession: vi.fn() }));

import { config } from "@/proxy";

const APP_NAME_MAX_LENGTH = 100;
const PNG_SIGNATURE = "89504e470d0a1a0a";

const brandSchema = z.object({
  appName: z
    .string()
    .min(1)
    .max(APP_NAME_MAX_LENGTH)
    .refine((name) => name === name.trim(), "Spaces around the name"),
  supportEmail: emailSchema,
  postalAddress: z.string(),
  emailLogoPath: z.string().regex(/^\/[\w./-]+\.png$/),
});

it("holds a name, a support email and a logo that the app and the emails can show", () => {
  expect(brandSchema.safeParse(brand).error).toBeUndefined();
});

it.each([
  ["an empty name", { appName: "" }],
  ["a name of spaces", { appName: "   " }],
  ["a name over the limit", { appName: "a".repeat(APP_NAME_MAX_LENGTH + 1) }],
  ["an empty support email", { supportEmail: "" }],
  ["an invalid support email", { supportEmail: "help@" }],
])("refuses %s", (_what, change) => {
  expect(brandSchema.safeParse({ ...brand, ...change }).success).toBe(false);
});

it("keeps the brand file free of imports, so Deno and Next.js read the same one", () => {
  const source = readFileSync(join(REPO_ROOT, "supabase/functions/_shared/brand.ts"), "utf8");
  expect(source).not.toMatch(/\bimport\b/);
});

it("serves the email logo as a PNG of the web app, without asking for a session", () => {
  const logo = readFileSync(join(REPO_ROOT, "apps/web/public", brand.emailLogoPath));
  expect(logo.subarray(0, 8).toString("hex")).toBe(PNG_SIGNATURE);
  expect(reachesProxy({ config, nextConfig: {}, url: brand.emailLogoPath })).toBe(false);
  expect(reachesProxy({ config, nextConfig: {}, url: "/admin" })).toBe(true);
});
