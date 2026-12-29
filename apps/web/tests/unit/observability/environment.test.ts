import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({
  env: {
    get NEXT_PUBLIC_SITE_URL() {
      return process.env.NEXT_PUBLIC_SITE_URL;
    },
    get NEXT_PUBLIC_OBSERVABILITY_ENABLED() {
      return process.env.NEXT_PUBLIC_OBSERVABILITY_ENABLED === "true";
    },
  },
}));

afterEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllEnvs());

const LOCAL = ["http://localhost:3000", "http://127.0.0.1:3000"];
const HOSTED = "https://app.example.com";

async function open(where: "browser" | "server", address: string, vercelEnv = "") {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL_ENV", vercelEnv);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", where === "server" ? address : HOSTED);
  vi.stubGlobal("window", where === "browser" ? { location: new URL(address) } : undefined);
  vi.resetModules();
  return import("@/lib/observability/environment");
}

describe.each(["browser", "server"] as const)("the environment that the %s reports", (where) => {
  it.each([
    ["preview", "preview"],
    ["production", "production"],
    ["", "production"],
  ])("of a hosted build with VERCEL_ENV=%j is %s", async (vercelEnv, expected) => {
    const { getEnvironment, isObservabilityEnabled } = await open(where, HOSTED, vercelEnv);
    expect(getEnvironment()).toBe(expected);
    expect(isObservabilityEnabled()).toBe(true);
  });

  it.each(LOCAL)("is development for a production build on %s, silent until asked", async (url) => {
    const { getEnvironment, isObservabilityEnabled } = await open(where, url);
    expect(getEnvironment()).toBe("development");
    expect(isObservabilityEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_OBSERVABILITY_ENABLED", "true");
    expect(isObservabilityEnabled()).toBe(true);
  });
});
