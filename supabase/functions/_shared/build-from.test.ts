import { assertEquals, assertThrows } from "jsr:@std/assert@1";

import { buildFrom } from "./build-from.ts";
import { withAppName } from "./with-app-name.ts";

const fromOf = (appName: string, address: string) => {
  Deno.env.set("RESEND_FROM_EMAIL", address);
  return withAppName(appName, async () => buildFrom());
};

for (const [address, what] of [
  ['"X" <noreply@app.com>', "a quoted name"],
  ["X <noreply@app.com>", "a name"],
  ["noreply@app.com", "no name"],
  ["  noreply@app.com  ", "spaces around it"],
] as const) {
  Deno.test(`the address with ${what} goes out with the name of the app`, async () => {
    assertEquals(await fromOf("Pareto", address), "Pareto <noreply@app.com>");
  });
}

for (const [name, shown] of [
  ["example.app", '"example.app"'],
  ["Acme, Inc.", '"Acme, Inc."'],
  ['The "Best" App', '"The \\"Best\\" App"'],
] as const) {
  Deno.test(`quotes ${name}, which a mail server would misread`, async () => {
    assertEquals(await fromOf(name, "noreply@app.com"), `${shown} <noreply@app.com>`);
  });
}

for (const address of ["no-at-sign-here", ""]) {
  Deno.test(`throws on ${JSON.stringify(address)}, which has no address`, () => {
    Deno.env.set("RESEND_FROM_EMAIL", address);
    assertThrows(() => buildFrom(), Error, "no usable email address");
  });
}
