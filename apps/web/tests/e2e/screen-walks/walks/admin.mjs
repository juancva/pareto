import { PASSWORD, createUser, dbError, deleteUser, faults, mailCount, mailTo, moveEmail, newEmail, sleep, sql, until } from "../backend.mjs";
import { errorCard, failRpc, findUser, openLegal, publishLegal, rowAction, saveAppName, signedIn, signedInAdmin, typeInEditor } from "../actions.mjs";

const dialog = "[role=dialog], [role=alertdialog]";
const dialogText = (page) => page.js(`[...document.querySelectorAll('${dialog}')].map((el) => el.innerText).join(' ')`).then(String);
const nameOf = (id) => sql(`select first_name from public.profiles where id='${id}'`);
const roleOf = (id) => sql(`select app_role from public.profiles where id='${id}'`);
const editorHtml = (page) => page.js("document.querySelector('.ProseMirror').innerHTML").then(String);

async function openEdit(page, email) {
  await findUser(page, email);
  await rowAction(page, "Edit user");
  await until("the edit dialog", () => page.has('input[name="firstName"]'));
  await sleep(500);
}

async function chooseRole(page, label) {
  await page.press('[role=dialog] [role="combobox"]');
  await sleep(300);
  await page.click(label, { role: "option" });
  await sleep(300);
}

const auditRows = (page) => page.js("[...document.querySelectorAll('tbody tr')].map((row) => row.innerText.replace(/\\s+/g, ' '))");
const activePage = (page) => page.js("document.querySelector('nav[aria-label=Pagination] [aria-current=page]')?.innerText.trim()").then(Number);

export const walks = [
  {
    id: "admin-pages",
    rows: ["P27", "extra:/admin"],
    async run({ make, check }) {
      const { page } = await signedInAdmin(make, "overview");
      await page.open("/admin");
      check("/admin leads to the dashboard", (await page.at("/admin/dashboard")) === "/admin/dashboard");
      for (const [name, path] of [
        ["dashboard", "/admin/dashboard"],
        ["users", "/admin/users"],
        ["audit-logs", "/admin/audit-logs"],
        ["settings-general", "/admin/settings/general"],
        ["settings-notifications", "/admin/settings/notifications"],
        ["settings-legal", "/admin/settings/legal"],
        ["account", "/admin/account/profile"],
        ["account-security", "/admin/account/security"],
      ]) {
        await page.open(path);
        await sleep(2500);
        const facts = await page.shot(name);
        check(`${name}: loaded, one h1, no sideways scroll`, facts.skeletons === 0 && facts.h1.length === 1 && facts.scrollWidth <= facts.clientWidth && !facts.mainWide, facts);
      }
      await page.open("/admin/audit-logs");
      await until("the rows", async () => (await auditRows(page)).length > 0);
      await page.press("tbody tr");
      await page.see("Audit log entry");
      await page.shot("audit-detail");
    },
  },
  {
    id: "users-page-out-of-range",
    rows: ["M27"],
    async run({ make, check }) {
      const { page } = await signedInAdmin(make, "range");
      await page.open("/admin/users?page=99999");
      await until("rows", () => page.js("document.querySelectorAll('[aria-label=\"Row actions\"]').length > 0"), 25_000);
      const facts = await page.shot("page-99999");
      const last = Math.ceil(Number(sql("select count(*) from public.profiles")) / 10);
      check("it lands on the last page with rows", (await page.url()).includes(`page=${last}`), { url: facts.url, last });
      check("no 'No users'", !(await page.seesNow("No users")));
      await page.open("/admin/users?search=bulk-0000&page=50");
      await until("rows", () => page.js("document.querySelectorAll('[aria-label=\"Row actions\"]').length > 0"), 25_000);
      await page.shot("search-with-old-page");
      check("a search with an old page shows its rows", true);
      await page.open("/admin/users?search=zzzz-nobody");
      await page.see("No users match your search or filters.");
      await page.shot("no-match");
    },
  },
  {
    id: "user-saved-in-part",
    rows: ["U8", "E1"],
    async run({ make, check }) {
      const { page } = await signedInAdmin(make, "partial");
      const user = await createUser("partial-target");
      await openEdit(page, user.email);
      await page.shot("dialog");
      await failRpc("update_user_app_role");
      await page.fill('input[name="firstName"]', "Partly");
      await chooseRole(page, "Admin");
      await page.click("Save changes");
      await page.see("Not saved: role.");
      await page.shot("partly-saved");
      const text = await dialogText(page);
      check("it says what was saved and what was not", text.includes("Saved: name and photo.") && text.includes("Not saved: role."), text);
      check("the database agrees", nameOf(user.id) === "Partly" && roleOf(user.id) === "standard", [nameOf(user.id), roleOf(user.id)]);
      await faults.clear();
      await page.click("Save changes");
      await page.see("Changes saved.");
      await page.shot("second-try");
      check("a second try saves the rest", roleOf(user.id) === "admin", roleOf(user.id));
    },
  },
  {
    id: "admin-refusals",
    rows: ["U9", "extra:admin refusal"],
    async run({ make, check }) {
      const { page, user: self } = await signedInAdmin(make, "refused");
      const other = await createUser("other-admin", { role: "admin", name: ["Other", "Admin"] });
      await findUser(page, self.email);
      await rowAction(page, "Deactivate");
      await page.click("Deactivate");
      await page.see("You can't deactivate your own account.");
      await page.shot("deactivate-self");
      check("own deactivation: the reason shows", true);
      await openEdit(page, self.email);
      await chooseRole(page, "Standard");
      await page.click("Save changes");
      await page.see("You can't change your own role. Ask another admin to do it.");
      await page.shot("own-role");
      check("own role: the reason shows", roleOf(self.id) === "admin");
      await openEdit(page, other.email);
      await page.fill('input[name="email"]', newEmail("stolen"));
      await page.click("Save changes");
      await page.see("Change email address?");
      await page.click("Change email");
      await until("a refusal", async () => /not saved/i.test(await dialogText(page)));
      await page.shot("other-admin-email");
      const text = await dialogText(page);
      check("another admin's email: refused with a reason", !/something went wrong/i.test(text), text.slice(0, 500));
      check("another admin's email did not change", sql(`select email from auth.users where id='${other.id}'`) === other.email);
      await findUser(page, other.email);
      await page.press('[aria-label="Row actions"]');
      await sleep(400);
      await page.shot("other-admin-menu");
      check("resetting another admin is off", (await page.js("[...document.querySelectorAll('[role=menuitem]')].find((el) => el.innerText.includes('Reset password')).getAttribute('aria-disabled')")) === "true");
    },
  },
  {
    id: "promote-with-a-new-email",
    rows: ["N51"],
    async run({ make, check }) {
      const { page } = await signedInAdmin(make, "promote");
      const user = await createUser("promote-target");
      await openEdit(page, user.email);
      await page.fill('input[name="email"]', newEmail("promoted"));
      await chooseRole(page, "Admin");
      await page.click("Save changes");
      await page.see("Save the new email first, then make this user an admin.");
      await page.shot("asked-to-split");
      check("nothing was saved", roleOf(user.id) === "standard" && sql(`select email from auth.users where id='${user.id}'`) === user.email);
    },
  },
  {
    id: "admin-changes-an-email",
    rows: ["extra:admin email change", "E1"],
    async run({ make, check, note }) {
      const { page } = await signedInAdmin(make, "email-admin");
      const user = await createUser("email-target");
      const taken = await createUser("email-taken");
      await openEdit(page, user.email);
      await page.fill('input[name="email"]', taken.email);
      await page.click("Save changes");
      await page.see("Change email address?");
      await page.shot("confirm");
      await page.click("Change email");
      await until("an answer", async () => /not saved/i.test(await dialogText(page)));
      await page.shot("in-use");
      check("an address in use is told as such", (await dialogText(page)).includes("An account with this email already exists."), (await dialogText(page)).match(/Not saved.*/)?.[0]);
      const target = newEmail("email-new");
      await page.fill('input[name="email"]', target);
      await page.click("Save changes");
      await page.see("This takes effect immediately. The user is not notified.");
      await page.click("Change email");
      await page.see("Changes saved.");
      await page.shot("saved");
      check("both places have the new address", sql(`select u.email || ' ' || p.email from auth.users u join public.profiles p using (id) where id='${user.id}'`) === `${target} ${target}`);
      await sleep(4000);
      const sent = [await mailCount(user.email), await mailCount(target)];
      note("emails to the old and new address", sent);
      check("'The user is not notified' is true", sent[0] === 0 && sent[1] === 0, sent);
    },
  },
  {
    id: "admin-resets-a-password",
    rows: ["U1"],
    async run({ make, check }) {
      const { page } = await signedInAdmin(make, "reset");
      const user = await createUser("reset-target");
      await findUser(page, user.email);
      await rowAction(page, "Reset password");
      await page.shot("dialog");
      await faults.add({ id: "slow", path: "/auth/v1/recover", delayMs: 3500 });
      await page.click("Send reset email");
      await sleep(1200);
      const waiting = await dialogText(page);
      await page.shot("sending");
      check("the dialog stays open while it sends", waiting.includes("Sending"), waiting);
      await page.see(`Password reset email sent to ${user.email}`);
      await page.shot("sent");
      check("the email arrives", Boolean(await mailTo(user.email)));
      await faults.clear();
      await faults.add({ id: "down", path: "/auth/v1/recover", status: 500, body: JSON.stringify({ code: 500, error_code: "unexpected_failure", msg: "forced" }) });
      await findUser(page, user.email);
      await rowAction(page, "Reset password");
      await page.click("Send reset email");
      await until("the error", async () => /went wrong|unavailable|try again/i.test(await dialogText(page)));
      await page.shot("failed");
      check("a failure stays inside the open dialog", (await dialogText(page)).includes("Send reset email"));
      await faults.clear();
      await page.click("Get reset link");
      await page.see("Reset password link");
      await page.shot("link");
      const link = await page.js("document.querySelector('[aria-label=\"Recovery link\"]').value");
      const fresh = make();
      await fresh.open(link);
      await fresh.see("Confirm it");
      await fresh.click("Continue");
      await fresh.at("/update-password");
      await fresh.see("Save new password");
      check("the copied link works", true);
    },
  },
  {
    id: "reset-follows-the-person-not-the-old-email",
    rows: ["N230"],
    async run({ make, check }) {
      const { page } = await signedInAdmin(make, "reset-by-id");
      const recovering = (id) => sql(`select recovery_sent_at is not null from auth.users where id='${id}'`) === "t";
      for (const button of ["Get reset link", "Send reset email"]) {
        const chosen = await createUser("reset-chosen");
        await findUser(page, chosen.email);
        await rowAction(page, "Reset password");
        const current = newEmail("reset-moved");
        await moveEmail(chosen.id, current);
        const other = await createUser("reset-other");
        await moveEmail(other.id, chosen.email);
        await page.click(button);
        await page.see(button === "Get reset link" ? "Reset password link" : `Password reset email sent to ${current}`);
        await page.shot(button === "Get reset link" ? "link" : "email");
        check(`${button}: the chosen person can recover`, recovering(chosen.id));
        check(`${button}: the new owner of the old email is untouched`, !recovering(other.id));
        if (button === "Send reset email") check("the old address gets no email", (await mailCount(chosen.email)) === 0);
      }
    },
  },
  {
    id: "audit-badge-is-neutral",
    rows: ["N229"],
    async run({ make, check }) {
      const { page } = await signedInAdmin(make, "signup-badge");
      const user = await createUser("signup-badge");
      await page.open(`/admin/audit-logs?search=${user.id}`);
      await until("the signup row", async () => (await auditRows(page)).some((row) => /signup/i.test(row)));
      await page.shot("list");
      await page.press("tbody tr");
      await page.see("Audit log entry");
      await page.shot("detail");
      const colours = await page.js("[...document.querySelectorAll('tbody [data-slot=badge], [role=dialog] [data-slot=badge]')].map((el) => el.dataset.variant)");
      check("the audit actions share one neutral colour", colours.length > 1 && colours.every((colour) => colour === "secondary"), colours);
    },
  },
  {
    id: "unexpected-error-has-a-reference",
    rows: ["E1"],
    async run({ make, check, note }) {
      const { page } = await signedInAdmin(make, "reference");
      await openLegal(page, "terms");
      await typeInEditor(page, " Not saved.");
      await failRpc("upsert_legal_page");
      await page.click("Save");
      await page.see("Reference:");
      await page.shot("reference");
      const reference = (await page.text()).match(/Reference:\s*([0-9A-F]{8})/i)?.[1];
      check("a stable text and an eight character reference", Boolean(reference) && (await page.seesNow("Something went wrong. Please try again.")), reference);
      const logged = await until("the log entry", () => sql(`select source || ' | ' || message from public.system_logs where context::text ilike '%${reference}%' limit 1`), 10_000).catch(() => "");
      note("log entry", logged);
      check("the same reference is in system_logs", logged !== "");
      check("the database text is not shown", !(await page.seesNow("forced database error")));
    },
  },
  {
    id: "two-admins-one-user",
    rows: ["M25"],
    async run({ make, check }) {
      const { page: one } = await signedInAdmin(make, "first");
      const { page: two } = await signedInAdmin(make, "second");
      const user = await createUser("contested");
      await openEdit(one, user.email);
      await openEdit(two, user.email);
      await one.fill('input[name="firstName"]', "Winner");
      await one.click("Save changes");
      await one.see("Changes saved.");
      await sleep(1500);
      await two.fill('input[name="firstName"]', "Loser");
      await two.click("Save changes");
      await until("an answer", async () => /changed by someone|not saved|nothing was saved/i.test(await dialogText(two)), 15_000);
      await two.shot("second-admin-is-told");
      check("the second save is refused with the reason", (await dialogText(two)).includes("changed by someone else"), (await dialogText(two)).slice(0, 500));
      check("the first change stays", nameOf(user.id) === "Winner", nameOf(user.id));
    },
  },
  {
    id: "two-admins-app-name",
    rows: ["M25"],
    async run({ make, check, device }) {
      const { page: one } = await signedInAdmin(make, "name-one");
      const { page: two } = await signedInAdmin(make, "name-two");
      await two.open("/admin/settings/general");
      await until("the field", () => two.js("document.querySelector('#app-name')?.disabled === false"), 20_000);
      await two.fill("#app-name", "Second Name");
      await saveAppName(one, `First ${device}`);
      await sleep(2500);
      check("the text being typed is not replaced", (await two.js("document.querySelector('#app-name').value")) === "Second Name");
      await two.click("Save");
      await two.see("Another admin changed the application name");
      await two.shot("conflict");
      await two.click("Keep editing");
      await sleep(500);
      check("'Keep editing' keeps the text", (await two.js("document.querySelector('#app-name').value")) === "Second Name");
      await two.shot("keep-editing");
      await two.click("Save");
      await two.see("Another admin changed the application name");
      await two.click("Load latest");
      await until("the latest", async () => (await two.js("document.querySelector('#app-name').value")) === `First ${device}`);
      await two.shot("latest");
      check("'Load latest' brings the other name", true);
      await saveAppName(one, "Pareto");
    },
  },
  {
    id: "two-admins-legal",
    rows: ["M25", "extra:conflict dialog"],
    async run({ make, check, device }) {
      const { page: one } = await signedInAdmin(make, "legal-one");
      const { page: two } = await signedInAdmin(make, "legal-two");
      await openLegal(two, "terms");
      await typeInEditor(two, " Loser text.");
      await publishLegal(one, "terms", ` Winner ${device}.`);
      await sleep(2000);
      check("the text being typed is not replaced", (await editorHtml(two)).includes("Loser text."));
      await two.click("Save");
      await two.see("Another admin edited this page");
      await two.shot("conflict");
      await two.click("Keep editing");
      await sleep(500);
      check("'Keep editing' keeps the text", (await editorHtml(two)).includes("Loser text."));
      await two.click("Save");
      await two.see("Another admin edited this page");
      await two.click("Load latest");
      await until("the latest text", async () => (await editorHtml(two)).includes(`Winner ${device}.`));
      await two.shot("latest");
      check("'Load latest' drops the own text", !(await editorHtml(two)).includes("Loser text."));
    },
  },
  {
    id: "audit-double-click",
    rows: ["M26"],
    async run({ make, check, note }) {
      const { page, user } = await signedInAdmin(make, "audit");
      if (Number(sql("select count(*) from public.audit_logs where entity_type='walk'")) === 0) {
        sql("insert into public.audit_logs (action, entity_type, entity_id, created_at) select 'login', 'walk', 'entry-' || g, now() - g * interval '1 minute' from generate_series(1, 60) g");
      }
      const next = '[aria-label="Go to next page"]';
      await page.open("/admin/audit-logs");
      await until("rows", async () => (await auditRows(page)).length > 1, 20_000);
      const slow = [await auditRows(page)];
      for (let index = 1; index < 5; index += 1) {
        await page.press(next);
        await until("the next rows", async () => JSON.stringify(await auditRows(page)) !== JSON.stringify(slow[index - 1]));
        await sleep(500);
        slow.push(await auditRows(page));
      }
      await page.shot("page-5");
      await page.open("/admin/audit-logs");
      await until("rows", async () => (await auditRows(page)).length > 1, 20_000);
      await sleep(800);
      await faults.add({ id: "slow", path: "/rest/v1/rpc/get_admin_audit_logs", delayMs: 1500 });
      await page.run(["dblclick", next]);
      await sleep(5000);
      const where = await activePage(page);
      const rows = await auditRows(page);
      note("page after a double click", where);
      await page.shot("after-double-click");
      const openedEntry = await page.has("[role=dialog]");
      check("the second click does not open an audit entry", !openedEntry);
      if (openedEntry) {
        await page.run(["press", "Escape"]);
        await sleep(800);
      }
      const withoutTime = (list) => list.map((row) => row.replace(/\b\d+ (minutes?|hours?|seconds?) ago\b|just now/g, ""));
      check("the page number and the rows agree", JSON.stringify(withoutTime(rows)) === JSON.stringify(withoutTime(slow[where - 1] ?? [])), { where, rows: rows.slice(0, 2), expected: slow[where - 1]?.slice(0, 2) });
      for (let index = where; index > 1; index -= 1) {
        await page.press('[aria-label="Go to previous page"]');
        await sleep(2500);
      }
      check("Previous returns to the first page", (await activePage(page)) === 1 && JSON.stringify(withoutTime(await auditRows(page))) === JSON.stringify(withoutTime(slow[0])), await activePage(page));
    },
  },
  {
    id: "pagination-fits-the-screen",
    rows: ["M26", "M27"],
    async run({ make, check, note }) {
      const { page } = await signedInAdmin(make, "rail");
      if (Number(sql("select count(*) from public.audit_logs where entity_type='walk'")) === 0) {
        sql("insert into public.audit_logs (action, entity_type, entity_id, created_at) select 'login', 'walk', 'entry-' || g, now() - g * interval '1 minute' from generate_series(1, 60) g");
      }
      const rail = `(() => {
        const main = document.getElementById("main-content");
        main?.scrollTo({ top: main.scrollHeight });
        const next = document.querySelector('[aria-label="Go to next page"]').getBoundingClientRect();
        const hit = document.elementFromPoint(next.left + next.width / 2, next.top + next.height / 2);
        return {
          left: Math.round(next.left), right: Math.round(next.right), screen: innerWidth,
          controls: [...document.querySelectorAll('[aria-label="Go to previous page"], nav[aria-label=Pagination] [aria-current=page], [aria-label="Go to next page"]')].map((el) => { const r = el.getBoundingClientRect(); return { name: el.innerText.trim(), left: Math.round(r.left), right: Math.round(r.right) }; }),
          reachable: !!hit?.closest('[aria-label="Go to next page"]'),
          mainScroll: main && [main.scrollWidth, main.clientWidth, getComputedStyle(main).overflowX],
          items: document.querySelector('nav[aria-label=Pagination]').innerText.replace(/\\s+/g, " "),
        };
      })()`;
      for (const [name, path] of [
        ["audit-page-1", "/admin/audit-logs"],
        ["users-page-5-of-10", "/admin/users?search=bulk-000&page=5"],
        ["users-page-500", "/admin/users?page=500"],
      ]) {
        await page.open(path);
        await until("rows", async () => (await auditRows(page)).length > 1, 20_000);
        await sleep(800);
        const facts = await page.js(rail);
        note(name, facts);
        await page.shot(name);
        check(`${name}: the Next button is inside the screen`, facts.right <= facts.screen && facts.reachable, facts);
        check(`${name}: Previous, the current page and Next are inside the screen`, facts.controls.length >= (name === "audit-page-1" ? 2 : 3) && facts.controls.every(({ left, right }) => left >= 0 && right <= facts.screen), facts.controls);
      }
      await page.open("/admin/users?search=bulk-000");
      await until("rows", async () => (await auditRows(page)).length > 1, 20_000);
      const box = await page.js("document.querySelector('[aria-label=\"Search users\"]').value");
      check("users: the box shows the search of the address", box === "bulk-000", box);
      await page.open("/admin/audit-logs?search=walk");
      await sleep(2000);
      const auditBox = await page.js("document.querySelector('[aria-label=\"Search audit logs\"]').value");
      check("audit logs: the box shows the search of the address", auditBox === "walk", auditBox);
    },
  },
  {
    id: "legal-loading-and-failed",
    rows: ["U13"],
    async run({ make, check }) {
      const { page } = await signedInAdmin(make, "legal-load");
      await faults.add({ id: "server", path: "/rest/v1/rpc/get_all_legal_pages", who: "server", status: 500, body: dbError });
      await faults.add({ id: "slow", path: "/rest/v1/rpc/get_all_legal_pages", who: "browser", delayMs: 6000 });
      await page.open("/admin/settings/legal");
      await until("the loading state", () => page.has('[role=status][aria-label="Loading Terms of Service"]'), 8000);
      await page.shot("loading");
      check("loading is not called empty", !(await page.has(".ProseMirror")));
      await until("the editor", () => page.has(".ProseMirror"), 20_000);
      await faults.clear();
      await faults.add({ id: "down", path: "/rest/v1/rpc/get_all_legal_pages", status: 500, body: dbError });
      await page.open("/admin/settings/legal");
      await page.see("Could not load Terms of Service", 25_000);
      await page.shot("failed");
      check("a failure is an error, not an empty editor", !(await page.has(".ProseMirror")));
      await faults.clear();
      await page.click("Try again");
      await until("the editor", () => page.has(".ProseMirror"), 20_000);
      check("the retry recovers", true);
    },
  },
  {
    id: "legal-editor-round-trip",
    rows: ["M23", "N53"],
    async run({ make, check, note }) {
      const { page } = await signedInAdmin(make, "editor");
      await openLegal(page, "privacy");
      const labels = await page.js("[...document.querySelectorAll('[role=toolbar] button, .ProseMirror')].length ? [...document.querySelector('.ProseMirror').closest('[data-slot=card-content]').querySelectorAll('button[aria-label]')].map((b) => b.getAttribute('aria-label')) : []");
      note("toolbar", labels);
      check("no image, color, code or strikethrough", !labels.some((label) => /image|color|code|strike/i.test(label)), labels);
      await page.run(["click", ".ProseMirror"]);
      await page.run(["press", "Control+a"]);
      await page.run(["press", "Delete"]);
      const line = async (text, format) => {
        if (format) await page.press(`[aria-label="${format}"]`);
        await page.run(["keyboard", "type", text]);
        if (format) await page.press(`[aria-label="${format}"]`);
      };
      await line("Plain ");
      await line("bold ", "Bold");
      await line("italic ", "Italic");
      await line("underlined", "Underline");
      await page.run(["press", "Enter"]);
      await line("Numbered one", null);
      await page.press('[aria-label="Lists"]');
      await sleep(400);
      await page.shot("lists");
      await page.click("Numbered list", { role: "menuitem" });
      await sleep(600);
      const focused = () => page.js("document.activeElement.getAttribute('aria-label') || document.activeElement.className || document.activeElement.tagName");
      note("focus after choosing a list", await focused());
      check("after choosing a list the focus is on the text", String(await page.js("document.activeElement.className")).includes("ProseMirror"), await focused());
      check("the chosen list is applied", (await editorHtml(page)).includes("<ol"), await editorHtml(page));
      await page.js("document.querySelector('.ProseMirror').focus()");
      await page.run(["press", "End"]);
      await page.run(["press", "Enter"]);
      await page.run(["press", "Enter"]);
      await page.press('[aria-label="Text styles"]');
      await sleep(300);
      await page.shot("text-styles");
      await page.click("Heading 2", { role: "menuitem" });
      await sleep(600);
      note("focus after choosing a heading", await focused());
      check("after choosing a heading the focus is on the text", String(await page.js("document.activeElement.className")).includes("ProseMirror"), await focused());
      await page.js("document.querySelector('.ProseMirror').focus()");
      await page.run(["keyboard", "type", "A heading"]);
      await sleep(400);
      const before = await editorHtml(page);
      await page.shot("formatted");
      await page.click("Save");
      await page.see("Privacy Policy saved.");
      await openLegal(page, "privacy");
      const after = await editorHtml(page);
      const clean = (html) => html.replace(/<br class="ProseMirror-trailingBreak">/g, "").replace(/ class="[^"]*"/g, "").replace(/<p><\/p>/g, "");
      check("the same text and formats after a reload", clean(after) === clean(before), { before: clean(before), after: clean(after) });
      check("all formats were used", ["<strong>", "<em>", "<u>", "<ol", "<h2"].every((tag) => before.includes(tag)), before);
      await page.shot("after-reload");
      const visitor = make();
      await visitor.open("/legal/privacy");
      await visitor.see("A heading");
      const shown = await visitor.js("document.querySelector('main').innerHTML");
      check("the public page keeps the formats", ["<strong", "<em", "<u", "<ol", "<h2"].every((tag) => shown.includes(tag)), String(shown).slice(0, 600));
      await visitor.shot("public");
    },
  },
  {
    id: "legal-empty",
    rows: ["U13", "extra:empty editor"],
    async run({ make, check }) {
      const { page } = await signedInAdmin(make, "empty");
      await openLegal(page, "terms");
      const before = sql("select md5(content_html) from public.legal_pages where slug='terms'");
      await page.run(["click", ".ProseMirror"]);
      await page.run(["press", "Control+a"]);
      await page.run(["press", "Delete"]);
      await sleep(400);
      await page.shot("empty");
      await page.click("Save");
      await page.see("Write the text of the page before you publish it.");
      await page.shot("refused");
      check("an empty page is not published", sql("select md5(content_html) from public.legal_pages where slug='terms'") === before);
    },
  },
  {
    id: "public-legal-when-the-database-fails",
    forcedErrors: /digest:/,
    rows: ["N49"],
    async run({ make, check, note }) {
      const { page: admin } = await signedInAdmin(make, "legal-down");
      await failRpc("get_legal_page");
      await publishLegal(admin, "terms", " Before the failure.");
      const page = make();
      await page.open("/legal/terms");
      await page.see("Try again", 20_000);
      await page.shot("failed");
      const card = await errorCard(page);
      check("the error card does not touch the edges", card.left >= 8 && card.right >= 8, card);
      check("the forced failure was hit", (await faults.hits()).some(({ id }) => id === "get_legal_page"));
      check("it does not say 'Not published yet'", !(await page.seesNow("Not published yet")));
      note("the text", (await page.text()).slice(0, 300));
      await faults.clear();
      const began = Date.now();
      await page.click("Try again");
      await page.see("Before the failure.", 30_000).catch(async () => {
        note("the retry button alone did not recover", true);
        await page.open("/legal/terms");
        await page.see("Before the failure.");
      });
      note("seconds to recover", (Date.now() - began) / 1000);
      await page.shot("recovered");
      check("it recovers at once, not after five minutes", Date.now() - began < 40_000);
    },
  },
  {
    id: "public-settings-when-the-database-fails",
    rows: ["N58"],
    async run({ make, check, note, device }) {
      const { page: admin } = await signedInAdmin(make, "settings-down");
      await failRpc("get_public_app_settings");
      await saveAppName(admin, `Outage ${device}`);
      const page = make();
      await page.open("/login");
      const during = await page.js("document.title");
      await page.shot("defaults-while-down");
      check("the forced failure was hit", (await faults.hits()).some(({ id }) => id === "get_public_app_settings"));
      check("the page works with the default name", String(during).includes("Pareto"), during);
      await faults.clear();
      const began = Date.now();
      await until("the saved name", async () => {
        await page.open("/login");
        return String(await page.js("document.title")).includes(`Outage ${device}`);
      }, 90_000);
      const seconds = Math.round((Date.now() - began) / 1000);
      note("seconds until the real settings are back", seconds);
      check("the failure is not kept for five minutes", seconds < 60, seconds);
      await page.shot("recovered");
      await saveAppName(admin, "Pareto");
    },
  },
  {
    id: "notifications-switch",
    rows: ["extra:/admin/settings", "E1"],
    async run({ make, check, note }) {
      const { page } = await signedInAdmin(make, "switch");
      const state = () => page.js("document.querySelector('#email_welcome_enabled')?.getAttribute('data-state') ?? 'missing'");
      const saved = () => (sql("select coalesce((select value::text from public.app_settings where key='email_welcome_enabled'), 'true')").includes("false") ? "unchecked" : "checked");
      const other = { checked: "unchecked", unchecked: "checked" };
      for (let round = 1; round <= 3; round += 1) {
        await page.open("/admin/settings/notifications");
        await until("the switch", async () => (await state()) !== "missing", 20_000);
        const seen = [];
        for (let look = 0; look < 6; look += 1) {
          seen.push(await state());
          await sleep(200);
        }
        const before = saved();
        note(`round ${round}`, { saved: before, seen });
        check(`round ${round}: the switch shows what is saved, and does not blink`, seen.every((each) => each === before), { saved: before, seen });
        await failRpc("update_notification_flag");
        await page.press("#email_welcome_enabled");
        await page.see("Could not update welcome email");
        await sleep(800);
        if (round === 1) await page.shot("failed");
        check(`round ${round}: a failed switch goes back`, (await state()) === before && saved() === before, { saved: saved(), before, now: await state() });
        await faults.clear();
        for (const wanted of [other[before], before]) {
          await page.press("#email_welcome_enabled");
          await until(`the switch and the database at ${wanted}`, async () => (await state()) === wanted && saved() === wanted);
          await sleep(1500);
          check(`round ${round}: it stays ${wanted}`, (await state()) === wanted, await state());
        }
      }
    },
  },
  {
    id: "root-layout-fails",
    forcedErrors: /forced failure in the root layout/,
    rows: ["N50"],
    async run({ make, check, note }) {
      const page = make({ initScript: new URL("../break-root-layout.js", import.meta.url).pathname });
      await page.start();
      await page.run(["open", `${process.env.APP_URL}/login`]);
      await sleep(4000);
      const facts = await page.shot("global-error");
      note("page", { text: (await page.text()).slice(0, 300), title: facts.title });
      check("the own error screen shows, not the one of Next.js", (await page.seesNow("Something went wrong")) && (await page.seesNow("Try again")) && !(await page.seesNow("a client-side exception has occurred")), (await page.text()).slice(0, 300));
      check("the title says it", facts.title.includes("Something went wrong"), facts.title);
      await page.js("window.walkRepair()");
      await page.click("Try again");
      await page.see("Enter your email below", 15_000);
      await page.shot("after-try-again");
      check("Try again recovers", true);
    },
  },
  {
    id: "audit-of-an-email-change",
    rows: ["new:audit of an email change"],
    async run({ make, check, note }) {
      const { page: theirs, user } = await signedIn(make, "audited");
      await theirs.open("/portal/account/security");
      await theirs.press('[data-testid="change-email-trigger"]');
      await sleep(400);
      await theirs.fill('input[name="email"]', newEmail("audited-new"));
      await theirs.fill('input[name="currentPassword"]', "Wrong-password-1");
      await theirs.click("Change email");
      await theirs.see("Current password is incorrect.");
      await theirs.fill('input[name="currentPassword"]', PASSWORD);
      await theirs.click("Change email");
      await theirs.see("Confirmation sent");
      await theirs.run(["open", "about:blank"]);
      await sleep(1500);
      const requested = (rows) => rows.filter((text) => /email.change.requested/i.test(text));
      const count = (where) => Number(sql(`select count(*) from public.audit_logs where ${where}`));
      check("the database has one request", count(`user_id='${user.id}' and action='email_change_requested'`) === 1);
      check("a wrong password leaves no failed entry", count(`user_id='${user.id}' and action like '%failed'`) === 0);
      const acted = count(`user_id='${user.id}'`);
      const total = count(`user_id='${user.id}' or entity_id='${user.id}'`);
      note("rows of the person", { acted, total });

      const { page } = await signedInAdmin(make, "audit-reader");
      await page.open("/admin/audit-logs");
      await until("the rows", async () => (await auditRows(page)).length > 1, 20_000);
      await page.fill('[aria-label="Search audit logs"]', user.id);
      await page.at(`search=${user.id}`);
      await until("the rows of the person", async () => (await auditRows(page)).length === total, 15_000).catch(() => undefined);
      const found = await auditRows(page);
      check("the id finds every row of the person", acted >= 2 && found.length === total && found.filter((text) => text.includes(user.email)).length === acted, found);
      check("one row of the request", requested(found).length === 1, found);
      const facts = await page.shot("search-by-id");
      check("no sideways scroll", facts.scrollWidth <= facts.clientWidth);

      await page.press('[aria-label="Filter by action"]');
      await sleep(500);
      const options = await page.js("[...document.querySelectorAll('[role=option]')].map((el) => el.innerText.trim())");
      note("actions in the filter", options);
      check("the filter lists the request", options.includes("Email Change Requested"), options);
      check("the filter lists no failed action", options.length > 5 && !options.some((text) => /Reauth Failed|Update Failed|Signout Others Failed/.test(text)), options);
      await page.shot("action-filter");
      await page.click("Email Change Requested", { role: "option" });
      await page.at("action=email_change_requested");
      await until("one row", async () => (await auditRows(page)).length === 1, 15_000).catch(() => undefined);
      const filtered = await auditRows(page);
      check("the filter leaves only the request", filtered.length === 1 && requested(filtered).length === 1, filtered);
      await page.shot("filtered");

      await deleteUser(user.id);
      await page.open(`/admin/audit-logs?search=${user.id}`);
      await page.see("Deleted user");
      const after = await auditRows(page);
      check("the id still finds the rows after the person is deleted", after.length === total, { total, after });
      await page.shot("after-deletion");
    },
  },
  {
    id: "search-pasted-id",
    rows: ["new:a pasted id with spaces around it"],
    async run({ make, check, note }) {
      const { page, user } = await signedInAdmin(make, "pasted");
      const rows = () => page.js("[...document.querySelectorAll('main tbody tr')].map((row) => row.innerText)");
      const lists = [
        { name: "audit", path: "/admin/audit-logs", field: '[aria-label="Search audit logs"]' },
        { name: "users", path: "/admin/users", field: '[aria-label="Search users"]' },
      ];
      for (const { name, path, field } of lists) {
        const search = () => page.js("new URL(location.href).searchParams.get('search') ?? ''").then(String);
        for (const [place, typed] of [["end", `${user.id} `], ["start", ` ${user.id}`]]) {
          await page.open(path);
          await until("the rows", async () => (await rows()).length > 1, 20_000);
          await page.fill(field, typed);
          await until("the search in the address", async () => (await search()).includes(user.id));
          await sleep(3000);
          const found = await rows();
          const text = String(await page.js("document.querySelector('main').innerText"));
          await page.shot(`${name}-space-at-the-${place}`);
          check(`${name}, space at the ${place}: only the rows of that person`, found.length > 0 && found.every((row) => row.includes(user.email)), { found, text: text.slice(0, 400) });
          check(`${name}, space at the ${place}: no error`, !/could not load|something went wrong/i.test(text), text.slice(0, 400));
          check(`${name}, space at the ${place}: the field keeps the id`, String(await page.js(`document.querySelector('${field}').value`)).trim() === user.id);
        }
        await page.press('[aria-label="Clear search"]');
        await until("the whole list", async () => (await rows()).some((row) => !row.includes(user.email)), 15_000);
        check(`${name}: clearing empties the field and the address`, (await page.js(`document.querySelector('${field}').value`)) === "" && (await search()) === "");
        await page.fill(field, "ab");
        await page.see("Type at least 3 characters");
        await sleep(1200);
        check(`${name}: a too short text shows the hint and does not search`, (await search()) === "" && (await rows()).length > 1, await search());
        await page.shot(`${name}-too-short`);
        await page.press('[aria-label="Clear search"]');
        await sleep(600);
        check(`${name}: clearing takes the hint away`, !(await page.seesNow("Type at least 3 characters")));
        await page.fill(field, "    ");
        await sleep(3000);
        const blank = String(await page.js("document.querySelector('main').innerText"));
        check(`${name}: only spaces list everybody, with no error`, (await rows()).some((row) => !row.includes(user.email)) && !/could not load|something went wrong/i.test(blank), blank.slice(0, 400));
        for (const [place, address] of [["end", `${user.id}%20`], ["start", `%20${user.id}`]]) {
          await page.open(`${path}?search=${address}`);
          await sleep(4000);
          const found = await rows();
          const text = String(await page.js("document.querySelector('main').innerText"));
          await page.shot(`${name}-address-with-space-at-the-${place}`);
          check(`${name}, address with a space at the ${place}: only the rows of that person, no error`, found.length > 0 && found.every((row) => row.includes(user.email)) && !/could not load|something went wrong/i.test(text), { found, text: text.slice(0, 400) });
        }
      }
    },
  },
];
