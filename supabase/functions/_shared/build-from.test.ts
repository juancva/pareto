import { assertEquals, assertThrows } from "jsr:@std/assert@1";

import { buildFrom } from "./build-from.ts";

for (const sender of [
  '"X" <noreply@app.com>',
  "X <noreply@app.com>",
  "noreply@app.com",
  "  noreply@app.com  ",
]) {
  Deno.test(`"${sender}" sends as the app, from the same address`, () => {
    Deno.env.set("RESEND_FROM_EMAIL", sender);
    assertEquals(buildFrom("Pareto"), "Pareto <noreply@app.com>");
  });
}

for (const sender of ["no-at-sign-here", ""]) {
  Deno.test(`"${sender}" is refused: it has no address`, () => {
    Deno.env.set("RESEND_FROM_EMAIL", sender);
    assertThrows(() => buildFrom("Pareto"), Error, "no usable email address");
  });
}

Deno.test("an unset sender is refused", () => {
  Deno.env.delete("RESEND_FROM_EMAIL");
  assertThrows(() => buildFrom("Pareto"), Error, "no usable email address");
});
