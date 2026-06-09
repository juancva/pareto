/**
 * Unit tests for buildEmailLogoUrl: the email logo is a CONSTANT derived from the
 * Supabase Storage base URL (ADR-0130), NOT a runtime setting. Twin of the Node
 * coverage in apps/web/tests/unit/email/get-brand.test.ts (ADR-0080).
 *
 * getBrand() itself is not unit-tested here: it needs a live service-role DB call
 * (covered by the B5 smoke test). buildEmailLogoUrl is the pure, testable seam.
 *
 * Env is set before importing get-brand.ts: _shared/supabase-client.ts validates
 * SUPABASE_* at module load. Dynamic import runs after these assignments (a static
 * import would hoist above them). Same pattern as send-email-hook/index.test.ts.
 *
 * Run: deno test --allow-env supabase/functions/_shared/get-brand.test.ts
 */
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon-key");

import { assertEquals } from "jsr:@std/assert@1";

const { buildEmailLogoUrl } = await import("./get-brand.ts");

const EXPECTED =
  "https://ref.supabase.co/storage/v1/object/public/app-assets/branding/email-logo.png";

Deno.test("builds the public Storage URL from a base URL", () => {
  assertEquals(buildEmailLogoUrl("https://ref.supabase.co"), EXPECTED);
});

Deno.test("trims a trailing slash so the path never doubles up", () => {
  assertEquals(buildEmailLogoUrl("https://ref.supabase.co/"), EXPECTED);
});

Deno.test("derives the local URL in dev", () => {
  assertEquals(
    buildEmailLogoUrl("http://127.0.0.1:54321"),
    "http://127.0.0.1:54321/storage/v1/object/public/app-assets/branding/email-logo.png",
  );
});

Deno.test("rewrites the local Docker gateway host so host email clients can resolve it", () => {
  assertEquals(
    buildEmailLogoUrl("http://kong:8000"),
    "http://127.0.0.1:54321/storage/v1/object/public/app-assets/branding/email-logo.png",
  );
});

Deno.test("returns undefined for an empty/absent base URL (wordmark fallback)", () => {
  assertEquals(buildEmailLogoUrl(""), undefined);
  assertEquals(buildEmailLogoUrl("   "), undefined);
  assertEquals(buildEmailLogoUrl(null), undefined);
  assertEquals(buildEmailLogoUrl(undefined), undefined);
});
