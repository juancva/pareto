import { expect, it } from "vitest";
import { parseConfirmLink } from "@/lib/auth/confirm-link";

const openedWith = (next: string) =>
  parseConfirmLink(new URLSearchParams({ token_hash: "hash", type: "magiclink", next }))?.next;

it("a magic link opens the page that it carries", () => {
  expect(openedWith("/portal/team?a=1")).toBe("/portal/team?a=1");
});

it.each([
  "https://evil.example",
  "//evil.example",
  "/\\evil.example",
  "/..//evil.example",
  "javascript:alert(1)",
  "/portal\r\nLocation: https://evil.example",
])("a magic link rewritten to %j opens the home of the app", (hostile) => {
  expect(openedWith(hostile)).toBe("/portal/dashboard");
});
