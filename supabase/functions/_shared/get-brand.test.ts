Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');

import { assertEquals } from "jsr:@std/assert@1";

import { withStubbedFetch } from "./stub-fetch.ts";

const { buildEmailLogoUrl, getBrand } = await import("./get-brand.ts");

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
  Deno.env.set("LOCAL_API_URL", "http://127.0.0.1:54341");
  assertEquals(
    buildEmailLogoUrl("http://kong:8000"),
    "http://127.0.0.1:54341/storage/v1/object/public/app-assets/branding/email-logo.png",
  );
  Deno.env.delete("LOCAL_API_URL");
});

Deno.test("shows the wordmark when the local API address is unknown", () => {
  assertEquals(buildEmailLogoUrl("http://kong:8000"), undefined);
});

Deno.test("returns undefined for an empty/absent base URL (wordmark fallback)", () => {
  assertEquals(buildEmailLogoUrl(""), undefined);
  assertEquals(buildEmailLogoUrl("   "), undefined);
  assertEquals(buildEmailLogoUrl(null), undefined);
  assertEquals(buildEmailLogoUrl(undefined), undefined);
});

const SETTINGS_PATH = "/rest/v1/rpc/get_public_app_settings";

const appNameWhenSettingsAnswer = async (respond: () => Response): Promise<string> => {
  let appName = "";
  await withStubbedFetch({ [SETTINGS_PATH]: respond }, async () => {
    appName = (await getBrand()).appName;
  });
  return appName;
};

Deno.test("uses the app name from Settings", async () => {
  const appName = await appNameWhenSettingsAnswer(() =>
    Response.json([{ key: "app_name", value: " Acme " }]),
  );
  assertEquals(appName, "Acme");
});

Deno.test("a missing, blank or unreadable app name falls back instead of failing", async () => {
  const answers = [
    () => Response.json([]),
    () => Response.json([{ key: "app_name", value: "  " }]),
    () => Response.json({ message: "permission denied" }, { status: 403 }),
  ];
  for (const answer of answers) {
    assertEquals(await appNameWhenSettingsAnswer(answer), "App");
  }
});
