import { spawn } from "node:child_process";
import { openSync } from "node:fs";
import { PASSWORD, actionLink, backdate, createUser, sleep, until } from "../backend.mjs";

async function withDevServer(run) {
  const log = openSync("walk-output/dev-server.log", "a");
  const server = spawn("pnpm", ["--filter", "@repo/web", "exec", "next", "dev", "-p", "3001"], {
    stdio: ["ignore", log, log],
    detached: true,
    env: { ...process.env, PORT: "3001", TZ: "Asia/Tokyo", NEXT_PUBLIC_SITE_URL: process.env.APP_URL, NEXT_PUBLIC_OBSERVABILITY_ENABLED: "false" },
  });
  try {
    await until("the development server", () => fetch("http://localhost:3001/login").then((r) => r.ok, () => false), 90_000);
    await run("http://localhost:3001");
  } finally {
    process.kill(-server.pid);
  }
}

export const walks = [
  {
    id: "console-in-development",
    rows: ["N47"],
    devices: ["desktop"],
    async run({ make, check, note }) {
      const user = await createUser("console");
      const link = await actionLink("magiclink", user.email);
      await withDevServer(async (origin) => {
        const page = make();
        await page.start();
        for (const path of ["/login", "/legal/terms", "/sign-up"]) {
          await page.run(["open", `${origin}${path}`], 60_000);
          await sleep(4000);
        }
        await page.run(["open", `${origin}${link}`], 60_000);
        await sleep(4000);
        await page.shot("confirm-in-development");
        const log = `${await page.run(["console"])}\n${await page.run(["errors"])}`;
        note("console of the development build", log.slice(-1500));
        check("no console error about a script tag", !/script tag/i.test(log), log.slice(-1500));
        check("no console error at all", !/\[error\]/i.test(log), log.slice(-1500));
      });
    },
  },
  {
    id: "hydration-in-development",
    rows: ["S13", "N157"],
    async run({ make, check, note, device }) {
      const user = await createUser("hydration", { role: "admin", name: ["Ada", "Admin"] });
      const old = await createUser("hydration-old");
      backdate(old.id, "2026-11-10 03:30:00+00");
      await withDevServer(async (origin) => {
        const page = make();
        await page.open(`${origin}/login`);
        await sleep(6000);
        await page.fill('input[name="email"]', user.email);
        await page.fill('input[name="password"]', PASSWORD);
        await page.click("Login");
        await until("to leave /login", async () => !(await page.url()).startsWith("/login"), 60_000);
        const slow = [];
        for (const path of [
          "/admin/dashboard",
          "/admin/users",
          `/admin/users?search=${encodeURIComponent(old.email)}`,
          "/admin/audit-logs",
          "/admin/settings/general",
          "/admin/settings/notifications",
          "/admin/settings/legal",
          "/portal/dashboard",
          "/portal/account/profile",
          "/portal/account/security",
          "/portal/account/appearance",
          "/legal/terms",
        ]) {
          await page.open(`${origin}${path}`);
          await sleep(5000);
          const facts = await page.shot(path.split("?")[0].slice(1).replaceAll("/", "-") + (path.includes("?") ? "-search" : ""));
          if (facts.skeletons > 0) slow.push(path);
        }
        if (device === "desktop") {
          await page.open(`${origin}/admin/users`);
          await sleep(5000);
          await page.press('[data-sidebar="trigger"]');
          await sleep(900);
          await page.run(["reload"], 60_000);
          await sleep(5000);
          await page.shot("sidebar-closed-after-reload");
          check("the sidebar stays closed in development", (await page.js("document.querySelector('[data-slot=sidebar][data-state]')?.dataset.state")) === "collapsed");
        }
        note("pages still loading after 5 seconds in development", slow);
        check("the zone of the browser is not the zone of the server", (await page.js("Intl.DateTimeFormat().resolvedOptions().timeZone")) === "America/Bogota", await page.js("Intl.DateTimeFormat().resolvedOptions().timeZone"));
      });
    },
  },
];
