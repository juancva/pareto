import { spawn } from "node:child_process";
import { openSync } from "node:fs";
import { NEW_PASSWORD, PASSWORD, actionLink, createUser, faults, linkIn, mailTo, newEmail, sleep, sql, until } from "../backend.mjs";
import { consentsOf, currentVersions, publishLegal, signedIn, signedInAdmin } from "../actions.mjs";

const password = 'input[name="password"]';
const confirmPassword = 'input[name="confirmPassword"]';

async function recoverySession(address) {
  const link = await actionLink("recovery", address);
  const token_hash = new URL(link, "http://x").searchParams.get("token_hash");
  const response = await fetch(`${process.env.SUPABASE_URL}/auth/v1/verify`, {
    method: "POST",
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, "content-type": "application/json" },
    body: JSON.stringify({ type: "recovery", token_hash }),
  });
  const { access_token, refresh_token } = await response.json();
  if (!access_token) throw new Error("no recovery session");
  return `/update-password#access_token=${access_token}&refresh_token=${refresh_token}&type=recovery`;
}

async function withDevServer(run) {
  const log = openSync("walk-output/dev-server.log", "a");
  const server = spawn("pnpm", ["--filter", "@repo/web", "exec", "next", "dev", "-p", "3001"], {
    stdio: ["ignore", log, log],
    detached: true,
    env: { ...process.env, PORT: "3001", NEXT_PUBLIC_SITE_URL: process.env.APP_URL, NEXT_PUBLIC_OBSERVABILITY_ENABLED: "false" },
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
    id: "recovery-by-email",
    rows: ["N44", "U10"],
    async run({ make, check }) {
      const user = await createUser("recovery");
      const page = make();
      await page.open("/forgot-password");
      await sleep(600);
      await page.fill('input[name="email"]', user.email);
      await page.click("Send reset email");
      await page.see("Check your email");
      const link = linkIn(await mailTo(user.email));
      await page.open(link);
      await page.see("Confirm it");
      const facts = await page.shot("confirm");
      check("one h1", facts.h1.length === 1, facts.h1);
      check("a recovery link asks for no terms", !(await page.seesNow("By continuing, you accept")));
      await page.click("Continue");
      await page.at("/update-password");
      await page.see("Reset your password");
      await page.shot("new-password");
      await page.click("Save new password");
      await page.see("Password is required");
      await page.see("Please confirm your password");
      await page.shot("required");
      await page.fill(password, NEW_PASSWORD);
      await page.fill(confirmPassword, "Different123");
      await page.click("Save new password");
      await page.see("Passwords do not match");
      await page.fill(confirmPassword, NEW_PASSWORD);
      await page.click("Save new password");
      await page.at("/portal/dashboard");
      await page.shot("saved-goes-home");
      check("lands on the dashboard, not on login", true);
      await page.run(["back"]);
      await sleep(3000);
      const back = await page.url();
      await page.shot("after-back");
      check("Back does not offer the password form again", !(await page.has(confirmPassword)), back);
      await page.open("/portal/dashboard");
      await page.at("/portal/dashboard");
      const again = make();
      await again.open(link);
      await again.see("Confirm it");
      await again.click("Continue");
      await again.at("/error?reason=otp-failed");
      await again.see("This link is invalid or has expired");
      await again.shot("used-link");
      check("a used link is refused", true);
      const fresh = make();
      await fresh.login(user.email, NEW_PASSWORD);
      check("the new password works", (await fresh.url()).startsWith("/portal"));
    },
  },
  {
    id: "recovery-on-a-slow-network",
    rows: ["N61"],
    async run({ make, check }) {
      const user = await createUser("slow");
      const page = make();
      await page.open("/");
      await faults.add({ id: "slow", path: "/auth/v1/user", who: "browser", delayMs: 9000 });
      await page.open(await recoverySession(user.email));
      await sleep(1500);
      const facts = await page.shot("while-checking");
      check("the slow request was really held", (await faults.hits()).some(({ id }) => id === "slow"));
      check("no 'Link expired' while checking", !(await page.seesNow("Link expired")));
      check("a loading state shows", facts.skeletons > 0, facts);
      await page.see("Save new password", 25_000);
      await page.shot("checked");
      check("then the form", true);

      await faults.clear();
      await faults.add({ id: "cut", path: "/auth/v1/user", who: "browser", abort: true });
      const other = make();
      await other.open("/");
      await other.open(await recoverySession(user.email));
      await other.see("We could not check your link", 45_000);
      await other.shot("could-not-check");
      check("a network failure is not called expired", !(await other.seesNow("Link expired")));

      await faults.clear();
      const none = make();
      await none.open("/update-password");
      await none.see("Link expired");
      await none.shot("no-session");
      check("without a session it does say expired", true);
    },
  },
  {
    id: "confirm-loading",
    rows: ["N47"],
    async run({ make, check, note }) {
      const { page } = await signedIn(make, "loading");
      const link = await actionLink("magiclink", (await createUser("loading")).email);
      await faults.add({ id: "slow", path: "/auth/v1/user", who: "server", delayMs: 7000 });
      await page.js(`setTimeout(() => location.assign(${JSON.stringify(link)}), 50) > 0`);
      await sleep(2500);
      const facts = await page.shot("skeleton").catch((error) => ({ error: error.message }));
      note("while loading", facts);
      check("a skeleton shows while /confirm loads", facts.skeletons > 0, facts);
      await page.see("Confirm it", 20_000);
      const ready = await page.shot("loaded");
      check("one h1", ready.h1.length === 1, ready.h1);
      await page.see("You are signed in as");
      check("the other session is named", true);
    },
  },
  {
    id: "confirm-kinds",
    rows: ["U12", "N47", "extra:/confirm"],
    async run({ make, check }) {
      const member = await createUser("magic");
      const page = make();
      await page.open(await actionLink("magiclink", member.email));
      await page.see("Sign in to your account on this device.");
      check("a magic link asks for no terms", !(await page.seesNow("By continuing, you accept")));
      await page.shot("magiclink");
      await page.click("Sign in");
      await page.at("/portal");
      check("the magic link signs in", true);

      const invited = newEmail("invite");
      const guest = make();
      await guest.open(await actionLink("invite", invited));
      await guest.see("Accept the invitation");
      await guest.see("By continuing, you accept the Terms of service and Privacy policy");
      await guest.shot("invite");
      const invitedId = sql(`select id from auth.users where email='${invited}'`);
      check("no consent before accepting", consentsOf(invitedId) === "", consentsOf(invitedId));
      await guest.click("Accept invitation");
      await until("to leave /confirm", async () => !(await guest.url()).startsWith("/confirm"), 20_000);
      await sleep(1500);
      await guest.shot("invite-accepted");
      check("the invited person's consent is saved", consentsOf(invitedId) === currentVersions(), consentsOf(invitedId));

      const address = newEmail("signup-link");
      const link = await actionLink("signup", address, { password: PASSWORD });
      const fresh = make();
      await fresh.open(link);
      await fresh.see("Confirm your email address to finish");
      await fresh.see("By continuing, you accept");
      await fresh.shot("signup");
      const id = sql(`select id from auth.users where email='${address}'`);
      check("no consent before the click", consentsOf(id) === "", consentsOf(id));
      await fresh.click("Confirm email");
      await fresh.at("/portal");
      await sleep(1000);
      await fresh.shot("signup-confirmed");
      check("consent after the click, with the shown versions", consentsOf(id) === currentVersions(), consentsOf(id));

      const late = make();
      await late.open(link);
      await late.click("Confirm email");
      await late.at("/error?reason=confirmation-expired");
      await late.see("Send a new link");
      await late.shot("used-signup-link");
      check("a dead confirmation can be sent again", await late.has('input[name="email"]'));

      const empty = make();
      await empty.open("/confirm");
      await empty.at("/error?reason=invalid-params");
      await empty.shot("no-parameters");
      check("a link without parameters is explained", true);
    },
  },
  {
    id: "terms-changed-on-confirm",
    rows: ["N94", "extra:terms changed"],
    async run({ make, check }) {
      const address = newEmail("changed");
      const page = make();
      const link = await actionLink("signup", address, { password: PASSWORD });
      await page.open(link);
      await page.see("By continuing, you accept");
      const { page: admin } = await signedInAdmin(make, "terms-editor");
      await publishLegal(admin, "terms", " New clause.");
      await page.see("The terms changed while this page was open. Read them before you continue.", 20_000);
      await page.shot("notice");
      await page.click("Confirm email");
      await page.at("/portal");
      await sleep(1000);
      const id = sql(`select id from auth.users where email='${address}'`);
      check("the new version is what gets saved", consentsOf(id) === currentVersions(), { saved: consentsOf(id), current: currentVersions() });
    },
  },
  {
    id: "email-change-link",
    rows: ["extra:/confirm email_change"],
    async run({ make, check }) {
      const { page, user } = await signedIn(make, "email-change");
      const target = newEmail("moved");
      await page.open("/portal/account/security");
      await page.press('[data-testid="change-email-trigger"]');
      await sleep(500);
      await page.shot("dialog");
      await page.click("Change email");
      await page.see("Current password is required");
      await page.shot("dialog-required");
      await page.fill('input[name="email"]', target);
      await page.fill('input[name="currentPassword"]', "Wrong-password-1");
      await page.click("Change email");
      await page.see("Current password is incorrect.");
      await page.shot("dialog-wrong-password");
      await page.fill('input[name="currentPassword"]', PASSWORD);
      await page.click("Change email");
      await page.see("Confirmation sent");
      await page.shot("dialog-sent");
      const link = linkIn(await mailTo(target));
      await page.open(link);
      await page.see("Confirm this address as the new email");
      await page.shot("confirm");
      await page.click("Confirm new email");
      await page.at("/portal");
      await page.shot("changed");
      check("the address changed", sql(`select email from auth.users where id='${user.id}'`) === target);
      await page.open("/portal/account/security");
      await page.see(target);
      await page.shot("security-shows-new-address");
      check("the profile has the new address too", sql(`select email from public.profiles where id='${user.id}'`) === target);
    },
  },
];
