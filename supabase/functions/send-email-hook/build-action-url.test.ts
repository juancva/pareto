/**
 * Unit tests for buildActionUrl: the correctness surface of every auth email.
 *
 * Run: deno test supabase/functions/send-email-hook/build-action-url.test.ts
 *
 * A wrong URL here means a user clicks a link that does not verify their token.
 * Each test pins one action-type -> /confirm contract.
 */
import { assertEquals, assertThrows } from "jsr:@std/assert@1";

import { buildActionUrl } from "./build-action-url.ts";

const SITE = "http://127.0.0.1:3000";
const TH = "7d5b1234abcd";

Deno.test("recovery -> /confirm?type=recovery", () => {
  const url = new URL(buildActionUrl("recovery", TH, SITE, null));
  assertEquals(url.pathname, "/confirm");
  assertEquals(url.searchParams.get("type"), "recovery");
  assertEquals(url.searchParams.get("token_hash"), TH);
});

Deno.test("magiclink -> /confirm?type=magiclink", () => {
  const url = new URL(buildActionUrl("magiclink", TH, SITE, null));
  assertEquals(url.searchParams.get("type"), "magiclink");
  assertEquals(url.searchParams.get("token_hash"), TH);
});

Deno.test("email_change -> /confirm?type=email_change", () => {
  const url = new URL(buildActionUrl("email_change", TH, SITE, null));
  assertEquals(url.searchParams.get("type"), "email_change");
  assertEquals(url.searchParams.get("token_hash"), TH);
});

Deno.test("reauthentication maps to magiclink (route has no reauth confirm type)", () => {
  const url = new URL(buildActionUrl("reauthentication", TH, SITE, null));
  assertEquals(url.searchParams.get("type"), "magiclink");
  assertEquals(url.searchParams.get("token_hash"), TH);
});

Deno.test("signup -> /confirm?type=signup with default next", () => {
  const url = new URL(buildActionUrl("signup", TH, SITE, null));
  assertEquals(url.searchParams.get("type"), "signup");
  assertEquals(url.searchParams.get("token_hash"), TH);
  assertEquals(url.searchParams.get("next"), "/portal/dashboard");
});

Deno.test("signup preserves next/welcome/consent from redirect_to", () => {
  const redirectTo =
    "http://127.0.0.1:3000/welcome?next=%2Fportal%2Fonboarding&welcome=1&consent=marketing";
  const url = new URL(buildActionUrl("signup", TH, SITE, redirectTo));
  assertEquals(url.searchParams.get("next"), "/portal/onboarding");
  assertEquals(url.searchParams.get("welcome"), "1");
  assertEquals(url.searchParams.get("consent"), "marketing");
});

Deno.test("signup with redirect_to but no forwarded params falls back to default next", () => {
  const redirectTo = "http://127.0.0.1:3000/some-page";
  const url = new URL(buildActionUrl("signup", TH, SITE, redirectTo));
  assertEquals(url.searchParams.get("next"), "/portal/dashboard");
  assertEquals(url.searchParams.get("welcome"), null);
  assertEquals(url.searchParams.get("consent"), null);
});

Deno.test("signup ignores unparseable redirect_to", () => {
  const url = new URL(buildActionUrl("signup", TH, SITE, "not a url"));
  assertEquals(url.searchParams.get("next"), "/portal/dashboard");
});

Deno.test("non-signup actions do NOT forward redirect_to params", () => {
  const redirectTo = "http://127.0.0.1:3000/x?next=%2Fevil&welcome=1";
  const url = new URL(buildActionUrl("recovery", TH, SITE, redirectTo));
  assertEquals(url.searchParams.get("next"), null);
  assertEquals(url.searchParams.get("welcome"), null);
});

Deno.test("empty token_hash throws (never send a dead link)", () => {
  assertThrows(() => buildActionUrl("signup", "", SITE, null), Error, "empty token_hash");
});

Deno.test("whitespace-only token_hash throws", () => {
  assertThrows(() => buildActionUrl("recovery", "   ", SITE, null), Error, "empty token_hash");
});

Deno.test("empty siteUrl throws", () => {
  assertThrows(() => buildActionUrl("signup", TH, "", null), Error, "empty siteUrl");
});

Deno.test("token_hash is URL-encoded", () => {
  const weird = "abc/def+ghi=";
  const url = new URL(buildActionUrl("magiclink", weird, SITE, null));
  // Decoded value must round-trip exactly.
  assertEquals(url.searchParams.get("token_hash"), weird);
});
