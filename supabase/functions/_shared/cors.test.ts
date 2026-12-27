import { assertRejects } from "jsr:@std/assert@1";

Deno.test("an unset ENV counts as production, so missing origins stop the boot", async () => {
  const saved = { ENV: Deno.env.get("ENV"), ALLOWED_ORIGINS: Deno.env.get("ALLOWED_ORIGINS") };
  Deno.env.delete("ENV");
  Deno.env.delete("ALLOWED_ORIGINS");
  try {
    await assertRejects(() => import("./cors.ts?unset-env"), Error, "ALLOWED_ORIGINS must be set");
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value !== undefined) Deno.env.set(name, value);
    }
  }
});
