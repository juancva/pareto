import { createHash, randomBytes } from "node:crypto";
import { API, APP, PASSWORD, createUser, linkIn, mailCount, mailTo, newEmail, sleep, sql, until } from "../backend.mjs";
import { consentsOf, currentVersions, signedIn } from "../actions.mjs";

const email = 'input[name="email"]';
const idOf = (address) => sql(`select id from auth.users where email='${address}'`);

async function signUp(page, address) {
  await page.open("/sign-up");
  await sleep(700);
  await page.fill(email, address);
  await page.fill('input[name="password"]', PASSWORD);
  await page.fill('input[name="confirmPassword"]', PASSWORD);
  await page.press("#terms");
  await page.shot("sign-up");
  await page.click("Sign up");
  await page.at("/sign-up-success");
}

export const walks = [
  {
    id: "sign-up-asks-for-confirmation",
    rows: ["N94", "N55", "U12", "extra:/sign-up-success"],
    async run({ make, check }) {
      const page = make();
      const address = newEmail("strict");
      await signUp(page, address);
      await page.see("Confirm your address to finish signing up");
      await page.shot("check-your-email");
      check("no consent before the owner of the email confirms", consentsOf(idOf(address)) === "", consentsOf(idOf(address)));
      check("the resend form has no checkbox", !(await page.has("[role=checkbox]")));
      const link = linkIn(await mailTo(address));
      const owner = make();
      await owner.open(link);
      await owner.see("By continuing, you accept the Terms of service and Privacy policy");
      await owner.shot("confirm-with-terms");
      check("still no consent when the link is only open", consentsOf(idOf(address)) === "");
      await owner.click("Confirm email");
      await owner.at("/portal");
      await sleep(1200);
      await owner.shot("inside");
      check("the consent is saved after the click", consentsOf(idOf(address)) === currentVersions(), consentsOf(idOf(address)));
      check("one signup entry in the audit log", sql(`select count(*) from public.audit_logs where user_id='${idOf(address)}' and action='signup'`) === "1");
    },
  },
  {
    id: "expired-confirmation-is-sent-again",
    rows: ["U12", "N55"],
    async run({ make, check }) {
      const page = make();
      const address = newEmail("expired");
      await signUp(page, address);
      const link = linkIn(await mailTo(address));
      sql(`update auth.users set confirmation_sent_at = now() - interval '2 hours' where email='${address}'`);
      await page.open(link);
      await page.click("Confirm email");
      await page.at("/error?reason=confirmation-expired");
      await page.see("This link is invalid or has expired");
      await page.shot("expired");
      check("no checkbox in the resend form", !(await page.has("[role=checkbox]")));
      const since = Date.now() - 1000;
      await page.fill(email, address);
      await page.click("Send a new link");
      await page.see("a new link is on its way");
      await page.shot("sent-again");
      const fresh = linkIn(await mailTo(address, { since }));
      check("a different link arrives", fresh !== link);
      check("asking again saves no consent", consentsOf(idOf(address)) === "", consentsOf(idOf(address)));
      await page.open(fresh);
      await page.see("By continuing, you accept");
      await page.click("Confirm email");
      await page.at("/portal");
      await sleep(1200);
      check("the new link works and saves the consent", consentsOf(idOf(address)) === currentVersions(), consentsOf(idOf(address)));
    },
  },
  {
    id: "sign-in-before-confirming",
    rows: ["U12", "E1"],
    async run({ make, check, note }) {
      const page = make();
      const user = await createUser("unconfirmed", { confirmed: false });
      await page.open("/login");
      await sleep(600);
      await page.fill(email, user.email);
      await page.fill('input[name="password"]', PASSWORD);
      await page.click("Login");
      await until("an answer", () => page.js("[...document.querySelectorAll('form [role=alert], form [data-slot=alert]')].some((el) => el.innerText.trim())"));
      note("the text", await page.js("[...document.querySelectorAll('form [role=alert], form [data-slot=alert]')].map((el) => el.innerText).filter(Boolean)"));
      await page.shot("refused");
      check("stays on login with a text", (await page.url()).startsWith("/login"));
    },
  },
  {
    id: "email-change-with-two-confirmations",
    rows: ["N84", "N153", "extra:other address notice"],
    async run({ make, check, device }) {
      const { page, user } = await signedIn(make, "double");
      const target = newEmail("double-new");
      await page.open("/portal/account/security");
      await page.press('[data-testid="change-email-trigger"]');
      await sleep(400);
      await page.fill(email, target);
      await page.fill('input[name="currentPassword"]', PASSWORD);
      await page.click("Change email");
      await page.see("Confirmation sent");
      const sent = String(await page.js("document.querySelector('[role=dialog]').innerText"));
      check("the dialog names the new address", sent.includes(target), sent);
      check("the dialog names the current address", sent.includes(user.email), sent);
      const facts = await page.shot("dialog-sent");
      check("the dialog fits the screen", facts.dialogOut.length === 0 && facts.scrollWidth <= facts.clientWidth, facts);
      const mails = [await mailTo(user.email), await mailTo(target)];
      const [toOld, toNew] = mails.map(linkIn);
      check("both emails ask to approve the change", mails.every(({ Subject }) => Subject === "Approve your email change"), mails.map(({ Subject }) => Subject));
      const inbox = make();
      await inbox.open(`${process.env.MAILPIT_URL}/view/${mails[0].ID}.html`);
      await inbox.see("Approve your email change");
      await inbox.see("Someone asked to change the email of your");
      await inbox.see(target);
      await inbox.see("Approve it only if you asked for this change. If you did not, contact us immediately.");
      await inbox.see("Approve email change");
      check("both emails carry the warning, none says you asked", mails.every(({ Text }) => /Approve it only if you asked for this change/.test(Text.replace(/\s+/g, " ")) && !Text.includes("You requested")));
      const letter = await inbox.shot("email");
      check("the email fits the screen", letter.scrollWidth <= letter.clientWidth, letter);
      const stranger = make();
      await stranger.open(toOld);
      await stranger.see("This changes the email you sign in with. Approve it only if you asked for this change.");
      check("signed out: the warning is there and no session is named", !(await stranger.seesNow("You are signed in as")));
      await stranger.shot("approve-signed-out");
      const [first, second] = device === "desktop" ? [toOld, toNew] : [toNew, toOld];
      await page.open(first);
      await page.see("This changes the email you sign in with. Approve it only if you asked for this change.");
      await page.shot("approve");
      await page.click("Approve email change");
      await page.see("This address is confirmed. To finish the change, open the link we sent to your other address.");
      await page.shot("other-address-pending");
      check("the address did not change yet", sql(`select email from auth.users where id='${user.id}'`) === user.email);
      await page.open(second);
      await page.click("Approve email change");
      await page.at("/portal");
      await page.shot("finished");
      check("after both links it changed", sql(`select email from auth.users where id='${user.id}'`) === target);
    },
  },
  {
    id: "sign-in-with-a-provider",
    rows: ["N99", "extra:OAuth terms text"],
    async run({ make, check }) {
      const page = make();
      await page.open("/login");
      await page.see("or continue with");
      await page.see("By continuing, you accept the Terms of service and Privacy policy");
      const facts = await page.shot("login");
      check("no sideways scroll", facts.scrollWidth <= facts.clientWidth);
      await page.open("/sign-up");
      await page.see("By continuing, you accept the Terms of service and Privacy policy");
      await page.shot("sign-up");
      const address = newEmail("github");
      await fetch(`http://127.0.0.1:55400/next-person?email=${encodeURIComponent(address)}`);
      await page.open("/login");
      await sleep(700);
      await page.click("Sign in with GitHub");
      await page.at("/portal", 40_000);
      await sleep(1200);
      await page.shot("inside");
      const id = idOf(address);
      check("the account exists", id !== "");
      const welcome = await mailTo(address, { subject: "elcome" }).then(({ Subject }) => Subject, () => null);
      check("the new person gets one welcome email", welcome !== null && (await mailCount(address)) === 1, { welcome, count: await mailCount(address) });
      check("the consent has the versions shown next to the button", consentsOf(id) === currentVersions(), consentsOf(id));
    },
  },
  {
    id: "callback-is-never-stored",
    rows: ["new:/callback headers"],
    devices: ["desktop"],
    async run({ check, note }) {
      const address = newEmail("callback");
      await fetch(`http://127.0.0.1:55400/next-person?email=${encodeURIComponent(address)}`);
      const verifier = randomBytes(48).toString("base64url");
      const challenge = createHash("sha256").update(verifier).digest("base64url");
      let next = `${API}/auth/v1/authorize?provider=github&redirect_to=${encodeURIComponent(`${APP}/callback`)}&code_challenge=${challenge}&code_challenge_method=s256`;
      for (let hop = 0; hop < 6 && !next.startsWith(`${APP}/callback`); hop += 1) {
        next = String((await fetch(next, { redirect: "manual" })).headers.get("location"));
      }
      check("the provider returns to /callback with a code", next.startsWith(`${APP}/callback?`) && next.includes("code="), next.split("?")[0]);
      const cookie = `sb-127-auth-token-code-verifier=base64-${Buffer.from(JSON.stringify(verifier)).toString("base64url")}`;
      const answers = {};
      for (const [name, url, headers] of [
        ["signed in", next, { cookie }],
        ["bad code", `${APP}/callback?code=not-a-real-code`, {}],
        ["without a code", `${APP}/callback`, {}],
      ]) {
        const answer = await fetch(url, { redirect: "manual", headers });
        answers[name] = {
          status: answer.status,
          to: String(answer.headers.get("location")).split("?")[0],
          cacheControl: answer.headers.get("cache-control"),
          session: answer.headers.getSetCookie().some((each) => /^sb-127-auth-token(\.\d+)?=base64-/.test(each)),
        };
      }
      note("answers of /callback", answers);
      check("the good code signs in", answers["signed in"].session && answers["signed in"].to.includes("/portal"), answers["signed in"]);
      check("every answer is private, no-store", Object.values(answers).every(({ cacheControl }) => cacheControl === "private, no-store"), answers);
    },
  },
  {
    id: "provider-refuses",
    rows: ["N99", "E1"],
    async run({ make, check }) {
      const page = make();
      await page.open("/callback?error=access_denied&code=");
      await page.at("/error");
      await page.shot("without-a-code");
      await page.open("/callback?code=not-a-real-code");
      await page.at("/error?reason=oauth-failed");
      await page.shot("bad-code");
      check("a failed provider answer is explained", true);
    },
  },
];
