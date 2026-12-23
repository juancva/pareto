import { PASSWORD, createUser, databaseLog, faults, mailCount, mailTo, newEmail, sleep, sql, until } from "../backend.mjs";
import { dropLive, consentsOf, currentVersions, nativeBubbleBlocked, openLegal, publishLegal, saveAppName, signedIn, signedInAdmin, userMenu } from "../actions.mjs";

const NEUTRAL_RESET = "is associated with an account, you'll receive a password reset link";
const CALLBACK_TEXT = {
  denied: "Access was denied. Please try signing in again.",
  unavailable: "This service is unavailable. Please try again later.",
  incomplete: "The link you followed is incomplete. Please request a new one.",
};
const email = 'input[name="email"]';
const password = 'input[name="password"]';
const confirmPassword = 'input[name="confirmPassword"]';

async function fillSignUp(page, address) {
  await page.open("/sign-up");
  await page.see("Create a new account");
  await sleep(500);
  await page.fill(email, address);
  await page.fill(password, PASSWORD);
  await page.fill(confirmPassword, PASSWORD);
}

function emailRequestWalk({ id, path, before, button, done, endpoint }) {
  return {
    id,
    rows: ["S5", "U11"],
    async run({ make, check, note }) {
      const page = make();
      const ask = async (address) => {
        await page.open(path);
        await sleep(600);
        if (before) await page.click(before);
        await sleep(300);
        await page.fill(email, address);
        await page.click(button);
      };
      const user = await createUser("request");
      await ask(user.email);
      await page.see(done);
      const sent = await page.text();
      await page.shot("sent");
      check("the email arrives", (await mailTo(user.email)).Subject);

      await faults.add({ id: "down", path: endpoint, status: 500, body: JSON.stringify({ code: 500, error_code: "unexpected_failure", msg: "Error sending email" }) });
      const other = await createUser("request");
      await ask(other.email);
      await page.see(done);
      await page.shot("server-failure-stays-neutral");
      const clean = (text, address) => text.replaceAll(address, "X").replace(/\d+s/g, "").replace(/\s+/g, " ");
      check("the server failure was really hit", (await faults.hits()).length > 0);
      check("a server failure shows the same text as a success", clean(await page.text(), other.email) === clean(sent, user.email), { failed: await page.text(), sent });
      const posted = await page.js("performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /ingest|posthog|sentry|log/.test(n) && !/logo|login/.test(n))");
      note("requests that carry the hidden failure (PostHog is off here)", posted);

      await faults.clear();
      await faults.add({ id: "cut", path: endpoint, abort: true });
      await ask(other.email);
      await page.see("Network error. Check your connection and try again.");
      await page.shot("network-failure");
      check("a network failure is told and the form stays", await page.has(email));

      await faults.clear();
      await faults.add({ id: "limit", path: endpoint, status: 429, body: JSON.stringify({ code: 429, error_code: "over_request_rate_limit", msg: "too many" }) });
      await ask(other.email);
      await page.see("Too many attempts. Please wait a moment and try again.");
      await page.shot("rate-limited");
      check("a rate limit is told and the form stays", await page.has(email));
    },
  };
}

export const walks = [
  {
    id: "first-visit",
    rows: ["U10", "extra:cookie banner"],
    async run({ make, check }) {
      const page = make();
      await page.start();
      await page.run(["open", `${process.env.APP_URL}/login`]);
      await until("the cookie banner", () => page.has('[aria-label="Cookie consent"]'));
      await page.shot("banner");
      await page.press('[aria-label="Cookie consent"] button:first-of-type');
      await sleep(600);
      await page.shot("banner-answered");
      check("answering the banner does not mark the untouched form as wrong", !(await page.seesNow("Email is required")));
    },
  },
  {
    id: "login",
    rows: ["N45", "U10"],
    async run({ make, check }) {
      const page = make();
      await page.open("/login");
      await page.see("Enter your email below");
      const facts = await page.shot("empty");
      check("one h1", facts.h1.length === 1, facts.h1);
      const forms = await nativeBubbleBlocked(page);
      check("the browser bubble is off", forms.every(({ noValidate, required }) => noValidate || required === 0), forms);
      await page.click("Login");
      await page.see("Email is required");
      await page.see("Password is required");
      await page.shot("required");
      await page.fill(email, "not-an-email");
      await page.click("Login");
      await page.see("Please enter a valid email");
      await page.shot("bad-email");
      const user = await createUser("login");
      await page.fill(email, user.email);
      await page.fill(password, "Wrong-password-1");
      await page.click("Login");
      await page.see("Invalid email or password.");
      await page.shot("wrong-password");
      check("stays on login", (await page.url()).startsWith("/login"));
    },
  },
  {
    id: "form-validation",
    rows: ["U10"],
    async run({ make, check }) {
      const page = make();
      await page.open("/sign-up");
      await sleep(600);
      await page.press("#terms");
      await page.click("Sign up");
      await page.see("Email is required");
      await page.see("Please confirm your password");
      await page.shot("sign-up-required");
      await page.fill(email, "not-an-email");
      await page.fill(password, "short");
      await page.fill(confirmPassword, "other");
      await page.click("Sign up");
      await page.see("Please enter a valid email");
      await page.see("Password does not meet all requirements");
      await page.see("Passwords do not match");
      await page.shot("sign-up-bad-values");
      check("sign-up shows the app messages", true);
      await page.open("/forgot-password");
      await sleep(600);
      await page.fill(email, "not-an-email");
      await page.click("Send reset email");
      await page.see("Please enter a valid email");
      await page.shot("forgot-bad-email");
      check("forgot password shows the app message", true);
      await page.open("/login");
      await sleep(600);
      await page.click("Sign in without password");
      await sleep(300);
      await page.fill(email, "not-an-email");
      await page.click("Send magic link");
      await page.see("Please enter a valid email");
      await page.shot("magic-link-bad-email");
      check("magic link shows the app message", true);
    },
  },
  {
    id: "login-with-session",
    rows: ["N45"],
    async run({ make, check }) {
      const { page } = await signedIn(make, "member");
      await page.open("/login");
      check("a member goes to the portal", (await page.at("/portal/dashboard")) === "/portal/dashboard");
      await page.shot("member-home");
      await page.open("/login?return-url=%2Fportal%2Faccount%2Fsecurity");
      check("the return url is kept", (await page.at("/portal/account/security")).startsWith("/portal/account/security"));
      const { page: admin } = await signedInAdmin(make, "admin");
      await admin.open("/login");
      check("an admin goes to the admin panel", (await admin.at("/admin/dashboard")) === "/admin/dashboard");
      await admin.shot("admin-home");
    },
  },
  emailRequestWalk({ id: "forgot-password", path: "/forgot-password", button: "Send reset email", done: NEUTRAL_RESET, endpoint: "/auth/v1/recover" }),
  emailRequestWalk({ id: "magic-link", path: "/login", before: "Sign in without password", button: "Send magic link", done: "Check your inbox", endpoint: "/auth/v1/otp" }),
  {
    id: "magic-link-expiry-text",
    rows: ["S5"],
    devices: ["desktop"],
    async run({ make, check }) {
      const page = make();
      const user = await createUser("expiry");
      await page.open("/login");
      await sleep(600);
      await page.click("Sign in without password");
      await page.fill(email, user.email);
      await page.click("Send magic link");
      await page.see("Check your inbox");
      const said = (await page.text()).match(/expires in ([^.]+)/)?.[0];
      const mail = ((await mailTo(user.email)).Text ?? "").match(/(expires?|valid)[^.\n]*/i)?.[0];
      check("the screen and the email say the same lifetime as otp_expiry = 3600", /60 minutes|1 hour|one hour/.test(said) && !/10 minutes/.test(mail), { screen: said, email: mail });
    },
  },
  {
    id: "failed-sign-up-leaves-a-trace",
    rows: ["S4", "E1"],
    async run({ make, check, note }) {
      const page = make();
      const address = newEmail("broken");
      sql(`create or replace function public.walk_break_profile() returns trigger language plpgsql as $$ begin if new.email like 'walk-broken-%' then raise exception 'forced failure of the walk'; end if; return new; end $$; drop trigger if exists walk_break_profile on public.profiles; create trigger walk_break_profile before insert on public.profiles for each row execute function public.walk_break_profile()`);
      try {
        await fillSignUp(page, address);
        await page.press("#terms");
        await page.click("Sign up");
        await until("an error on the form", async () => page.js("[...document.querySelectorAll('form [role=alert], form [data-slot=alert]')].some((el) => el.innerText.trim().length > 0)"), 20_000);
        await page.shot("sign-up-failed");
        note("what the person reads", await page.js("[...document.querySelectorAll('form [role=alert], form [data-slot=alert]')].map((el) => el.innerText).filter(Boolean)"));
      } finally {
        sql("drop trigger if exists walk_break_profile on public.profiles; drop function if exists public.walk_break_profile()");
      }
      check("no account is left", sql(`select count(*) from auth.users where email='${address}'`) === "0");
      const trace = databaseLog().split("\n").filter((line) => line.includes("auto_create_profile failed"));
      note("trace", trace.slice(-1));
      check("the failure is in the database log after the rollback", trace.length > 0);
      await page.click("Sign up");
      await page.at("/portal");
      await page.shot("second-try-works");
      check("a second try creates the account", sql(`select count(*) from auth.users where email='${address}'`) === "1");
    },
  },
  {
    id: "sign-up-with-terms",
    rows: ["N94"],
    async run({ make, check }) {
      const page = make();
      const address = newEmail("signup");
      await fillSignUp(page, address);
      await page.click("Sign up");
      await page.see("You must accept the terms of service and privacy policy to continue.");
      await sleep(1500);
      await page.shot("terms-not-accepted");
      check("without the terms: it says what is missing and creates nothing", (await page.url()).startsWith("/sign-up") && sql(`select count(*) from auth.users where email='${address}'`) === "0");
      check("the box is marked as wrong", (await page.js("document.querySelector('#terms').getAttribute('aria-invalid')")) === true || (await page.js("document.querySelector('#terms').getAttribute('aria-invalid')")) === "true");
      await page.press("#terms");
      await sleep(300);
      await page.shot("terms-accepted");
      await page.click("Sign up");
      await page.at("/portal/dashboard");
      await page.shot("first-dashboard");
      const id = sql(`select id from auth.users where email='${address}'`);
      const saved = await until("the consent", async () => consentsOf(id), 10_000).catch(() => "");
      check("the consent has the versions shown", saved === currentVersions(), { saved, current: currentVersions() });
      const audit = sql(`select count(*) from public.audit_logs where user_id='${id}' and action='signup'`);
      check("one signup entry in the audit log", audit === "1", audit);
      const taken = make();
      await fillSignUp(taken, address);
      await taken.press("#terms");
      await taken.click("Sign up");
      await until("an error", () => taken.js("[...document.querySelectorAll('form [role=alert], form [data-slot=alert]')].some((el) => el.innerText.trim())"));
      await taken.shot("address-in-use");
      check("an address in use is refused", (await taken.url()).startsWith("/sign-up"));
    },
  },
  {
    id: "terms-published-while-open",
    rows: ["N94", "extra:sign-up terms box"],
    async run({ make, check }) {
      sql("update public.legal_pages set is_published=false where slug in ('terms','privacy')");
      const { page: admin } = await signedInAdmin(make, "publisher");
      try {
        await publishLegal(admin, "privacy", " Edited by a walk.");
        await openLegal(admin, "terms");
        const page = make();
        await page.open("/sign-up");
        await page.see("Create a new account");
        await sleep(1500);
        check("no terms box while a page is unpublished", !(await page.has("#terms")));
        await page.shot("no-box");
        await admin.run(["click", ".ProseMirror"]);
        await admin.run(["press", "Control+End"]);
        await admin.run(["keyboard", "type", " Published by a walk."]);
        await admin.click("Save");
        await admin.see("Terms of Service saved.");
        await until("the terms box without a reload", () => page.has("#terms"), 20_000);
        await page.shot("box-appeared");
        check("the box appears in the open form", true);
        await page.press("#terms");
        await sleep(300);
        const isTicked = () => page.js("document.querySelector('#terms').getAttribute('data-state')");
        check("it can be ticked", (await isTicked()) === "checked", await isTicked());
        await publishLegal(admin, "terms", " A second version.");
        await until("the tick to go", async () => (await isTicked()) === "unchecked", 20_000);
        await page.shot("tick-removed-by-new-version");
        check("a new version removes the tick", true);
      } finally {
        sql("update public.legal_pages set is_published=true where slug in ('terms','privacy')");
      }
    },
  },
  {
    id: "second-live-change-while-signed-out",
    rows: ["N39", "extra:live /login"],
    devices: ["desktop"],
    async run({ make, check, note }) {
      const { page: admin } = await signedInAdmin(make, "names");
      const page = make();
      await page.open("/login");
      await sleep(3000);
      const served = async (headers) => {
        const response = await fetch(`${process.env.APP_URL}/login`, { headers });
        const body = await response.text();
        return `${response.headers.get("x-nextjs-cache")}:${body.match(/Sample \d/)?.[0] ?? "Pareto"}`;
      };
      const late = [];
      for (const name of ["Sample 1", "Sample 2", "Sample 3"]) {
        await saveAppName(admin, name);
        const timeline = [];
        for (let second = 0; second < 24; second += 4) {
          timeline.push({ second, open: await page.js("document.title"), refreshes: await page.js("performance.getEntriesByType('resource').filter((e) => e.name.includes('_rsc')).length") });
          await sleep(4000);
        }
        const now = await page.js("document.title");
        if (!String(now).includes(name)) late.push(name);
        note(name, { timeline, html: await served({}), rsc: await served({ rsc: "1" }) });
      }
      await page.shot("after-three-changes");
      check("every change reaches the open page in 24 seconds", late.length === 0, { late });
      await page.open("/login");
      check("a reload shows the last name", String(await page.js("document.title")).includes("Sample 3"), await page.js("document.title"));
      await saveAppName(admin, "Pareto");
    },
  },
  {
    id: "sign-up-right-after-new-terms",
    rows: ["N94"],
    async run({ make, check, note }) {
      const { page: admin } = await signedInAdmin(make, "terms-twice");
      const warm = make();
      await warm.open("/sign-up");
      await publishLegal(admin, "terms", " First of two.");
      await sleep(4000);
      await publishLegal(admin, "terms", " Second of two.");
      await sleep(4000);
      const page = make();
      const address = newEmail("after-terms");
      await fillSignUp(page, address);
      await page.press("#terms");
      await sleep(300);
      await page.click("Sign up");
      await page.at("/portal/dashboard");
      await page.shot("inside");
      const id = sql(`select id from auth.users where email='${address}'`);
      const saved = await until("the consent", () => consentsOf(id), 10_000).catch(() => "");
      note("versions", { saved, current: currentVersions() });
      check("a sign-up on a freshly opened form keeps its consent", saved === currentVersions(), { saved, current: currentVersions() });
    },
  },
  ...[
    { id: "sign-up-on-a-form-open-during-two-versions", isOpenBefore: true },
    { id: "sign-up-as-first-visitor-after-new-terms", isOpenBefore: false },
  ].map(({ id, isOpenBefore }) => ({
    id,
    rows: ["N94"],
    async run({ make, check, note }) {
      const { page: admin } = await signedInAdmin(make, "terms-stale");
      const page = make();
      const address = newEmail("stale-terms");
      await fetch(`${process.env.APP_URL}/sign-up`);
      await sleep(1500);
      await fetch(`${process.env.APP_URL}/sign-up`);
      if (isOpenBefore) {
        await fillSignUp(page, address);
        await sleep(2500);
        await publishLegal(admin, "terms", " One version.");
        await sleep(6000);
      } else {
        await page.open("/legal/terms");
        await page.run(["open", "about:blank"]);
      }
      await publishLegal(admin, "terms", " Another version.");
      await sleep(isOpenBefore ? 12_000 : 1000);
      if (!isOpenBefore) await fillSignUp(page, address);
      await page.press("#terms");
      await sleep(300);
      check("the box is ticked when the person signs up", (await page.js("document.querySelector('#terms').getAttribute('data-state')")) === "checked");
      await page.shot("before-signing-up");
      await page.click("Sign up");
      await page.at("/portal/dashboard");
      await sleep(5000);
      await page.shot("inside");
      const saved = consentsOf(sql(`select id from auth.users where email='${address}'`));
      note("versions", { saved, current: currentVersions() });
      check("the person who ticked the box has a stored consent", saved === currentVersions(), { saved, current: currentVersions() });
    },
  })),
  {
    id: "sign-up-on-stale-terms",
    rows: ["N94", "N149"],
    async run({ make, check, note }) {
      const { page: admin } = await signedInAdmin(make, "terms-cut");
      const page = make();
      const address = newEmail("cut-terms");
      await fillSignUp(page, address);
      await sleep(2500);
      note("connections cut", await dropLive(page));
      await publishLegal(admin, "terms", " Published while the page was cut.");
      await sleep(3000);
      await page.press("#terms");
      await sleep(300);
      await page.click("Sign up");
      await page.see("The terms changed while this page was open. Read them before you continue.");
      await sleep(1500);
      await page.shot("refused");
      check("no account on old terms", sql(`select count(*) from auth.users where email='${address}'`) === "0");
      check("the tick is gone", (await page.js("document.querySelector('#terms').getAttribute('data-state')")) === "unchecked");
      check("the typed email stays", (await page.js(`document.querySelector('${email}').value`)) === address);
      await page.press("#terms");
      await sleep(300);
      await page.click("Sign up");
      await page.at("/portal/dashboard");
      await sleep(3000);
      await page.shot("inside");
      const saved = consentsOf(sql(`select id from auth.users where email='${address}'`));
      check("the second acceptance is stored with the new version", saved === currentVersions(), { saved, current: currentVersions() });
    },
  },
  {
    id: "public-pages",
    rows: ["P27", "extra:/", "extra:/legal"],
    async run({ make, check }) {
      const page = make();
      for (const [name, path, text] of [
        ["home", "/", "Pareto"],
        ["terms", "/legal/terms", "Terms"],
        ["privacy", "/legal/privacy", "Privacy"],
        ["not-found", "/legal/nope", "not"],
      ]) {
        await page.open(path);
        await page.see(text);
        const facts = await page.shot(name);
        check(`${name}: one h1`, facts.h1.length === 1, facts.h1);
        if (name === "terms" || name === "privacy") {
          const width = await page.js("document.querySelector('main').getBoundingClientRect().width");
          check(`${name}: the column keeps its full width`, width >= Math.min(672, facts.clientWidth) - 1, width);
        }
        check(`${name}: no horizontal scroll`, facts.scrollWidth <= facts.clientWidth, facts.wide);
      }
      const { page: member } = await signedIn(make, "home");
      await member.open("/");
      await member.see("Pareto");
      await member.shot("home-signed-in");
      await member.open("/portal/nothing-here");
      await sleep(800);
      await member.shot("not-found-signed-in");
    },
  },
  {
    id: "logout",
    rows: ["extra:logout"],
    async run({ make, check }) {
      const { page } = await signedIn(make, "logout");
      await page.press(userMenu);
      await sleep(400);
      await page.shot("user-menu");
      const names = await page.js("document.querySelector('[role=menu]').innerText");
      check("the menu says the email once", (names.match(/@example\.com/g) ?? []).length === 1, names);
      await page.click("Log out", { role: "menuitem" }).catch(() => page.click("Sign out", { role: "menuitem" }));
      await page.at("/login");
      await page.shot("after-logout");
      await page.open("/portal/dashboard");
      check("the portal asks for login again", (await page.at("/login")).startsWith("/login"));
    },
  },
  {
    id: "callback-without-a-code",
    rows: ["new:/callback refusals"],
    async run({ make, check }) {
      const page = make();
      for (const [name, query, reason, text] of [
        ["access-denied", "?error=access_denied", "access_denied", CALLBACK_TEXT.denied],
        ["server-error", "?error=server_error", "unavailable", CALLBACK_TEXT.unavailable],
        ["no-parameters", "", "invalid-params", CALLBACK_TEXT.incomplete],
      ]) {
        await page.open(`/callback${query}`);
        await page.at("/error");
        const url = await page.url();
        check(`${name}: the reason is ${reason}`, url === `/error?reason=${reason}`, url);
        await page.see(text);
        await page.shot(name);
      }
    },
  },
  {
    id: "error-page",
    rows: ["U12", "E1"],
    async run({ make, check }) {
      const page = make();
      for (const [name, query, text] of [
        ["otp-failed", "?reason=otp-failed", "This link is invalid or has expired"],
        ["invalid-params", "?reason=invalid-params", "link"],
        ["oauth-failed", "?reason=oauth-failed", "went wrong"],
        ["unavailable", "?reason=unavailable", "This service is unavailable. Please try again later."],
        ["unknown", "?reason=%3Cb%3Ex", "Something went wrong"],
      ]) {
        await page.open(`/error${query}`);
        await page.see(text);
        await page.shot(name);
        const space = await page.js("(() => { const card = document.querySelector('[data-slot=card]').getBoundingClientRect(); const body = document.querySelector('[data-slot=card-content]'); const first = [...body.querySelectorAll('*')].filter((el) => el.getBoundingClientRect().width > 2 && el.getBoundingClientRect().height > 2).map((el) => el.getBoundingClientRect()); return { top: Math.min(...first.map((r) => r.top)) - card.top, left: Math.min(...first.map((r) => r.left)) - card.left, bottom: card.bottom - Math.max(...first.map((r) => r.bottom)) }; })()");
        check(`${name}: the card has the same space above and below`, Math.abs(space.top - space.bottom) <= 2, space);
        check(`${name}: no resend form`, !(await page.has(email)));
      }
      await page.open("/error?reason=confirmation-expired");
      await page.see("Send a new link");
      check("resend form without a checkbox", !(await page.has("[role=checkbox]")));
      await page.click("Send a new link");
      await page.see("Email is required");
      await page.shot("resend-form-required");
      const nobody = newEmail("nobody");
      await page.fill(email, nobody);
      await page.click("Send a new link");
      await page.see("has an account that is not confirmed yet, a new link is on its way");
      await page.shot("resend-unknown-address");
      check("nothing is sent to an unknown address", (await mailCount(nobody)) === 0);
    },
  },
];

