import { assertEquals } from "jsr:@std/assert@1";

import { captureConsole } from "./tests/capture-console.ts";
import { logger } from "./logger.ts";

for (const address of ["sarah+news@example.test", "josé@example.test", "ana@correo.españa"]) {
  Deno.test(`the log hides ${address} and stays valid JSON`, async () => {
    const line = await captureConsole(() =>
      logger.error("test", `Invalid to field: "${address}" or <${address}>`, {
        to: address,
        code: "E1",
      }),
    );
    const { message, context } = JSON.parse(line);
    assertEquals(context, { to: "[REDACTED]", code: "E1" });
    assertEquals(message, 'Invalid to field: "[REDACTED]" or <[REDACTED]>');
  });
}
