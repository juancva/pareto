// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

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
  for (const name of ["APP_URL", "SUPABASE_URL", "MAILPIT_URL"]) vi.stubEnv(name, undefined);
  vi.resetModules();
  await import("../../../vitest.config");
  expect(process.env.APP_URL).toMatch(/^http:\/\/localhost:\d+$/);
});

const ownAddresses = () => {
  const env: Record<string, string> = {};
  setLocalAddresses(env);
  return env;
};

describe.each(["E2E", "SUPABASE_INTEGRATION"])("with %s on", (flag) => {
  it.each(["SUPABASE_URL", "MAILPIT_URL"])("refuses the %s of another project", (name) => {
    const own = ownAddresses()[name];
    for (const other of ["https://other.supabase.co", "http://127.0.0.1:1", `${own}@other.com`]) {
      const refusal = () => setLocalAddresses({ [flag]: "1", [name]: other });
      expect(refusal).toThrow(`${name} is ${other}`);
      expect(refusal).toThrow(`this checkout uses ${own}`);
    }
  });

  it("accepts its own addresses, written with localhost too, and an app elsewhere", () => {
    const own = ownAddresses();
    const env = {
      [flag]: "1",
      SUPABASE_URL: `${own.SUPABASE_URL}`,
      MAILPIT_URL: `${own.MAILPIT_URL}/`.replace("127.0.0.1", "localhost"),
      APP_URL: "https://preview.example.com",
    };
    const before = { ...env };
    setLocalAddresses(env);
    expect(env).toMatchObject(before);
  });
});

it("lets the page title check run with another project's address, it does not use Supabase", () => {
  const env = { SSR_SMOKE: "1", SUPABASE_URL: "https://other.supabase.co" };
  expect(() => setLocalAddresses(env)).not.toThrow();
});
