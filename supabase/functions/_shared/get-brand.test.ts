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
