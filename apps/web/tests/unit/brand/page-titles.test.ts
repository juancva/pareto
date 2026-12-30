// @vitest-environment node

import { expect, it, vi } from "vitest";

vi.mock("next/font/google", () => ({ Geist: () => ({ variable: "" }) }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/lib/brand", () => ({ brand: { appName: "Acme" } }));

import { metadata } from "@/app/layout";

it("puts the name of the brand file in every page title", () => {
  expect(metadata.title).toEqual({ template: "%s | Acme", default: "Acme" });
});
