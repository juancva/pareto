// @vitest-environment node

import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SUPABASE = resolve(__dirname, "../../../../../supabase");
const FUNCTIONS = join(SUPABASE, "functions");

const WITHOUT_A_SESSION: Record<string, { provenBy: string; because: string }> = {
  "redeem-sign-up-code": {
    provenBy: '.rpc("redeem_sign_up_code"',
    because: "the person has no session yet; the code proves the address, and the RPC counts tries",
  },
  "resend-webhook": {
    provenBy: "await verifySvixRequest(",
    because: "Resend signs each delivery",
  },
  "send-email-hook": {
    provenBy: "await verifyWebhook(",
    because: "Supabase Auth signs each delivery",
  },
  "send-security-notice": {
    provenBy: "refuseWithoutSecretKey(req, ",
    because: "only the database calls it, with the secret key",
  },
  "storage-remove-leftovers": {
    provenBy: "refuseWithoutSecretKey(req, ",
    because: "only the daily job of the database calls it, with the secret key",
  },
};

const deployed = readdirSync(FUNCTIONS, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_"))
  .map(({ name }) => name)
  .sort();
const sourceOf = (name: string) => readFileSync(join(FUNCTIONS, name, "index.ts"), "utf8");
const listed = Object.keys(WITHOUT_A_SESSION).sort();

describe("access to Edge Functions", () => {
  it("asks for the session through userEndpoint, unless the function is listed with its proof", () => {
    const open = deployed.filter((name) => !/\buserEndpoint\(/.test(sourceOf(name)));
    expect(
      open,
      "Wrap the handler in userEndpoint(), or list the function here with what proves its caller",
    ).toEqual(listed);
  });

  it.each(Object.entries(WITHOUT_A_SESSION))("%s checks its proof", (name, { provenBy }) => {
    expect(sourceOf(name)).toContain(provenBy);
  });

  it("turns off the JWT check of the gateway only for the listed functions", () => {
    const config = readFileSync(join(SUPABASE, "config.toml"), "utf8");
    const unchecked = config
      .split(/^\s*\[(?=\s*functions\b)/m)
      .slice(1)
      .map((block) => block.split(/^\s*\[/m)[0] ?? "")
      .filter((block) => /^\s*verify_jwt\s*=\s*false\b/m.test(block))
      .map((block) => /^\s*functions\s*\.\s*"?([\w-]+)/.exec(block)?.[1]);
    const anyForm = config.match(/^[^#\n]*\bverify_jwt\b["']?\s*=\s*false\b/gm) ?? [];
    expect(anyForm, "Write each one as [functions.name] and verify_jwt = false").toHaveLength(
      unchecked.length,
    );
    expect(
      unchecked.sort(),
      "verify_jwt = false in supabase/config.toml needs a row in this list, and the other way round",
    ).toEqual(listed);
  });
});
