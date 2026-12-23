import { execFileSync } from "node:child_process";
import { APP, PASSWORD, backdate, createUser, dbError, deleteUser, faults, linkIn, mailTo, newEmail, sleep, sql, until } from "../backend.mjs";
import { failRpc, findUser, openLegal, photo, rowAction, signedIn, signedInAdmin, userMenu } from "../actions.mjs";

const everyRow = () => {
  const tables = sql("select string_agg(format('%I.%I', schemaname, tablename), ',' order by 1) from (select schemaname, tablename from pg_tables where (schemaname = 'public' and tablename <> 'system_logs') or (schemaname = 'auth' and tablename in ('users', 'sessions', 'identities')) order by 1, 2) t").split(",");
  return sql(tables.map((table) => `select '${table}', count(*), md5(coalesce(string_agg(t::text, '' order by t::text), '')) from ${table} t`).join(" union all "));
};
const sidebarState = (page) => page.js("document.querySelector('[data-slot=sidebar][data-state]')?.dataset.state");

const email = 'input[name="email"]';
const password = 'input[name="password"]';
const dialog = "[role=dialog], [role=alertdialog]";
const dialogText = (page) => page.js(`[...document.querySelectorAll('${dialog}')].map((el) => el.innerText).join(' ')`).then(String);
const activeTab = (page) => page.js("document.querySelector('[role=tablist][aria-label=\"Admin settings\"] [role=tab][aria-selected=true]')?.innerText.trim()");
const valueOf = (page, selector) => page.js(`document.querySelector(${JSON.stringify(selector)})?.value`);

const WRONG_CREDENTIALS = "Invalid email or password.";

const TAB_CONTENT = {
  general: "Displayed in the browser tab, sidebar, marketing footer, and outgoing emails.",
  notifications: "Welcome email",
  legal: "Terms of Service",
};

const REQUIRED_MARKS = `(() => {
  const scope = [...document.querySelectorAll('[role=dialog], [data-slot=popover-content]')].at(-1) ?? document.querySelector('main') ?? document.body;
  return [...scope.querySelectorAll('input, textarea, [role=checkbox], [role=combobox], [role=switch]')]
    .filter((el) => el.getBoundingClientRect().width > 0 && el.getAttribute('aria-hidden') !== 'true' && el.type !== 'file')
    .map((el) => {
      const label = el.id ? document.querySelector('label[for="' + el.id + '"]') : null;
      return { label: label?.innerText.trim() ?? null, required: el.getAttribute('aria-required') === 'true', star: !!label && getComputedStyle(label, '::after').content.includes('*') };
    });
})()`;

async function checkMarks(page, check, name, required, optional = []) {
  const marks = await page.js(REQUIRED_MARKS);
  const starred = marks.filter(({ star }) => star).map(({ label }) => label);
  const plain = marks.filter(({ star }) => !star).map(({ label }) => label);
  check(`${name}: asterisk on ${required.join(", ") || "nothing"}`, required.every((label) => starred.some((each) => each.includes(label))) && starred.length === required.length, marks);
  check(`${name}: no required field without an asterisk`, marks.every(({ required: needed, star }) => needed === star), marks);
  if (optional.length > 0) check(`${name}: no asterisk on ${optional.join(", ")}`, optional.every((label) => plain.some((each) => each?.includes(label))), marks);
  await page.shot(name);
}

async function checkTallDialog(page, check, name) {
  await sleep(500);
  const read = () =>
    page.js(`(() => {
      const box = [...document.querySelectorAll('${dialog}')].at(-1);
      const rect = box.getBoundingClientRect();
      const buttons = [...box.querySelectorAll('[data-slot$=footer] button')].map((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { text: el.innerText.trim(), reachable: el === hit || el.contains(hit), top: Math.round(r.top), bottom: Math.round(r.bottom) };
      });
      return { top: Math.round(rect.top), bottom: Math.round(rect.bottom), screen: innerHeight, content: box.scrollHeight, visible: box.clientHeight, overflow: getComputedStyle(box).overflowY, buttons };
    })()`);
  const before = await read();
  await page.shot(`${name}-top`);
  check(`${name}: the dialog stays inside the screen`, before.top >= 0 && before.bottom <= before.screen, before);
  const mark = "[data-walk-box]";
  await page.js(`(() => { document.querySelectorAll('${mark}').forEach((el) => el.removeAttribute('data-walk-box')); [...document.querySelectorAll('${dialog}')].at(-1).setAttribute('data-walk-box', ''); return true })()`);
  await page.run(["scroll", "down", "3000", "--selector", mark]);
  await sleep(500);
  const after = await read();
  await page.shot(`${name}-end`);
  check(`${name}: its buttons can be reached with a scroll`, after.buttons.length > 0 && after.buttons.every(({ reachable }) => reachable), after);
  return { before, after };
}

export const walks = [
  {
    id: "settings-tabs-are-routes",
    rows: ["new:settings tabs"],
    async run({ make, check, note }) {
      const { page } = await signedInAdmin(make, "tabs");
      await page.open("/admin/settings");
      check("/admin/settings opens the first tab", (await page.at("/admin/settings/general")) === "/admin/settings/general");
      for (const [label, slug] of [["Notifications", "notifications"], ["Legal", "legal"], ["General", "general"]]) {
        await page.click(label, { role: "tab" });
        const at = await page.at(`/admin/settings/${slug}`);
        await page.see(TAB_CONTENT[slug]);
        check(`link: ${label} has its own address and is the active tab`, at === `/admin/settings/${slug}` && (await activeTab(page)) === label, [at, await activeTab(page)]);
        await page.shot(`link-${slug}`);
      }
      for (const [label, slug] of [["Legal", "legal"], ["Notifications", "notifications"]]) {
        await page.run(["back"]);
        await sleep(2000);
        check(`back button: ${label}`, (await page.url()) === `/admin/settings/${slug}` && (await activeTab(page)) === label && (await page.seesNow(TAB_CONTENT[slug])), [await page.url(), await activeTab(page)]);
      }
      await page.shot("after-back");
      await page.run(["reload"]);
      await page.see(TAB_CONTENT.notifications);
      check("reload stays on the tab", (await page.url()) === "/admin/settings/notifications" && (await activeTab(page)) === "Notifications");
      await page.shot("after-reload");
      for (const [label, slug] of [["General", "general"], ["Notifications", "notifications"], ["Legal", "legal"]]) {
        await page.open(`/admin/settings/${slug}`);
        await page.see(TAB_CONTENT[slug]);
        await sleep(1500);
        const facts = await page.shot(`direct-${slug}`);
        check(`direct address: ${label}`, facts.url === `/admin/settings/${slug}` && (await activeTab(page)) === label && facts.title.includes(label) && facts.skeletons === 0 && facts.scrollWidth <= facts.clientWidth && !facts.mainWide, facts);
      }
      await page.click("Privacy Policy", { role: "tab" });
      await page.at("subtab=privacy");
      await page.run(["reload"]);
      await until("the privacy tab after a reload", () => page.js("[...document.querySelectorAll('[role=tab][aria-selected=true]')].some((el) => el.innerText.includes('Privacy Policy'))"));
      check("the legal page inside the tab survives a reload", true);
      await page.open("/admin/settings/nope");
      await sleep(1000);
      await page.shot("unknown-tab");
      check("an unknown tab is a not found page", /not found|404/i.test(await page.text()), (await page.text()).slice(0, 300));
      await page.open("/admin/settings?tab=legal");
      await sleep(1500);
      note("an old address with ?tab=legal opens", await page.url());
      const { page: member } = await signedIn(make, "tabs-member");
      await member.open("/admin/settings/legal");
      check("a member does not enter", (await member.at("/portal/dashboard")).startsWith("/portal"));
    },
  },
  {
    id: "account-without-area-is-404",
    rows: ["new:/account"],
    async run({ make, check }) {
      const { page } = await signedIn(make, "no-account-route");
      for (const [name, path] of [["account", "/account"], ["account-profile", "/account/profile"]]) {
        await page.open(path);
        await sleep(1000);
        const facts = await page.shot(name);
        const status = await page.js(`fetch('${path}').then((r) => r.status)`);
        check(`${path} answers 404`, status === 404, status);
        check(`${path} says it is not found and does not break the screen`, /not found|404/i.test(await page.text()) && facts.scrollWidth <= facts.clientWidth, (await page.text()).slice(0, 300));
      }
      await page.open("/portal/account");
      check("/portal/account opens the profile", (await page.at("/portal/account/profile")).startsWith("/portal/account/profile"));
      await page.open("/portal/account/nope");
      await sleep(1000);
      check("an unknown account tab is a not found page", /not found|404/i.test(await page.text()), (await page.text()).slice(0, 200));
    },
  },
  {
    id: "link-popover-escape",
    rows: ["N196"],
    async run({ make, check, note }) {
      const { page } = await signedInAdmin(make, "escape");
      const counts = [];
      for (const [name, close] of [
        ["escape", () => page.run(["press", "Escape"])],
        ["escape-after-typing", () => page.run(["press", "Escape"])],
        ["save", () => page.click("Save link")],
      ]) {
        await openLegal(page, "terms");
        if (name === "escape-after-typing") {
          await page.run(["click", ".ProseMirror"]);
          await page.run(["press", "Control+End"]);
          await page.run(["keyboard", "type", " Some text."]);
        }
        await page.press('[aria-label="Link"]');
        await sleep(600);
        if (name === "save") {
          await page.fill("#rich-text-link-url", "https://example.com");
          await page.fill("#rich-text-link-text", "a link");
        }
        await page.run(["errors", "--clear"]);
        await close();
        await sleep(1200);
        const errors = await page.run(["errors"]);
        const focus = await page.js("document.activeElement.className || document.activeElement.tagName");
        counts.push({ name, errors: errors.split("\n")[0], focus, link: await page.js("document.querySelector('.ProseMirror').innerHTML.includes('https://example.com')") });
        await page.shot(name);
      }
      note("after each way of closing", counts);
      check("closing the link box throws no error", counts.every(({ errors }) => errors.trim() === ""), counts);
      check("the focus returns to the text", counts.every(({ focus }) => String(focus).includes("ProseMirror")), counts);
      check("the link is in the text", counts.at(-1).link === true, counts);
    },
  },
  {
    id: "header-menu",
    rows: ["new:header menu"],
    async run({ make, check, device }) {
      const { page, user } = await signedInAdmin(make, "header");
      await page.open("/admin/users");
      await sleep(2500);
      const triggers = () => page.js(`[...document.querySelectorAll('header [aria-label^="Open user menu"]')].filter((el) => el.getBoundingClientRect().width > 0).length`);
      const openMenu = async () => {
        if (device === "desktop" && Number(await triggers()) === 0) {
          await page.press('[data-sidebar="trigger"]');
          await sleep(900);
        }
        check("the header has one user menu", (await triggers()) === 1, await triggers());
        await page.press('header [aria-label^="Open user menu"]');
      };
      await openMenu();
      await sleep(600);
      const facts = await page.shot("open");
      const text = String(await page.js("document.querySelector('[role=menu]').innerText"));
      check("the menu has the email, Account and Log out", [user.email, "Account", "Log out"].every((part) => text.includes(part)), text);
      check("the menu fits the screen", facts.dialogOut.length === 0 && facts.scrollWidth <= facts.clientWidth, facts.dialogOut);
      await page.click("Account", { role: "menuitem" });
      check("Account opens the admin account", (await page.at("/admin/account")).startsWith("/admin/account"));
      await sleep(1000);
      await page.open("/portal/dashboard");
      await sleep(2000);
      await openMenu();
      await sleep(600);
      await page.shot("portal");
      await page.click("Admin Portal", { role: "menuitem" });
      check("Admin Portal opens the admin area", (await page.at("/admin/users")).startsWith("/admin/users"));
      await sleep(1000);
      await openMenu();
      await sleep(500);
      await page.click("Log out", { role: "menuitem" });
      check("Log out signs out", (await page.at("/login")).startsWith("/login"));
      await page.open("/admin/users");
      await page.at("/login?");
      await page.login(user.email);
      await page.open("/admin/users");
      await sleep(1500);
      if (device === "mobile") {
        await page.press('[data-sidebar="trigger"]');
        await sleep(900);
        await page.shot("sidebar-open");
      }
    },
  },
  {
    id: "required-marks",
    rows: ["N183", "new:asterisks"],
    async run({ make, check }) {
      const visitor = make();
      await visitor.open("/sign-up");
      await visitor.see("Create a new account");
      await sleep(800);
      await checkMarks(visitor, check, "sign-up", ["Email", "Password", "Confirm", "I agree to the"]);
      await visitor.open("/login");
      await sleep(800);
      await checkMarks(visitor, check, "login", ["Email", "Password"]);
      await visitor.open("/forgot-password");
      await sleep(800);
      await checkMarks(visitor, check, "forgot-password", ["Email"]);
      const { page } = await signedInAdmin(make, "marks");
      await page.open("/admin/settings/general");
      await page.see("Magic link (passwordless)");
      await sleep(800);
      await checkMarks(page, check, "app-name", ["Application name"], ["Magic link"]);
      await openLegal(page, "terms");
      await page.press('[aria-label="Link"]');
      await sleep(500);
      await checkMarks(page, check, "link-address", ["URL"], ["Text (optional)"]);
      await page.run(["press", "Escape"]);
      await page.open("/admin/account/profile");
      await until("the profile form", () => page.has("#first-name"), 20_000);
      await checkMarks(page, check, "profile", ["First name", "Last name"]);
      const target = await createUser("marks-target");
      await findUser(page, target.email);
      await rowAction(page, "Edit user");
      await until("the edit dialog", () => page.has('input[name="firstName"]'));
      await sleep(500);
      await checkMarks(page, check, "edit-user", ["First name", "Last name", "Email", "Role"]);
    },
  },
  {
    id: "tall-dialogs",
    rows: ["N183", "new:tall dialogs"],
    async run({ make, check, note, device }) {
      const height = device === "mobile" ? "480" : "420";
      const { page } = await signedInAdmin(make, "tall", { height });
      const user = await createUser("tall-target");
      await findUser(page, user.email);
      await rowAction(page, "Edit user");
      await until("the edit dialog", () => page.has('input[name="firstName"]'));
      note("edit user", await checkTallDialog(page, check, "edit-user"));
      await page.fill('input[name="email"]', newEmail("tall-new"));
      await page.click("Save changes");
      await page.see("Change email address?");
      await checkTallDialog(page, check, "confirm-email");
      await page.click("Cancel");
      await sleep(500);
      await findUser(page, user.email);
      await rowAction(page, "Reset password");
      await checkTallDialog(page, check, "reset-password");
      await page.click("Get reset link");
      await page.see("It expires in 60 minutes.");
      await sleep(500);
      const link = await page.shot("reset-link");
      check("reset-link: the dialog stays inside the screen", link.dialogOut.length === 0, link.dialogOut);
      await findUser(page, user.email);
      await rowAction(page, "Deactivate");
      await checkTallDialog(page, check, "deactivate");
      await page.open("/admin/settings/general");
      await page.press("main [role=switch]");
      await checkTallDialog(page, check, "disable-magic-link");
      await page.open("/admin/account/security");
      await page.press('[data-testid="change-password-trigger"]');
      await until("the dialog", () => page.has('input[name="currentPassword"]'));
      await page.fill(password, "short");
      await checkTallDialog(page, check, "change-password");
      await page.open("/admin/account/security");
      await page.press('[data-testid="change-email-trigger"]');
      await checkTallDialog(page, check, "change-email");
    },
  },
  {
    id: "back-to-the-page-asked-for",
    rows: ["N182", "N192"],
    async run({ make, check }) {
      const asked = "/portal/account/security";
      const landed = '[data-testid="change-email-trigger"]';
      const first = await createUser("asked-password");
      const page = make();
      await page.open(asked);
      await page.at("/login?");
      await sleep(800);
      await page.fill(email, first.email);
      await page.click("Sign in without password");
      await until("the magic link form", () => page.js("!document.querySelector('input[name=password]')"));
      check("the email stays when switching to the magic link", (await valueOf(page, email)) === first.email, await valueOf(page, email));
      await page.shot("switched-to-magic-link");
      await page.click("Use password instead");
      await until("the password form", () => page.has(password));
      check("the email stays when switching back", (await valueOf(page, email)) === first.email, await valueOf(page, email));
      await page.fill(password, PASSWORD);
      await page.click("Login");
      await until("the page asked for", () => page.has(landed), 25_000);
      check("a password opens the page asked for", (await page.url()) === asked, await page.url());
      await page.shot("password-landed");

      const second = await createUser("asked-link");
      const other = make();
      await other.open(asked);
      await other.at("/login?");
      await sleep(800);
      await other.fill(email, second.email);
      await other.click("Sign in without password");
      await sleep(400);
      await other.click("Send magic link");
      await other.see("Check your inbox");
      await other.shot("magic-link-sent");
      await other.open(linkIn(await mailTo(second.email)));
      await other.see("Sign in to your account on this device.");
      await other.click("Sign in");
      await until("the page asked for", () => other.has(landed), 25_000);
      check("a magic link opens the page asked for", (await other.url()) === asked, await other.url());
      await other.shot("magic-link-landed");

      const third = make();
      await third.login(first.email, PASSWORD, { returnUrl: "/logout" });
      await third.at("/portal/dashboard");
      await sleep(1500);
      await third.open("/portal/dashboard");
      check("a return address of /logout does not sign the person out", (await third.at("/portal/dashboard")) === "/portal/dashboard");
      const outside = make();
      await outside.login(first.email, PASSWORD, { returnUrl: "https://example.com/x" });
      check("an outside return address opens the home", (await outside.at("/portal/dashboard")) === "/portal/dashboard" && (await outside.js("location.origin")) === new URL(process.env.APP_URL).origin);

      const typed = make();
      const address = newEmail("kept");
      await typed.open(`/login?email=${encodeURIComponent(address)}`);
      await until("the email", async () => (await valueOf(typed, email)) === address);
      check("the email leaves the address bar", !(await typed.url()).includes("email="), await typed.url());
      await typed.click("Sign up", { role: "link" });
      await typed.at("/sign-up");
      await sleep(800);
      check("the email goes along to the sign-up", (await valueOf(typed, email)) === address, await valueOf(typed, email));
      check("the sign-up address bar has no email", !(await typed.url()).includes("email="), await typed.url());
    },
  },
  {
    id: "sign-in-method-dialog",
    rows: ["N183", "new:sign-in methods dialog"],
    async run({ make, check }) {
      const { page } = await signedInAdmin(make, "method");
      const visitor = make();
      await visitor.open("/login");
      await visitor.see("Sign in without password");
      await sleep(2000);
      const state = () => page.js("document.querySelector('main [role=switch]').getAttribute('data-state')");
      await page.open("/admin/settings/general");
      await until("the switch", () => page.has("main [role=switch]"), 20_000);
      check("it starts on", (await state()) === "checked", await state());
      await failRpc("upsert_app_setting");
      await page.press("main [role=switch]");
      await sleep(400);
      await page.shot("dialog");
      await page.click("Disable");
      await until("the error in the dialog", () => page.js("[...document.querySelectorAll('[role=alertdialog] [role=alert]')].some((el) => el.innerText.trim())"));
      await sleep(500);
      await page.shot("error-inside");
      check("the dialog stays open with the error inside", /went wrong|try again/i.test(await dialogText(page)), await dialogText(page));
      check("no second message outside the dialog", !(await page.seesNow("Could not update magic-link sign-in")));
      check("the switch stays on", (await state()) === "checked", await state());
      await page.click("Cancel");
      await sleep(600);
      await page.press("main [role=switch]");
      await sleep(500);
      check("the old error is gone when it opens again", !/went wrong/i.test(await dialogText(page)), await dialogText(page));
      await faults.clear();
      await page.click("Disable");
      await page.see("Magic-link sign-in disabled.");
      await until("the dialog to close", async () => !(await page.has("[role=alertdialog]")));
      check("once saved the dialog closes and the switch is off", (await state()) === "unchecked", await state());
      await page.shot("disabled");
      await until("the option to go from the open login", async () => !(await visitor.seesNow("Sign in without password")), 25_000);
      await visitor.shot("login-without-the-option");
      check("the open login page loses the option without a reload", true);
      await page.press("main [role=switch]");
      await page.see("Magic-link sign-in enabled.");
      await until("the option to come back", () => visitor.seesNow("Sign in without password"), 25_000);
      check("the open login page gets the option back: a second live change", true);
    },
  },
  {
    id: "dates-in-the-zone-of-the-viewer",
    rows: ["S13"],
    async run({ make, check, note, device }) {
      const entry = `zone-${device}`;
      sql(`insert into public.audit_logs (action, entity_type, entity_id, created_at) values ('login', 'zone', '${entry}', '2026-12-10 03:30:00+00')`);
      const old = await createUser("zone-old");
      backdate(old.id, "2026-11-10 03:30:00+00");
      for (const [zone, row, detail, day, joined] of [
        ["America/Bogota", /Dec 9, 2026, 10:30\sPM/, /Wed, Dec 9, 2026, 10:30:00\sPM/, "Dec 9, 2026", "Nov 9, 2026"],
        ["Pacific/Auckland", /Dec 10, 2026, 4:30\sPM/, /Thu, Dec 10, 2026, 4:30:00\sPM/, "Dec 10, 2026", "Nov 10, 2026"],
      ]) {
        const short = zone.split("/")[1].toLowerCase();
        const { page } = await signedInAdmin(make, short, { timeZone: zone });
        const [from, to] = zone === "America/Bogota" ? ["2026-12-09T05:00:00.000Z", "2026-12-10T04:59:59.999Z"] : ["2026-12-09T11:00:00.000Z", "2026-12-10T10:59:59.999Z"];
        await page.open(`/admin/audit-logs?entity-type=zone&date-from=${from}&date-to=${to}`);
        await sleep(2500);
        check(`${short}: the browser runs in that zone`, (await page.js("Intl.DateTimeFormat().resolvedOptions().timeZone")) === zone, await page.js("Intl.DateTimeFormat().resolvedOptions().timeZone"));
        const rows = await page.js("[...document.querySelectorAll('tbody tr')].map((el) => el.innerText)");
        check(`${short}: the row has the local day and hour`, rows.some((text) => text.includes("zone") && row.test(text)), rows.slice(0, 3));
        check(`${short}: the filter names the local day`, String(await page.js("document.querySelector('[aria-label=\"Filter by date range\"]').innerText")).trim() === `${day} - ${day}`, await page.js("document.querySelector('[aria-label=\"Filter by date range\"]').innerText"));
        await page.shot(`audit-${short}`);
        const html = String(await page.js("fetch(location.href).then((r) => r.text()).then((t) => (t.match(/Dec \\d+, 2026, \\d+:\\d+\\s[AP]M/g) ?? []).join('|'))"));
        note(`${short}: dates printed by the server, which runs in Asia/Tokyo`, html);
        await page.press("tbody tr");
        await page.see("Audit log entry");
        await sleep(500);
        check(`${short}: the detail has the local weekday and seconds`, detail.test(await page.text()), (await dialogText(page)).slice(0, 300));
        await page.shot(`detail-${short}`);
        await findUser(page, old.email);
        await sleep(800);
        if (device === "desktop") check(`${short}: an old account shows its local day`, (await page.text()).includes(joined), (await page.js("document.querySelector('tbody').innerText")));
        await page.shot(`user-${short}`);
      }
      const { page } = await signedInAdmin(make, "recent");
      const fresh = await createUser("zone-new");
      await findUser(page, fresh.email);
      if (device === "desktop") check("a new account shows how long ago", /ago|just now|now/i.test(await page.js("document.querySelector('tbody').innerText")), await page.js("document.querySelector('tbody').innerText"));
    },
  },
  {
    id: "admin-has-one-destination",
    rows: ["N13"],
    async run({ make, check }) {
      const { page, user } = await signedInAdmin(make, "root");
      for (const path of ["/admin", "/admin/"]) {
        await page.open(path);
        check(`${path} opens the dashboard`, (await page.at("/admin/dashboard")) === "/admin/dashboard", await page.url());
      }
      await sleep(1000);
      await page.shot("admin");
      const cookie = String(await page.js("document.cookie"));
      const first = await fetch(`${process.env.APP_URL}/admin`, { redirect: "manual", headers: { cookie } });
      check("the server sends /admin straight to the dashboard", first.status >= 300 && first.status < 400 && new URL(first.headers.get("location"), process.env.APP_URL).pathname === "/admin/dashboard", [first.status, first.headers.get("location")]);
      await page.open("/admin/audit-log");
      check("the old audit log address still works", (await page.at("/admin/audit-logs")).startsWith("/admin/audit-logs"));
      const { page: member } = await signedIn(make, "root-member");
      await member.open("/admin");
      check("a member goes to the portal", (await member.at("/portal/dashboard")) === "/portal/dashboard");
      await member.shot("member");
      const visitor = make();
      await visitor.open("/admin");
      await visitor.at("/login?");
      await visitor.shot("signed-out");
      await visitor.fill(email, user.email);
      await visitor.fill(password, PASSWORD);
      await visitor.click("Login");
      check("after signing in, /admin opens the same dashboard", (await visitor.at("/admin/dashboard")) === "/admin/dashboard");
    },
  },
  {
    id: "small-form-fixes",
    rows: ["N183", "N188"],
    async run({ make, check, device }) {
      const { page } = await signedInAdmin(make, "small");
      await page.open("/admin/users?role=owner&status=zzz");
      await until("rows", () => page.js("document.querySelectorAll('[aria-label=\"Row actions\"]').length > 0"), 25_000);
      await page.shot("unknown-role-in-the-address");
      check("an unknown role in the address is ignored", !(await page.seesNow("Try again")));
      const visitor = make();
      await visitor.open("/sign-up");
      await visitor.see("Create a new account");
      await sleep(600);
      await visitor.fill(password, `Ab1${"x".repeat(70)}`);
      await sleep(400);
      check("a password of 73 letters is not called strong", (await visitor.seesNow("Too long")) && !(await visitor.seesNow("Strong")));
      await visitor.shot("password-too-long");
      const nameless = await createUser("photo-only");
      sql(`update public.profiles set first_name=null, last_name=null where id='${nameless.id}'`);
      const person = make();
      await person.login(nameless.email);
      await person.open("/portal/account/profile");
      await until("the profile form", () => person.has("#first-name"), 20_000);
      await sleep(500);
      await person.run(["upload", 'input[type="file"]', photo(`${device}-only`, [30, 140, 90])]);
      await sleep(500);
      await person.click("Save changes");
      await person.see("Profile updated.");
      await person.shot("photo-without-a-name");
      check("a person without a name can save only the photo", sql(`select avatar_url is not null and first_name is null from public.profiles where id='${nameless.id}'`) === "t");
    },
  },
  {
    id: "audit-of-a-deleted-user",
    rows: ["N169"],
    async run({ make, check, note, device }) {
      const { user: gone, page: theirs } = await signedIn(make, "deleted");
      await sleep(1500);
      await theirs.run(["open", "about:blank"]);
      const type = `gone-${device}`;
      sql(`insert into public.audit_logs (action, entity_type, entity_id, user_id) values ('login', '${type}', 'by-person', '${gone.id}'), ('login', '${type}', 'by-system', null)`);
      const { page } = await signedInAdmin(make, "deleted-admin");
      const rows = () => page.js("[...document.querySelectorAll('tbody tr')].map((el) => el.innerText.replace(/\\s+/g, ' '))");
      const count = () => sql(`select count(*) from public.audit_logs where user_id='${gone.id}'`);
      await page.open(`/admin/audit-logs?entity-type=${type}`);
      await page.see(gone.email);
      await page.shot("before");
      const before = await count();
      await deleteUser(gone.id);
      await page.open(`/admin/audit-logs?entity-type=${type}`);
      await page.see("Deleted user");
      const list = await rows();
      note("the list", list);
      check("the list says Deleted user and the id", list.length === 2 && list.some((text) => text.includes(`Deleted user ${gone.id}`)), list);
      check("the system entry still says System", list.some((text) => text.includes("System") && !text.includes("Deleted user")), list);
      check("the address of the deleted user is gone", !(await page.seesNow(gone.email)));
      check("no audit row was lost", Number(before) >= 2 && (await count()) === before, { before, after: await count() });
      const facts = await page.shot("list");
      check("no sideways scroll", facts.scrollWidth <= facts.clientWidth);
      for (const [name, match, expected] of [
        ["person", "Deleted user", ["Deleted user", gone.id]],
        ["system", "System", ["System"]],
      ]) {
        await page.js(`[...document.querySelectorAll('tbody tr')].find((el) => el.innerText.includes(${JSON.stringify(match)})).click()`);
        await page.see("Full details for this audit entry");
        await sleep(600);
        const text = await dialogText(page);
        check(`the detail of the ${name} entry`, expected.every((part) => text.includes(part)) && (name === "person" || !text.includes("Deleted user")), text.slice(0, 300));
        await page.shot(`detail-${name}`);
        await page.run(["press", "Escape"]);
        await sleep(700);
      }
    },
  },
  {
    id: "search-without-accents",
    rows: ["new:accent search", "N195"],
    async run({ make, check, note }) {
      const person = await createUser("accent", { name: ["Zoraida", "Martínez"] });
      const { page } = await signedInAdmin(make, "accent-admin");
      const total = sql("select count(*) from public.profiles where deleted_at is null and last_name = 'Martínez'");
      for (const [name, typed] of [["plain", "martinez"], ["accented", "Martínez"]]) {
        await page.open("/admin/users");
        await sleep(1500);
        await page.fill('main input[type="search"], main input[placeholder^="Search by name"]', typed);
        await page.at(`search=${encodeURIComponent(typed)}`);
        await page.see(person.email);
        await sleep(800);
        const rows = await page.js("[...document.querySelectorAll('tbody tr')].map((el) => el.innerText.replace(/\\s+/g, ' '))");
        note(`${name}: first rows`, rows.slice(0, 2));
        check(`${name}: every row is a Martínez`, rows.length > 0 && rows.every((text) => text.includes("Martínez")), rows);
        check(`${name}: it counts them all`, (await page.text()).replaceAll(",", "").includes(`of ${total} results`), { total, text: String(await page.text()).match(/Showing.*/)?.[0] });
        await page.shot(name);
      }
    },
  },
  {
    id: "auth-is-down",
    rows: ["N170"],
    forcedErrors: /AuthRetryableFetchError|Failed to load resource/,
    async run({ make, check, note, device }) {
      const { page } = await signedInAdmin(make, "outage");
      const saved = () => sql("select value from public.app_settings where key='app_name'");
      const before = saved();
      for (const [name, rule] of [
        ["answers-503", { status: 503, body: dbError }],
        ["does-not-answer", { abort: true }],
      ]) {
        await page.open("/admin/settings/general");
        await until("the app name field", () => page.js("!!document.querySelector('#app-name') && !document.querySelector('#app-name').disabled"), 20_000);
        await page.fill("#app-name", `Outage ${name} ${device}`);
        const logged = Number(sql("select coalesce(max(id), 0) from public.system_logs"));
        const earlier = (await faults.hits()).length;
        await faults.add({ id: "auth", path: "^/auth/v1/", ...rule });
        await page.click("Save");
        await sleep(6000);
        const text = await page.text();
        const hits = (await faults.hits()).slice(earlier).filter(({ id }) => id === "auth");
        check(`${name}: the failure was hit by the server`, hits.some(({ browser }) => !browser), hits.slice(0, 5));
        check(`${name}: it does not ask to sign in again`, !/log in again|sign in again|session (has )?expired/i.test(text) && (await page.url()).startsWith("/admin/settings/general"), { url: await page.url(), text: text.slice(0, 400) });
        check(`${name}: it says that the service is down`, text.includes("This service is unavailable"), text.slice(0, 600));
        check(`${name}: nothing was saved`, saved() === before, saved());
        await page.shot(name);
        await faults.clear("auth");
        const log = sql(`select source || ' | ' || message || ' | ' || coalesce(context->>'code', 'none') from public.system_logs where id > ${logged} and source like 'action-guards%'`);
        note(`${name}: log`, log);
        check(`${name}: the log has the outage once`, log.split("\n").length === 1 && log.endsWith("| unavailable"), log);
      }
      await page.click("Save");
      await page.see("App name updated.");
      check("after the outage the same form saves", saved() !== before, saved());
      await page.shot("saved-after");
      await page.open("/admin/settings/general");
      await sleep(1500);
      await page.fill("#app-name", "Pareto");
      await page.click("Save");
      await page.see("App name updated.");
    },
  },
  {
    id: "broken-form-to-login",
    rows: ["N167"],
    devices: ["desktop"],
    async run({ check, note }) {
      await sleep(4000);
      const before = everyRow();
      const logged = Number(sql("select coalesce(max(id), 0) from public.system_logs"));
      const answer = execFileSync("curl", ["-s", "-o", "walk-output/broken-form.html", "-w", "%{http_code}", "-X", "POST", "-H", "content-type: multipart/form-data; boundary=x", "--data", "broken", `${APP}/login`], { encoding: "utf8" });
      await sleep(5000);
      const log = JSON.parse(sql(`select coalesce(json_agg(json_build_object('level', level, 'source', source, 'message', message, 'context', context)), '[]') from public.system_logs where id > ${logged}`));
      const after = everyRow();
      note("answer", answer);
      note("log rows", log);
      check("one log row", log.length === 1, log);
      note("reference, accepted without one because Next gives no digest", log[0]?.context?.reference ?? null);
      check("no data changed", after === before, after.split("\n").filter((line) => !before.includes(line)));
    },
  },
  {
    id: "toolbar-menu-first",
    rows: ["N196"],
    async run({ make, check, note }) {
      const { page } = await signedInAdmin(make, "toolbar");
      const seen = [];
      for (const [name, menu, choice, tag] of [
        ["list", "Lists", "Bullet list", "<ul"],
        ["heading", "Text styles", "Heading 3", "<h3"],
      ]) {
        await openLegal(page, "privacy");
        await page.run(["errors", "--clear"]);
        await page.press(`[aria-label="${menu}"]`);
        await sleep(400);
        await page.click(choice, { role: "menuitem" });
        await sleep(1200);
        const errors = await page.run(["errors"]);
        const [focus, first] = await page.js("[document.activeElement.className || document.activeElement.tagName, document.querySelector('.ProseMirror').firstElementChild.outerHTML.slice(0, 60)]");
        seen.push({ name, errors: errors.split("\n")[0], focus, first });
        check(`${name}: the choice is applied to the first line`, first.startsWith(tag), first);
        await page.shot(name);
      }
      note("after each choice", seen);
      check("a choice before touching the text throws no error", seen.every(({ errors }) => errors.trim() === ""), seen);
      check("the focus goes to the text", seen.every(({ focus }) => String(focus).includes("ProseMirror")), seen);
    },
  },
  {
    id: "sidebar-stays-closed",
    rows: ["N197"],
    async run({ make, check, device }) {
      const { page } = await signedInAdmin(make, "sidebar");
      await page.open("/admin/users");
      await sleep(2000);
      if (device === "mobile") {
        await page.press('[data-sidebar="trigger"]');
        await sleep(900);
        check("the menu opens", await page.has("[role=dialog] [data-sidebar=sidebar], [role=dialog][data-sidebar=sidebar]"));
        await page.run(["reload"], 60_000);
        await sleep(2000);
        check("after a reload the menu is closed", !(await page.has("[role=dialog]")));
        await page.shot("after-reload");
        return;
      }
      check("it starts open", (await sidebarState(page)) === "expanded", await sidebarState(page));
      await page.press('[data-sidebar="trigger"]');
      await sleep(900);
      check("it closes", (await sidebarState(page)) === "collapsed", await sidebarState(page));
      await page.run(["reload"], 60_000);
      await sleep(2000);
      check("after a reload it stays closed", (await sidebarState(page)) === "collapsed", await sidebarState(page));
      await page.shot("closed-after-reload");
      const html = String(await page.js("fetch(location.href).then((r) => r.text()).then((t) => /data-state=.collapsed./.test(t))"));
      check("the server already draws it closed", html === "true", html);
      await page.open("/portal/dashboard");
      await sleep(1500);
      check("the portal has it closed too", (await sidebarState(page)) === "collapsed", await sidebarState(page));
      await page.press('[data-sidebar="trigger"]');
      await sleep(900);
      await page.run(["reload"], 60_000);
      await sleep(2000);
      check("open again, it stays open", (await sidebarState(page)) === "expanded", await sidebarState(page));
      await page.shot("open-after-reload");
    },
  },
  {
    id: "editor-text-that-ends-in-a-list",
    rows: ["N196"],
    async run({ make, check, note }) {
      const { page } = await signedInAdmin(make, "list-end");
      const parts = () => page.js("[...document.querySelector('.ProseMirror').children].map((el) => el.tagName + ':' + el.innerText.trim())");
      const errorsNow = async () => (await page.run(["errors"])).split("\n")[0].trim();
      await openLegal(page, "privacy");
      await page.run(["click", ".ProseMirror"]);
      await page.run(["press", "Control+a"]);
      await page.run(["press", "Delete"]);
      await page.run(["keyboard", "type", "First line"]);
      await page.run(["press", "Enter"]);
      await page.press('[aria-label="Lists"]');
      await sleep(400);
      await page.click("Bullet list", { role: "menuitem" });
      await sleep(600);
      await page.run(["keyboard", "type", "Last item"]);
      await sleep(300);
      check("the text ends in the list", JSON.stringify(await parts()) === JSON.stringify(["P:First line", "UL:Last item"]), await parts());
      await page.click("Save");
      await page.see("Privacy Policy saved.");
      for (const [button, tag] of [["Bold", "strong"], ["Italic", "em"], ["Underline", "u"]]) {
        await openLegal(page, "privacy");
        await page.run(["errors", "--clear"]);
        await page.press(`[aria-label="${button}"]`);
        await sleep(900);
        const errors = await errorsNow();
        check(`first tap on ${button}: no error`, errors === "", errors);
        check(`first tap on ${button}: no line is added`, JSON.stringify(await parts()) === JSON.stringify(["P:First line", "UL:Last item"]), await parts());
        await page.run(["keyboard", "type", "Zed"]);
        await sleep(300);
        const html = String(await page.js("document.querySelector('.ProseMirror').innerHTML"));
        check(`first tap on ${button}: the next letters have it`, new RegExp(`<${tag}[^>]*>Zed</${tag}>`).test(html), html.slice(0, 300));
        if (button === "Bold") await page.shot("bold-first");
      }
      await openLegal(page, "privacy");
      await page.run(["errors", "--clear"]);
      await page.run(["click", ".ProseMirror li"]);
      await page.run(["press", "Control+End"]);
      await page.run(["press", "Enter"]);
      await page.run(["press", "Enter"]);
      await page.run(["keyboard", "type", "After the list."]);
      await sleep(400);
      const left = ["P:First line", "UL:Last item", "P:After the list."];
      note("after Enter twice", await parts());
      check("Enter twice leaves the list and a paragraph goes on", JSON.stringify(await parts()) === JSON.stringify(left), await parts());
      check("leaving the list throws no error", (await errorsNow()) === "");
      await page.shot("left-the-list");
      await page.click("Save");
      await page.see("Privacy Policy saved.");
      await openLegal(page, "privacy");
      check("it is the same after a reload", JSON.stringify(await parts()) === JSON.stringify(left), await parts());
    },
  },
  {
    id: "return-to-logout",
    rows: ["N192"],
    async run({ make, check }) {
      const home = { standard: "/portal/dashboard", admin: "/admin/dashboard" };
      for (const role of ["standard", "admin"]) {
        const person = await createUser(`logout-${role}`, { role });
        for (const target of ["/logout", "/logout/", "/%6cogout"]) {
          const page = make();
          await page.login(person.email, PASSWORD, { returnUrl: target });
          await sleep(2000);
          check(`${role}: a password with ${target} ends in the home`, (await page.url()) === home[role], await page.url());
          await page.run(["reload"], 60_000);
          await sleep(1500);
          check(`${role}: still signed in after ${target}`, (await page.url()) === home[role], await page.url());
          if (target === "/logout") await page.shot(`password-${role}`);
        }
        const page = make();
        await page.open("/login?return-url=%2Flogout");
        await sleep(800);
        await page.fill(email, person.email);
        await page.click("Sign in without password");
        await sleep(400);
        await page.click("Send magic link");
        await page.see("Check your inbox");
        await page.open(linkIn(await mailTo(person.email)));
        await page.see("Sign in to your account on this device.");
        await page.click("Sign in");
        await page.at(home[role]);
        await page.run(["reload"], 60_000);
        await sleep(1500);
        check(`${role}: a magic link ends in the home, signed in`, (await page.url()) === home[role], await page.url());
        await page.shot(`magic-link-${role}`);
      }
    },
  },
  {
    id: "refused-fields",
    rows: ["N183", "N188"],
    async run({ make, check, note, device }) {
      const focused = (page) => page.js("document.activeElement.name || document.activeElement.id || document.activeElement.tagName");
      const person = await createUser("refused");
      sql(`update public.profiles set first_name=null, last_name=null where id='${person.id}'`);
      const page = make();
      await page.login(person.email);
      await page.open("/portal/account/profile");
      await until("the profile form", () => page.has("#first-name"), 20_000);
      await sleep(500);
      await page.run(["upload", 'input[type="file"]', photo(`${device}-refused`, [90, 60, 200])]);
      await page.fill("#first-name", "D");
      await page.click("Save changes");
      await page.see("First name must be at least 2 characters");
      await sleep(400);
      note("focus in the profile", await focused(page));
      check("profile: the focus is on the refused name", (await page.js("document.activeElement.id")) === "first-name", await focused(page));
      check("a one-letter name is refused with the photo", sql(`select avatar_url is null and first_name is null from public.profiles where id='${person.id}'`) === "t");
      await page.shot("one-letter-name");
      await page.fill("#first-name", "Dana");
      await page.fill("#last-name", "W");
      await page.click("Save changes");
      await sleep(600);
      check("profile: only the last name is refused", (await page.seesNow("Last name must be at least 2 characters")) && !(await page.seesNow("First name must be at least 2 characters")));
      check("profile: the focus is on the refused last name", (await page.js("document.activeElement.id")) === "last-name", await focused(page));
      check("a one-letter last name saves nothing", sql(`select avatar_url is null and first_name is null and last_name is null from public.profiles where id='${person.id}'`) === "t");
      await page.shot("one-letter-last-name");
      const visitor = make();
      await visitor.open("/login");
      await sleep(800);
      await visitor.fill(email, person.email);
      await visitor.click("Login");
      await visitor.see("Password is required");
      await sleep(300);
      check("login: the focus is on the empty password", (await focused(visitor)) === "password", await focused(visitor));
      await visitor.shot("login-focus");
      await visitor.open("/sign-up");
      await sleep(800);
      await visitor.fill(email, newEmail("refused-new"));
      await visitor.fill(password, `Ab1${"x".repeat(70)}`);
      await visitor.fill('input[name="confirmPassword"]', `Ab1${"x".repeat(70)}`);
      check("73 letters: Too long, never Strong", (await visitor.seesNow("Too long")) && !(await visitor.seesNow("Strong")));
      await visitor.press("#terms");
      await visitor.click("Sign up");
      await sleep(1200);
      check("sign-up: the focus is on the refused password", (await focused(visitor)) === "password", await focused(visitor));
      check("sign-up: nothing was sent", (await visitor.url()).startsWith("/sign-up") && !(await visitor.url()).startsWith("/sign-up-success"));
      const signUpText = String(await visitor.js("document.body.innerText"));
      const limits = signUpText.match(/[^\n]*(72|expected|Too big)[^\n]*/g) ?? [];
      check("sign-up: one text about the limit, nothing raw", limits.length === 1 && limits[0].trim() === "Password must be 72 characters or fewer", limits);
      await visitor.shot("sign-up-focus");
      const wrongAnswer = async (secret) => {
        await visitor.open("/login");
        await sleep(800);
        await visitor.fill(email, person.email);
        await visitor.fill(password, secret);
        await visitor.click("Login");
        await visitor.see(WRONG_CREDENTIALS);
        await sleep(300);
        return visitor.js("[...document.querySelectorAll('[role=alert]')].map((el) => el.innerText.trim()).filter(Boolean)");
      };
      const short = await wrongAnswer("Wrong-password-1");
      const long = await wrongAnswer(`Ab1${"x".repeat(70)}`);
      note("login with a wrong password", { short, long });
      check("login: 73 letters say the same as any wrong password", long.length === 1 && JSON.stringify(long) === JSON.stringify(short), { short, long });
      check("login: 73 letters stay on the login", (await visitor.url()).startsWith("/login"));
      await visitor.shot("login-73-letters");
      const { page: admin } = await signedInAdmin(make, "refused-admin");
      const target = await createUser("refused-taken");
      const other = await createUser("refused-edited");
      await findUser(admin, other.email);
      await rowAction(admin, "Edit user");
      await sleep(700);
      await admin.fill(`[role=dialog] ${email}`, target.email);
      await admin.click("Save changes");
      await sleep(700);
      await admin.click("Change email");
      await admin.see("An account with this email already exists");
      await sleep(400);
      check("edit user: the focus is on the email in use", (await focused(admin)) === "email", await focused(admin));
      await admin.run(["press", "Escape"]);
      await admin.open("/admin/users?role=owner");
      await until("rows", () => admin.js("document.querySelectorAll('[aria-label=\"Row actions\"]').length > 0"), 25_000);
      const filters = () => admin.js("[...document.querySelectorAll('main [role=combobox]')].map((el) => el.innerText.trim())");
      check("role=owner: no error and the filter says All roles", !(await admin.seesNow("Try again")) && (await filters()).includes("All roles"), await filters());
      await admin.js("[...document.querySelectorAll('main [role=combobox]')].find((el) => el.innerText.includes('All roles')).setAttribute('data-walk', 'roles')");
      await admin.press("[data-walk=roles]");
      await sleep(500);
      await admin.click("Admin", { role: "option" });
      await admin.at("role=admin");
      await sleep(1500);
      const roles = await admin.js("[...document.querySelectorAll('tbody tr')].map((el) => el.innerText.replace(/\\s+/g, ' '))");
      check("role=owner: the filter works from there", roles.length > 0 && roles.every((text) => text.includes(" Admin")), roles);
      await admin.shot("role-owner-then-admin");
    },
  },
];
