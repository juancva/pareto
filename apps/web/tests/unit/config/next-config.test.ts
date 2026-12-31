// @vitest-environment node

import { afterEach, describe, expect, it, vi } from "vitest";
import { unstable_getResponseFromNextConfig as responseFor } from "next/experimental/testing/server";
import nextConfig from "@/next.config";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.doUnmock("node:fs");
  vi.resetModules();
});

const PRODUCTION = '[remotes.production]\nproject_id = "prodref"\n';

async function build(
  environment: string,
  supabaseUrl: string,
  remotes = PRODUCTION,
  packageName = "pareto",
) {
  vi.stubEnv("VERCEL_ENV", environment);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", supabaseUrl);
  const readFileSync = (path: string) =>
    path.endsWith("package.json")
      ? JSON.stringify({ name: packageName })
      : `project_id = "app"\n\n${remotes}`;
  const fs = { readFileSync, existsSync: () => true };
  vi.doMock("node:fs", () => ({ ...fs, default: fs }));
  vi.resetModules();
  return import("@/next.config");
}

describe("next.config redirects", () => {
  it("sends the short address of each legal page to its page", async () => {
    expect(await nextConfig.redirects!()).toEqual(
      expect.arrayContaining([
        { source: "/terms", destination: "/legal/terms", permanent: true },
        { source: "/privacy", destination: "/legal/privacy", permanent: true },
      ]),
    );
  });
});

async function securityHeader(name: string, config = nextConfig): Promise<string> {
  const [everyRoute] = await config.headers!();
  const header = everyRoute?.headers.find(({ key }) => key === name);
  if (!header) throw new Error(`next.config does not send ${name}`);
  return header.value;
}

describe("next.config security headers", () => {
  const CONFIG = `${PRODUCTION}\n[studio]\nport = 54373\n\n[local_smtp]\nport = 54374\n`;
  const framing = async (vercel: string, node: string, supabaseUrl: string) => {
    vi.stubEnv("NODE_ENV", node);
    const { default: config } = await build(vercel, supabaseUrl, CONFIG);
    const policy = await securityHeader("Content-Security-Policy", config);
    return [
      await securityHeader("X-Frame-Options", config),
      policy.split("; ").find((rule) => rule.startsWith("frame-ancestors")),
    ];
  };

  it.each([
    ["production on Vercel", "production", "production", "https://prodref.supabase.co"],
    ["a production build outside Vercel", "", "production", "http://127.0.0.1:54371"],
    ["a dev server with a hosted database", "", "development", "https://testref.supabase.co"],
  ])("refuses every frame in %s", async (_place, vercel, node, supabaseUrl) => {
    expect(await framing(vercel, node, supabaseUrl)).toEqual(["DENY", "frame-ancestors 'none'"]);
  });

  it.each([
    ["a local copy", "", "development", "http://127.0.0.1:54371"],
    ["a Vercel Preview", "preview", "production", "https://testref.supabase.co"],
  ])("lets only the app frame itself in %s", async (_place, vercel, node, supabaseUrl) => {
    expect(await framing(vercel, node, supabaseUrl)).toEqual([
      "SAMEORIGIN",
      "frame-ancestors 'self'",
    ]);
  });

  it("forces HTTPS on this host only, because a fork's other subdomains may still need HTTP", async () => {
    const hsts = await securityHeader("Strict-Transport-Security");
    expect(hsts).toMatch(/^max-age=[1-9]\d*/);
    expect(hsts).not.toMatch(/includeSubDomains|preload/i);
  });
});

describe("next.config referrer", () => {
  const referrerPolicy = async (path: string) => {
    const response = await responseFor({ url: `https://app.example.com${path}`, nextConfig });
    return response.headers.get("Referrer-Policy");
  };

  it("never sends the address of an invitation, which holds its code", async () => {
    expect(await referrerPolicy("/invitation?token=c0de")).toBe("no-referrer");
  });

  it.each(["/", "/login", "/sign-up", "/portal", "/invitation/other"])(
    "keeps the usual policy at %s",
    async (path) => {
      expect(await referrerPolicy(path)).toBe("strict-origin-when-cross-origin");
    },
  );
});

describe("next.config page caching", () => {
  const cacheControl = async (path: string) => {
    const response = await responseFor({ url: `https://app.example.com${path}`, nextConfig });
    return response.headers.get("Cache-Control");
  };

  it.each(["/login", "/login?_rsc=abc", "/sign-up", "/forgot-password", "/logout"])(
    "makes the browser ask again for %s, or a live refresh shows the version before the last one",
    async (path) => {
      expect(await cacheControl(path)).toBe("private, no-cache");
    },
  );

  it.each([
    "/",
    "/legal/terms",
    "/confirm",
    "/update-password",
    "/portal",
    "/admin/users",
    "/login/other",
    "/_next/static/chunks/main.js",
    "/api/auth/logout",
  ])(
    "leaves %s to Next, whose no-store on private pages this header would replace",
    async (path) => {
      expect(await cacheControl(path)).toBeNull();
    },
  );

  it("keeps the response of /callback, which carries the session, out of every cache", async () => {
    expect(await cacheControl("/callback")).toBe("private, no-store");
  });
});

describe("the Supabase permission in the Content-Security-Policy", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each([
    ["https://projectref.supabase.co", "wss://projectref.supabase.co"],
    ["http://127.0.0.1:54321", "ws://127.0.0.1:54321"],
  ])("names only the project %s", async (url, socket) => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
    vi.resetModules();
    const { default: config } = await import("@/next.config");
    const [everyRoute] = await config.headers!();
    const policy = everyRoute!.headers.find(({ key }) => key === "Content-Security-Policy")!.value;
    const rules = policy.split("; ");
    expect(rules.find((rule) => rule.startsWith("connect-src"))).toContain(`${url} ${socket}`);
    expect(rules.find((rule) => rule.startsWith("img-src"))).toContain(url);
    expect(policy).not.toContain("*.supabase.co");
  });
});

describe("the PostHog permission in the Content-Security-Policy", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function policyWith(key: string, host: string): Promise<string | undefined> {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", key);
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", host);
    vi.resetModules();
    const { default: config } = await import("@/next.config");
    const [everyRoute] = await config.headers!();
    return everyRoute?.headers.find(({ key: name }) => name === "Content-Security-Policy")?.value;
  }

  it("is granted by the key that starts PostHog, even without a host", async () => {
    expect(await policyWith("phc_test", "")).toContain("https://us.i.posthog.com");
  });

  it("covers a host of your own", async () => {
    expect(await policyWith("phc_test", "https://ph.example.com")).toContain(
      "https://ph.example.com",
    );
  });

  it("is absent when PostHog never starts", async () => {
    expect(await policyWith("", "https://us.i.posthog.com")).not.toContain("posthog.com");
  });
});

describe("the Turnstile permission in the Content-Security-Policy", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each([
    ["site-key", true],
    ["", false],
  ])("with the site key %j is %s for its script and its frame", async (siteKey, isGranted) => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", siteKey);
    vi.resetModules();
    const { default: config } = await import("@/next.config");
    const [everyRoute] = await config.headers!();
    const policy = everyRoute!.headers.find(({ key }) => key === "Content-Security-Policy")!.value;
    for (const directive of ["script-src", "frame-src"]) {
      const rule = policy.split("; ").find((part) => part.startsWith(directive));
      expect(rule?.includes("https://challenges.cloudflare.com")).toBe(isGranted);
    }
  });
});

describe("the setup that a hosted build needs", () => {
  it("cannot be the production one", async () => {
    await expect(build("preview", "https://prodref.supabase.co")).rejects.toThrow("prodref");
  });

  it.each([
    ["no spaces", '[remotes.production]\nproject_id="prodref"'],
    ["many spaces", '  [ remotes . production ]  \n\tproject_id   =   "prodref"  '],
    ["Windows line ends", '[remotes.production]\r\nproject_id = "prodref"\r\n'],
    ["single quotes", "[remotes.production]\nproject_id = 'prodref'"],
    ["quoted keys", '[remotes."production"]\n"project_id" = "prodref"'],
    ["comments", '[remotes.production] # live\n# [x]\nproject_id = "prodref" # "other"'],
    ["a list before the ref", '[remotes.production]\na = ["b"]\nproject_id = "prodref"'],
    ["dotted keys", '[remotes]\nproduction.project_id = "prodref"'],
    ["another block after it", `${PRODUCTION}[remotes.preview]\nproject_id = "testref"`],
    ["its settings before it", `[remotes.production.auth]\nsite_url = "x"\n${PRODUCTION}`],
    ["capitals", '[remotes.production]\nproject_id = "PRODREF"'],
  ])("cannot be the production one when the config has %s", async (_what, remotes) => {
    await expect(build("preview", "https://prodref.supabase.co", remotes)).rejects.toThrow(
      "This preview uses the production database",
    );
  });

  it.each([
    ["no ref", "[remotes.production]\n"],
    ["an empty ref", '[remotes.production]\nproject_id = ""'],
    ["only its settings", '[remotes.production.auth]\nsite_url = "x"'],
    ["a ref from a variable", '[remotes.production]\nproject_id = "env(PRODUCTION_REF)"'],
    ["a ref over several lines", '[remotes.production]\nproject_id = """\nprodref"""'],
    ["an inline table", '[remotes]\nproduction = { project_id = "prodref" }'],
    ["an inline table of remotes", 'remotes = { production = { project_id = "prodref" } }'],
  ])("is refused when it cannot be compared, because production has %s", async (_what, remotes) => {
    await expect(build("preview", "https://testref.supabase.co", remotes)).rejects.toThrow(
      "cannot read the project_id",
    );
  });

  it.each([
    ["no production", ""],
    ["production in a comment", '# [remotes.production]\n# project_id = "prodref"'],
    ["only a preview", '[remotes.preview]\nproject_id = "prodref"'],
    ["the placeholder", '[remotes.production]\nproject_id = "<FILL_IN_PROD_REF>"'],
  ])("is not compared when the config has %s", async (_what, remotes) => {
    await expect(build("preview", "https://prodref.supabase.co", remotes)).resolves.toBeDefined();
  });

  it("can be another one, and production uses its own", async () => {
    await expect(build("preview", "https://testref.supabase.co")).resolves.toBeDefined();
    await expect(build("production", "https://prodref.supabase.co")).resolves.toBeDefined();
  });

  it("stops production, and nothing else, with all that is left to change", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    const buildNewProject = (environment: string) =>
      build(environment, "https://testref.supabase.co", "", "new-app");
    await expect(buildNewProject("production")).rejects.toThrow(
      /not ready for production[^]*\[remotes\.production\][^]*NEXT_PUBLIC_TURNSTILE_SITE_KEY/,
    );
    await expect(buildNewProject("preview")).resolves.toBeDefined();
    await expect(buildNewProject("")).resolves.toBeDefined();
  });

  it("writes the Vercel environment in the browser code, which cannot read it otherwise", async () => {
    const { default: config } = await build("production", "https://prodref.supabase.co");
    expect(config.env?.VERCEL_ENV).toBe("production");
  });
});

describe("next.config dev toolbar", () => {
  const LOCAL_TOOLS = "[studio]\nport = 54373\n\n[local_smtp]\nport = 54374\nsmtp_port = 54375\n";
  const load = (settings: Record<string, string>) => {
    for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value);
    return build("", "http://127.0.0.1:54371", LOCAL_TOOLS);
  };

  it("is on in a local copy, with the Mailpit and the Studio of its own ports", async () => {
    const { default: config } = await load({ NODE_ENV: "development" });
    expect(config.env).toMatchObject({
      DEV_TOOLBAR_PLACE: "local",
      DEV_TOOLBAR_EMAILS_URL: "http://127.0.0.1:54374",
      DEV_TOOLBAR_DATABASE_URL: "http://127.0.0.1:54373",
    });
  });

  it("is on in a preview that turned it on, with no address of a local tool", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TEST_USER_SIGN_IN", "true");
    const { default: config } = await build("preview", "https://testref.supabase.co", LOCAL_TOOLS);
    expect(config.env?.DEV_TOOLBAR_PLACE).toBe("preview");
    expect(config.env).not.toHaveProperty("DEV_TOOLBAR_EMAILS_URL");
    expect(config.env).not.toHaveProperty("DEV_TOOLBAR_DATABASE_URL");
  });

  it("is off in a preview that did not", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { default: config } = await build("preview", "https://testref.supabase.co", LOCAL_TOOLS);
    expect(config.env?.DEV_TOOLBAR_PLACE).toBe("");
  });

  it("is off in a production build, and a variable of the shell does not turn it on", async () => {
    const { default: config } = await load({ NODE_ENV: "production", DEV_TOOLBAR_PLACE: "local" });
    expect(config.env?.DEV_TOOLBAR_PLACE).toBe("");
  });

  it.each([
    ["production", "production"],
    ["", "production"],
  ])("stops a production build that may sign in test users, on Vercel %j", async (vercel, node) => {
    vi.stubEnv("NODE_ENV", node);
    vi.stubEnv("TEST_USER_SIGN_IN", "false");
    await expect(build(vercel, "https://prodref.supabase.co")).rejects.toThrow("TEST_USER_SIGN_IN");
  });
});

describe("next.config build", () => {
  it("tells an open page which build the server runs, with the value written in its own code", async () => {
    const build = nextConfig.env?.NEXT_PUBLIC_BUILD_ID;
    const response = await responseFor({ url: "https://app.example.com/favicon.ico", nextConfig });
    expect(build).toBeTruthy();
    expect(response.headers.get("X-Build-Id")).toBe(build);
  });
});
