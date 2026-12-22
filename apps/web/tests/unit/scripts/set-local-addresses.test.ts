// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, expect, it, vi } from "vitest";

import { setLocalAddresses } from "../../utils/set-local-addresses";

const CONFIG = resolve(__dirname, "../../../../../supabase/config.toml");

afterEach(() => vi.unstubAllEnvs());

it("takes the addresses from supabase/config.toml and keeps the ones already set", () => {
  const config = readFileSync(CONFIG, "utf8");
  const apiPort = /^\[api\]\n[^[]*?^port = (\d+)/m.exec(config)?.[1];
  const mailpitPort = /^\[local_smtp\]\n[^[]*?^port = (\d+)/m.exec(config)?.[1];
  const env: Record<string, string> = { APP_URL: "https://preview.example.com" };

  setLocalAddresses(env);

  expect(env).toMatchObject({
    APP_URL: "https://preview.example.com",
    SUPABASE_URL: `http://127.0.0.1:${apiPort}`,
    MAILPIT_URL: `http://127.0.0.1:${mailpitPort}`,
  });
});

const SUITES = ["E2E", "SUPABASE_INTEGRATION", "SSR_SMOKE"];

it.each(SUITES)("vitest.config.ts gives the addresses to the suite behind %s", async (flag) => {
  for (const suite of SUITES) vi.stubEnv(suite, suite === flag ? "1" : "");
  vi.stubEnv("APP_URL", undefined);
  vi.resetModules();
  await import("../../../vitest.config");
  expect(process.env.APP_URL).toMatch(/^http:\/\/localhost:\d+$/);
});
