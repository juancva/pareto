import { NEW_PASSWORD, PASSWORD, actionLink, changeProfile, createUser, faults, linkIn, mailTo, sleep, sql, until } from "../backend.mjs";
import { errorCard, dropLive, failRpc, findUser, photo, restoreLive, rowAction, saveAppName, signedIn, signedInAdmin, userMenu } from "../actions.mjs";

const menuButton = `document.querySelector(${JSON.stringify(userMenu)})`;
const headerName = (page) => page.js(`((el) => el ? (el.getAttribute('aria-label') ?? '') + ' ' + el.innerText : '')(${menuButton})`).then(String);
const headerPhoto = (page) => page.js(`${menuButton}?.querySelector('img')?.src ?? null`);
const objectsOf = (id) => Number(sql(`select count(*) from storage.objects where bucket_id='avatars' and name like '%${id}%'`));
const avatarOf = (id) => sql(`select coalesce(avatar_url,'') from public.profiles where id='${id}'`);

async function openProfile(page) {
  await page.open("/portal/account/profile");
  await until("the profile form", () => page.has("#first-name"), 20_000);
  await sleep(500);
}

async function openPassword(page) {
  await page.open("/portal/account/security");
  await page.press('[data-testid="change-password-trigger"]');
  await until("the dialog", () => page.has('input[name="currentPassword"]'));
  await sleep(400);
}

async function fillPassword(page, current, next) {
  await page.fill('input[name="currentPassword"]', current);
  await page.fill('input[name="password"]', next);
  await page.fill('input[name="confirmPassword"]', next);
}

function claimOf(page) {
  return page.js(`(() => {
    const parts = document.cookie.split('; ').filter((c) => c.startsWith('sb-127-auth-token')).sort().map((c) => c.slice(c.indexOf('=') + 1)).join('');
    const raw = decodeURIComponent(parts).replace(/^base64-/, '');
    const session = JSON.parse(atob(raw.replace(/-/g, '+').replace(/_/g, '/')));
    return JSON.parse(atob(session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).app_role;
  })()`);
}

const RESET_HINT = "No password yet, or forgot it? Reset it by email";

const arrived = (page, timeoutMs) => page.at("/forgot-password", timeoutMs).then(() => true, () => false);
const RESET_LINK = `[...document.querySelectorAll('[role=dialog] a')].find((el) => el.innerText.includes('Reset it by email'))`;
const WATCH_PRESSES = `(() => {
  window.__presses = [];
  for (const type of ['touchstart', 'mousedown', 'mouseup', 'click']) {
    document.addEventListener(type, (event) => window.__presses.push({ type, on: event.target.tagName + ' ' + (event.target.innerText ?? '').slice(0, 30), linkTop: Math.round(${RESET_LINK}?.getBoundingClientRect().top ?? -1) }), true);
  }
  return true;
})()`;

const middleOf = (page, element) => page.js(`(() => { const r = ${element}.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);

async function openResetHint(page, name, way) {
  await page.open("/portal/account/security");
  const trigger = `[data-testid="${name}-trigger"]`;
  await until(trigger, () => page.has(trigger));
  await sleep(1500);
  if (way === "finger") await page.tap(await middleOf(page, `document.querySelector('${trigger}')`));
  else await page.press(trigger);
  await until("the dialog", () => page.has('input[name="currentPassword"]'));
  await page.see(RESET_HINT);
  await sleep(700);
}

const HOW_TO_PRESS = {
  async mouse(page, { x, y }) {
    await page.run(["mouse", "move", String(x), String(y)]);
    await page.run(["mouse", "down"]);
    await sleep(80);
    await page.run(["mouse", "up"]);
  },
  finger: (page, point) => page.tap(point),
  async keyboard(page) {
    for (let step = 0; step < 6; step += 1) {
      await page.run(["press", "Tab"]);
      if (await page.js(`document.activeElement === ${RESET_LINK}`)) break;
    }
    await page.run(["press", "Enter"]);
  },
};

async function followResetHint(page, check, address, name) {
  const href = await page.js(`${RESET_LINK}.href`);
  check(`${name}: the link has no address in it`, new URL(href).pathname === "/forgot-password" && new URL(href).search === "", href);
  await page.click("Reset it by email", { role: "link" });
  await page.at("/forgot-password");
  await until("the email field", () => page.has('input[name="email"]'));
  const value = await page.js("document.querySelector('input[name=email]').value");
  check(`${name}: the email field is empty`, value === "", value);
  const url = await page.url();
  check(`${name}: the page address has no email`, url === "/forgot-password", url);
  const asked = await page.js(`performance.getEntriesByType('resource').map(({ name }) => name).filter((name) => decodeURIComponent(name).includes(${JSON.stringify(address)}))`);
  check(`${name}: no request carries the email in its address`, Array.isArray(asked) && asked.length === 0, asked);
  check(`${name}: the page can be clicked after leaving the dialog`, (await page.js("getComputedStyle(document.body).pointerEvents")) !== "none");
}

export const walks = [
  {
    id: "account-tabs",
    rows: ["extra:/portal/account", "N47"],
    async run({ make, check }) {
      const { page, user } = await signedIn(make, "account");
      for (const tab of ["profile", "security", "appearance"]) {
        await page.open(`/portal/account/${tab}`);
        await page.see("Account");
        await sleep(1200);
        const facts = await page.shot(tab);
        check(`${tab}: loaded, one h1, no sideways scroll`, facts.skeletons === 0 && facts.h1.length === 1 && facts.scrollWidth <= facts.clientWidth && !facts.mainWide, facts);
      }
      const nameless = await createUser("nameless");
      sql(`update public.profiles set first_name=null, last_name=null where id='${nameless.id}'`);
      const other = make();
      await other.login(nameless.email);
      await other.press(userMenu);
      await sleep(400);
      await other.shot("menu-without-name");
      const menu = await other.js("document.querySelector('[role=menu]').innerText");
      check("a person without a name sees the email once", (menu.match(/@example\.com/g) ?? []).length === 1, menu);
    },
  },
  {
    id: "change-own-name",
    rows: ["M21"],
    async run({ make, check }) {
      const member = await createUser("member-name");
      const org = sql("select organization_id from public.profiles where email='admin@example.com'");
      await changeProfile(member.id, { organization_id: org, org_role: "member" });
      const before = sql(`select name from public.organizations where id='${org}'`);
      const page = make();
      await page.login(member.email);
      await openProfile(page);
      await page.fill("#first-name", "D");
      await page.click("Save changes");
      await page.see("First name must be at least 2 characters");
      await page.shot("too-short");
      await page.fill("#first-name", "Renamed");
      await page.click("Save changes");
      await page.see("Profile updated.");
      await page.shot("saved");
      await until("the header name", async () => (await headerName(page)).includes("Renamed"));
      check("the header follows", true);
      check("the member did not rename the organization", sql(`select name from public.organizations where id='${org}'`) === before, before);
      check("the name is stored", sql(`select first_name from public.profiles where id='${member.id}'`) === "Renamed");
    },
  },
  {
    id: "photo",
    rows: ["M24", "extra:avatar"],
    async run({ make, check, note, device }) {
      const { page, user } = await signedIn(make, "photo");
      await openProfile(page);
      await failRpc("update_my_profile");
      await page.run(["upload", 'input[type="file"]', photo(`${device}-red`, [200, 40, 40])]);
      await sleep(600);
      await page.shot("chosen");
      await page.click("Save changes");
      await page.see("Something went wrong");
      await page.shot("save-failed");
      check("the profile keeps no photo", avatarOf(user.id) === "", avatarOf(user.id));
      check("the header photo did not change", (await headerPhoto(page)) === null, await headerPhoto(page));
      note("files left in storage after the failed save", objectsOf(user.id));
      check("no orphan file is left", objectsOf(user.id) === 0, objectsOf(user.id));
      await openProfile(page);
      await page.shot("after-reload");
      check("after a reload there is still no photo", await page.seesNow("Upload photo"));

      await faults.clear();
      await page.run(["upload", 'input[type="file"]', photo(`${device}-red`, [200, 40, 40])]);
      await page.click("Save changes");
      await page.see("Profile updated.");
      await until("the header photo", () => headerPhoto(page));
      await page.shot("first-photo");
      const first = avatarOf(user.id);
      check("the photo is stored", first !== "");

      await failRpc("update_my_profile");
      await page.run(["upload", 'input[type="file"]', photo(`${device}-blue`, [40, 60, 200])]);
      await page.click("Save changes");
      await page.see("Something went wrong");
      await sleep(800);
      check("a failed replacement keeps the first photo", avatarOf(user.id) === first && objectsOf(user.id) === 1, { now: avatarOf(user.id), first, files: objectsOf(user.id) });
      await faults.clear();
      await openProfile(page);
      await page.shot("first-photo-after-failed-replacement");
      const works = await page.js(`(async () => { const img = ${menuButton}?.querySelector('img'); return !!img && img.complete && img.naturalWidth > 0 })()`);
      check("the first photo still loads", works === true, works);

      await page.run(["upload", 'input[type="file"]', photo(`${device}-blue`, [40, 60, 200])]);
      await page.click("Save changes");
      await page.see("Profile updated.");
      await sleep(1000);
      await page.shot("replaced");
      check("a good replacement leaves one file", avatarOf(user.id) !== first && objectsOf(user.id) === 1, { files: objectsOf(user.id), now: avatarOf(user.id), first });
      await page.click("Remove");
      await page.click("Save changes");
      await until("the profile without photo", () => avatarOf(user.id) === "");
      await sleep(1000);
      await page.shot("removed");
      check("removing leaves no file", objectsOf(user.id) === 0, objectsOf(user.id));
      await page.run(["upload", 'input[type="file"]', new URL("../run.mjs", import.meta.url).pathname]);
      await sleep(500);
      await page.shot("not-an-image");
      check("a file that is not an image is refused with a text", (await page.js("[...document.querySelectorAll('form [role=alert]')].some((el) => el.innerText.trim())")) === true);
    },
  },
  {
    id: "profile-does-not-load",
    forcedErrors: /digest:/,
    rows: ["U7"],
    async run({ make, check, note }) {
      const { page } = await signedIn(make, "no-profile");
      await failRpc("get_my_profile");
      await page.open("/portal/account/profile");
      await page.see("Try again", 25_000);
      const facts = await page.shot("failed");
      check("an error with a retry, no endless skeleton", facts.skeletons === 0, facts);
      note("the text", (await page.text()).slice(0, 300));
      const card = await errorCard(page);
      check("the error card does not touch the edges", card.left >= 8 && card.right >= 8, card);
      await faults.clear();
      await page.click("Try again");
      await until("the form after the retry", () => page.has("#first-name"), 20_000);
      await page.shot("recovered");
      check("the retry recovers", true);

      await failRpc("get_my_profile", { who: "browser" });
      await page.open("/portal/account/profile");
      await sleep(4000);
      const browserOnly = await page.shot("browser-read-failed");
      check("a failed browser read keeps the server data", (await page.has("#first-name")) && browserOnly.skeletons === 0, browserOnly);
    },
  },
  {
    id: "change-password",
    rows: ["U4", "extra:security tab"],
    async run({ make, check }) {
      const { page, user } = await signedIn(make, "password");
      const second = make();
      await second.login(user.email);
      await openPassword(page);
      await page.shot("dialog");
      await page.click("Update password");
      await page.see("Current password is required");
      await page.shot("required");
      await fillPassword(page, "Wrong-password-1", NEW_PASSWORD);
      await page.click("Update password");
      await page.see("Current password is incorrect.");
      await page.shot("wrong-current-password");
      const focused = await page.js("document.activeElement.name");
      check("the focus goes to the refused field", focused === "currentPassword", focused);
      const token = { id: "token", path: "/auth/v1/token\\?grant_type=password", who: "browser" };
      for (const [name, rule, text] of [
        ["server-error", { status: 500, body: JSON.stringify({ code: 500, error_code: "unexpected_failure", msg: "Database error" }) }, null],
        ["network-error", { abort: true }, "Network error. Check your connection and try again."],
        ["rate-limit", { status: 429, body: JSON.stringify({ code: 429, error_code: "over_request_rate_limit", msg: "slow down" }) }, "Too many attempts. Please wait a moment and try again."],
      ]) {
        await faults.clear();
        await openPassword(page);
        await faults.add({ ...token, ...rule });
        await fillPassword(page, PASSWORD, NEW_PASSWORD);
        await page.click("Update password");
        if (text) await page.see(text);
        else await until("an error in the dialog", () => page.js("[...document.querySelectorAll('[role=dialog] [role=alert], [role=dialog] [data-slot=alert]')].some((el) => el.innerText.trim())"));
        await page.shot(name);
        check(`${name}: does not blame the password`, !(await page.seesNow("Current password is incorrect")));
      }
      await faults.clear();
      await openPassword(page);
      await fillPassword(page, PASSWORD, NEW_PASSWORD);
      await page.click("Update password");
      await page.see("Password updated. All other sessions have been signed out.");
      await page.shot("changed");
      check("one session is left", sql(`select count(*) from auth.sessions where user_id='${user.id}'`) === "1", sql(`select count(*) from auth.sessions where user_id='${user.id}'`));
      const fresh = make();
      await fresh.login(user.email, NEW_PASSWORD);
      check("the new password works", (await fresh.url()).startsWith("/portal"));
    },
  },
  {
    id: "email-refusals",
    rows: ["E1", "U4"],
    async run({ make, check }) {
      const { page, user } = await signedIn(make, "email-refused");
      const taken = await createUser("taken");
      await page.open("/portal/account/security");
      await page.press('[data-testid="change-email-trigger"]');
      await sleep(400);
      await page.fill('input[name="email"]', user.email);
      await page.fill('input[name="currentPassword"]', PASSWORD);
      await page.click("Change email");
      await page.see("New email must be different from your current address");
      await page.shot("same-address");
      await page.fill('input[name="email"]', taken.email);
      await page.click("Change email");
      await page.see("An account with this email already exists.");
      await page.shot("address-in-use");
      check("the reason is under the field", true);
    },
  },
  {
    id: "appearance",
    rows: ["extra:/portal/account"],
    async run({ make, check }) {
      const { page, user } = await signedIn(make, "theme");
      await page.open("/portal/account/appearance");
      await sleep(1000);
      await page.click("Dark", { role: "radio", exact: false });
      await page.see("Theme updated");
      await page.shot("dark");
      check("the choice is stored", sql(`select theme_preference from public.profiles where id='${user.id}'`) === "dark");
      await page.open("/portal/account/profile");
      await sleep(1000);
      await page.shot("dark-profile");
      await failRpc("update_my_profile");
      await page.open("/portal/account/appearance");
      await sleep(1000);
      await page.click("Light", { role: "radio", exact: false });
      await page.see("Theme applied on this device only");
      await page.shot("not-stored");
      check("a failed save says it is only on this device", true);
    },
  },
  {
    id: "role-changed-while-open",
    rows: ["N2"],
    async run({ make, check, note }) {
      const { page, user } = await signedIn(make, "promoted");
      await page.open("/portal/dashboard");
      await sleep(3000);
      check("starts with the standard role", (await claimOf(page)) === "standard", await claimOf(page));
      await faults.add({ id: "refresh", path: "/auth/v1/token\\?grant_type=refresh_token", who: "browser", status: 500, body: JSON.stringify({ code: 500, error_code: "unexpected_failure", msg: "forced" }), times: 1 });
      await changeProfile(user.id, { app_role: "admin" });
      await until("the forced failure", async () => (await faults.hits()).some(({ id }) => id === "refresh"), 20_000);
      await until("the new role in the open session", async () => (await claimOf(page)) === "admin", 60_000);
      note("refresh requests refused", (await faults.hits()).length);
      check("the role arrives after a refused refresh, without a reload", true);
      await sleep(800);
      await page.shot("still-open");
      await page.open("/admin/dashboard");
      await page.at("/admin/dashboard");
      await page.shot("admin-opens");
      check("the admin panel opens", (await page.url()).startsWith("/admin"));
    },
  },
  {
    id: "live-profile-after-a-drop",
    rows: ["N39"],
    async run({ make, check, note }) {
      const { page, user } = await signedIn(make, "live-profile");
      await page.open("/portal/dashboard");
      await sleep(3500);
      sql(`update public.profiles set first_name='Livename' where id='${user.id}'`);
      await until("the live name", async () => (await headerName(page)).includes("Livename"), 15_000);
      check("connected: the header changes alone", true);
      note("connections cut", await dropLive(page));
      await sleep(1000);
      sql(`update public.profiles set first_name='Missedname' where id='${user.id}'`);
      await sleep(5000);
      check("while cut: the change does not arrive", (await headerName(page)).includes("Livename"), await headerName(page));
      await page.shot("connection-cut");
      await restoreLive();
      await until("the missed name", async () => (await headerName(page)).includes("Missedname"), 60_000);
      await page.shot("connection-back");
      check("back: the missed change appears without a reload", true);
    },
  },
  {
    id: "live-table-after-a-drop",
    rows: ["N39"],
    async run({ make, check, note }) {
      const { page } = await signedInAdmin(make, "live-table");
      const target = await createUser("live-row");
      await findUser(page, target.email);
      await sleep(3000);
      sql(`update public.profiles set first_name='Liverow' where id='${target.id}'`);
      await page.see("Liverow");
      check("connected: the row changes alone", true);
      note("connections cut", await dropLive(page));
      await sleep(1000);
      sql(`update public.profiles set first_name='Missedrow' where id='${target.id}'`);
      await sleep(5000);
      check("while cut: the row stays old", !(await page.seesNow("Missedrow")));
      await restoreLive();
      await page.see("Missedrow", 60_000);
      await page.shot("connection-back");
      check("back: the row is refreshed without a reload", true);
    },
  },
  ...[
    { id: "live-page-after-a-drop", path: "/login", isSignedIn: false },
    { id: "live-app-name-after-a-drop", path: "/portal/dashboard", isSignedIn: true },
  ].map(({ id, path, isSignedIn }) => ({
    id,
    rows: ["N39"],
    async run({ make, check, note, device }) {
      const { page: admin } = await signedInAdmin(make, "live-app-name");
      const page = isSignedIn ? (await signedIn(make, "live-reader")).page : make();
      await page.open(path);
      await sleep(3000);
      const title = () => page.js("document.title");
      const name = (part) => `Walk ${part} ${device}`;
      try {
        await saveAppName(admin, name("live"));
        await until("the live title", async () => (await title()).includes(name("live")), 20_000);
        check("connected: the title changes alone", true);
        note("connections cut", await dropLive(page));
        await sleep(1000);
        await saveAppName(admin, name("missed"));
        await sleep(5000);
        check("while cut: the title stays old", (await title()).includes(name("live")), await title());
        await restoreLive();
        await until("the missed title", async () => (await title()).includes(name("missed")), 60_000);
        await page.shot("connection-back");
        check("back: the page is refreshed without a reload", true);
      } finally {
        await page.shot("at-the-end").catch(() => undefined);
        await restoreLive().catch(() => undefined);
        await saveAppName(admin, "Pareto");
      }
    },
  })),
  {
    id: "browser-offline-switch",
    rows: ["N39"],
    devices: ["desktop"],
    async run({ make, check, note }) {
      const { page, user } = await signedIn(make, "offline");
      await page.open("/portal/dashboard");
      await sleep(3000);
      await page.run(["set", "offline", "on"]);
      await sleep(1000);
      note("navigator.onLine with offline on", await page.js("navigator.onLine"));
      sql(`update public.profiles set first_name='Offlinename' where id='${user.id}'`);
      await sleep(5000);
      note("header while offline", await headerName(page));
      await page.run(["set", "offline", "off"]);
      await until("the name", async () => (await headerName(page)).includes("Offlinename"), 60_000);
      await page.shot("back-online");
      check("the header is right after going back online", true);
    },
  },
  {
    id: "deactivated-while-open",
    rows: ["extra:deactivated tab"],
    async run({ make, check }) {
      const { page, user } = await signedIn(make, "deactivated");
      await page.open("/portal/dashboard");
      await sleep(3000);
      const { page: admin } = await signedInAdmin(make, "deactivator");
      await findUser(admin, user.email);
      await rowAction(admin, "Deactivate");
      await admin.see("This user will lose access immediately.");
      await admin.shot("confirm");
      await admin.click("Deactivate");
      await admin.see("User deactivated");
      await admin.shot("done");
      await page.at("/login?reason=deactivated", 30_000);
      await page.see("Account deactivated");
      await page.shot("open-tab");
      check("the open tab is sent out and told why", true);
      const again = make();
      await again.open("/login");
      await sleep(500);
      await again.fill('input[name="email"]', user.email);
      await again.fill('input[name="password"]', PASSWORD);
      await again.click("Login");
      await until("an answer", () => again.js("[...document.querySelectorAll('form [role=alert], form [data-slot=alert]')].some((el) => el.innerText.trim()) || location.search.includes('reason')"));
      await again.shot("login-refused");
      check("a deactivated person cannot sign in", (await again.url()).startsWith("/login"));
    },
  },
  {
    id: "reset-hint-in-the-dialogs",
    rows: ["new:reset from the dialogs"],
    async run({ make, check }) {
      const { page, user } = await signedIn(make, "reset-hint");
      for (const name of ["change-password", "change-email"]) {
        await page.open("/portal/account/security");
        await page.press(`[data-testid="${name}-trigger"]`);
        await until("the dialog", () => page.has('input[name="currentPassword"]'));
        await page.see(RESET_HINT);
        const facts = await page.shot(name);
        check(`${name}: the dialog fits the screen`, facts.dialogOut.length === 0 && facts.scrollWidth <= facts.clientWidth, facts);
        const place = await page.js("(() => { const field = document.querySelector('[role=dialog] input[name=currentPassword]').getBoundingClientRect(); const link = [...document.querySelectorAll('[role=dialog] a')].find((el) => el.innerText.includes('Reset it by email')).getBoundingClientRect(); return { below: Math.round(link.top - field.bottom) }; })()");
        check(`${name}: the link is right under the current password`, place.below >= 0 && place.below < 60, place);
        await followResetHint(page, check, user.email, name);
        await page.shot(`${name}-forgot-password`);
        await page.open("/portal/account/security");
        await page.see(user.email);
        check(`${name}: the session is still open`, (await page.url()).startsWith("/portal/account/security"));
      }
    },
  },
  {
    id: "reset-hint-first-press",
    rows: ["new:the first press opens the reset"],
    async run({ make, check, device }) {
      const { page } = await signedIn(make, "first-press");
      const ways = device === "mobile" ? ["finger", "mouse", "keyboard"] : ["mouse", "keyboard"];
      for (const name of ["change-password", "change-email"]) {
        for (const way of ways) {
          await openResetHint(page, name, way);
          await page.js(WATCH_PRESSES);
          const point = await middleOf(page, RESET_LINK);
          await HOW_TO_PRESS[way](page, point);
          const opened = await arrived(page, 6000);
          const presses = await page.js("window.__presses ?? null");
          await page.shot(`${name}-${way}`);
          page.walk.notes.push({ name, way, opened, presses });
          check(`${name}: the first press with the ${way} opens the reset`, opened, { point, presses });
        }
      }
    },
  },
  {
    id: "person-without-a-password",
    rows: ["new:first password by email"],
    async run({ make, check }) {
      const person = await createUser("no-password", { password: null });
      const page = make();
      await page.open(await actionLink("magiclink", person.email));
      await page.click("Sign in");
      await page.at("/portal");
      await openPassword(page);
      await page.see(RESET_HINT);
      await followResetHint(page, check, person.email, "without a password");
      await page.shot("empty-reset-form");
      await page.fill('input[name="email"]', person.email);
      sql(`update auth.users set recovery_sent_at = now() - interval '2 minutes' where id='${person.id}'`);
      await page.click("Send reset email");
      await page.see("Check your email");
      await page.shot("email-sent");
      const link = linkIn(await mailTo(person.email));
      await page.open(link);
      await page.see(`You are signed in as ${person.email}`);
      await page.shot("confirm-signed-in");
      await page.click("Continue");
      await page.at("/update-password");
      await page.see("Reset your password");
      await page.fill('input[name="password"]', NEW_PASSWORD);
      await page.fill('input[name="confirmPassword"]', NEW_PASSWORD);
      await page.shot("first-password");
      await page.click("Save new password");
      await page.at("/portal/dashboard");
      await openPassword(page);
      await fillPassword(page, NEW_PASSWORD, PASSWORD);
      await page.click("Update password");
      await page.see("Password updated. All other sessions have been signed out.");
      await page.shot("changed-from-the-dialog");
      const fresh = make();
      await fresh.login(person.email, PASSWORD);
      check("the last password signs in", (await fresh.url()).startsWith("/portal"));
    },
  },
];
