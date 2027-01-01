import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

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

const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl";
const HASH = "a1".repeat(32);

for (const [what, text, hidden] of [
  ["a session token", `rejected ${JWT} here`, JWT],
  ["an authorization header", "sent Bearer re_abc123 to Resend", "re_abc123"],
  ["a Supabase secret key", "key sb_secret_abc-123 refused", "sb_secret_abc-123"],
  [
    "the token of a sign-in link",
    `open https://app.test/confirm?token_hash=${HASH}&type=email`,
    HASH,
  ],
  ["the query of a link", "open https://app.test/a?signature=abc123", "abc123"],
  ["the fragment of a link", "open https://app.test/#signature=abc123", "abc123"],
  ["a token inside JSON text", '{"access_token":"abc123","status":400}', "abc123"],
  ["a token in JSON after other text", 'said 400: {"access_token": "abc123"}', "abc123"],
  ["a token in JSON cut short", '{"status":400,"refresh_token":"abc123', "abc123"],
  ["an encoded invitation code", `next%3D${HASH}`, HASH],
  ["a token outside a link", "body was token=abc123&type=email", "abc123"],
  ["an invitation code", `no invitation for ${HASH}`, HASH],
] as const) {
  Deno.test(`the log hides ${what}, in the message and in the context`, async () => {
    const line = await captureConsole(() =>
      logger.error("test", text, { error: text, detail: { causes: [text] } }),
    );
    assertEquals(line.includes(hidden), false, line);
    assertStringIncludes(line, "[REDACTED]");
  });
}

Deno.test("the log hides the value of a secret field, at any depth", async () => {
  const line = await captureConsole(() =>
    logger.error("test", "failed", {
      token_hash: "short",
      data: { signedUrl: "/object/upload/sign/files/a", headers: [{ apikey: "plain" }] },
      tokens: ["plain"],
      cookie: { session: "plain" },
      otp: 123456,
      token: null,
    }),
  );
  assertEquals(JSON.parse(line).context, {
    token_hash: "[REDACTED]",
    data: { signedUrl: "[REDACTED]", headers: [{ apikey: "[REDACTED]" }] },
    tokens: "[REDACTED]",
    cookie: "[REDACTED]",
    otp: "[REDACTED]",
    token: null,
  });
});

Deno.test("the log keeps what a diagnosis needs", async () => {
  const context = {
    code: "42501",
    status: 503,
    user_id: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    fileId: "7c9e6679-7425-40de-944b-e07fc1f90ae8",
    storage_path: "7c9e6679-7425-40de-944b-e07fc1f90ae7/report.pdf",
    error:
      'permission denied for table "user_files" at https://db.test/rest/v1/rpc/log_audit_event',
    template_key: "sign_up",
    body: 'said 400: {"token":null,"status":400}',
  };
  const line = await captureConsole(() => logger.error("test", "rpc failed", context));
  assertEquals(JSON.parse(line).context, context);
});
