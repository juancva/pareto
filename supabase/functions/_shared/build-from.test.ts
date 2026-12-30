import { assertEquals, assertThrows } from "jsr:@std/assert@1";

import { buildFrom } from "./build-from.ts";

Deno.test('strips existing display name: "X <a@b>" -> "AppName <a@b>"', () => {
  assertEquals(buildFrom("Pareto", '"X" <noreply@app.com>'), "Pareto <noreply@app.com>");
});

Deno.test('display name without quotes: "X <a@b>" -> "AppName <a@b>"', () => {
  assertEquals(buildFrom("Pareto", "X <noreply@app.com>"), "Pareto <noreply@app.com>");
});

Deno.test("bare address a@b -> AppName <a@b>", () => {
  assertEquals(buildFrom("Pareto", "noreply@app.com"), "Pareto <noreply@app.com>");
});

Deno.test("bare address with surrounding whitespace is trimmed", () => {
  assertEquals(buildFrom("Pareto", "  noreply@app.com  "), "Pareto <noreply@app.com>");
});

for (const [name, shown] of [
  ["example.app", '"example.app"'],
  ["Acme, Inc.", '"Acme, Inc."'],
  ['The "Best" App', '"The \\"Best\\" App"'],
] as const) {
  Deno.test(`quotes ${name}, which a mail server would misread`, () => {
    assertEquals(buildFrom(name, "noreply@app.com"), `${shown} <noreply@app.com>`);
  });
}

Deno.test("throws when no address present", () => {
  assertThrows(() => buildFrom("Pareto", "no-at-sign-here"), Error, "no usable email address");
});

Deno.test("throws on empty fromEnv", () => {
  assertThrows(() => buildFrom("Pareto", ""), Error, "no usable email address");
});
