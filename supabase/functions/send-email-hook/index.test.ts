Deno.env.set("SEND_EMAIL_HOOK_TEST", "1");
Deno.env.set("ENV", "production");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');
Deno.env.set("RESEND_API_KEY", "test-resend-key");
Deno.env.set("RESEND_FROM_EMAIL", "noreply@example.test");
Deno.env.set("LOCAL_EMAIL_CAPTURE", "false");
Deno.env.set("NEXT_PUBLIC_SITE_URL", "http://x");

const SECRET = "v1,whsec_" + btoa("test-signing-key-32-bytes-padding!");
Deno.env.set("SEND_EMAIL_HOOK_SECRET", SECRET);

import {
  assertEquals,
  assertMatch,
  assertNotEquals,
  assertStringIncludes,
} from "jsr:@std/assert@1";
import { FakeTime } from "jsr:@std/testing@1/time";

import { brand } from "../_shared/brand.ts";
import { captureConsole } from "../_shared/capture-console.ts";
import { EMAIL_CATALOG, type EmailKey, EXAMPLE_LINK } from "../_shared/emails/catalog.ts";
import { previewEmail } from "../_shared/emails/compose.ts";
import {
  answerWithStubbedLogs,
  type CapturedRequest,
  type FetchRoutes,
  withStubbedFetch,
} from "../_shared/stub-fetch.ts";
import {
  ONLY_IN_THE_EDIT,
  UNUSABLE_TEXTS,
  whileTheFirstRenderFails,
} from "../_shared/unusable-text.ts";
import { withAppName } from "../_shared/with-app-name.ts";
import { withoutLinks } from "../_shared/without-links.ts";

const { handler } = await import("./index.ts");
const answerTo = async (req: Request) => (await answerWithStubbedLogs(handler, req)).response;

async function sign(id: string, ts: string, body: string): Promise<string> {
  const base64Secret = SECRET.slice("v1,whsec_".length);
  const keyBytes = Uint8Array.from(atob(base64Secret), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes.buffer as ArrayBuffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${ts}.${body}`)),
  );
  return "v1," + btoa(String.fromCharCode(...mac));
}

function nowTs(): string {
  return String(Math.floor(Date.now() / 1000));
}

async function signedRequest(body: string, id = "msg_" + Math.random()): Promise<Request> {
  const ts = nowTs();
  return new Request("http://localhost/send-email-hook", {
    method: "POST",
    headers: {
      "webhook-id": id,
      "webhook-timestamp": ts,
      "webhook-signature": await sign(id, ts, body),
      "Content-Type": "application/json",
    },
    body,
  });
}

Deno.test("non-POST returns 405", async () => {
  const res = await handler(new Request("http://localhost/send-email-hook", { method: "GET" }));
  assertEquals(res.status, 405);
});

Deno.test("oversized body returns 413 (cap before parse)", async () => {
  const huge = "x".repeat(40_000);
  const req = new Request("http://localhost/send-email-hook", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: huge,
  });
  const res = await handler(req);
  assertEquals(res.status, 413);
});

Deno.test("missing signature headers returns 401", async () => {
  const body = JSON.stringify({ user: { email: "a@b.com" }, email_data: {} });
  const req = new Request("http://localhost/send-email-hook", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
  const res = await answerTo(req);
  assertEquals(res.status, 401);
});

Deno.test("tampered body returns 401 (signature over raw body)", async () => {
  const body = JSON.stringify({
    user: { email: "a@b.com" },
    email_data: { token: "384206", email_action_type: "signup" },
  });
  const req = await signedRequest(body);
  const tampered = new Request("http://localhost/send-email-hook", {
    method: "POST",
    headers: req.headers,
    body: body.replace("a@b.com", "evil@b.com"),
  });
  const res = await answerTo(tampered);
  assertEquals(res.status, 401);
});

Deno.test("a link email without token_hash returns 400", async () => {
  const body = JSON.stringify({
    user: { email: "a@b.com" },
    email_data: { email_action_type: "recovery" },
  });
  const req = await signedRequest(body);
  const res = await answerTo(req);
  assertEquals(res.status, 400);
});

const KEY = SECRET.slice("v1,whsec_".length);
for (const [secret, what, status] of [
  [`v1,whsec_${KEY}`, "with its version", 400],
  [`whsec_${KEY}`, "without its version", 400],
  [`v1,${KEY}`, "without whsec_", 401],
] as const) {
  Deno.test(`a secret ${what} answers ${status} to a signed body that is not JSON`, async () => {
    Deno.env.set("SEND_EMAIL_HOOK_SECRET", secret);
    try {
      assertEquals((await answerTo(await signedRequest("not json"))).status, status);
    } finally {
      Deno.env.set("SEND_EMAIL_HOOK_SECRET", SECRET);
    }
  });
}

Deno.test("valid signature but missing user email returns 400", async () => {
  const body = JSON.stringify({
    user: {},
    email_data: { token_hash: "th", email_action_type: "signup" },
  });
  const req = await signedRequest(body);
  const res = await answerTo(req);
  assertEquals(res.status, 400);
});

Deno.test("email_change without new_email returns 400 (fail-closed)", async () => {
  const body = JSON.stringify({
    user: { email: "old@b.com" },
    email_data: {
      token_hash: "th-old",
      token_hash_new: "th-new",
      email_action_type: "email_change",
    },
  });
  const req = await signedRequest(body);
  const res = await answerTo(req);
  assertEquals(res.status, 400);
});

const AUTH_EMAIL_KEY = /^auth-email\/[0-9a-f]{64}$/;

async function deliver(payload: unknown, routes: FetchRoutes = {}, id?: string) {
  let status = 0;
  let retryAfter: string | null = null;
  let requests: CapturedRequest[] = [];
  const healthyRoutes: FetchRoutes = {
    "/rest/v1/rpc/log_email": () => new Response(null, { status: 204 }),
    "/rest/v1/rpc/log_event": () => Response.json(null),
    "/rest/v1/rpc/create_sign_up_code": () => Response.json("384206"),
    "/rest/v1/rpc/is_awaiting_first_password": () => Response.json(false),
    "/rest/v1/email_template_versions": () => Response.json([]),
    "/emails": () => Response.json({ id: "email_1" }),
  };
  let answer: unknown;
  await withStubbedFetch({ ...healthyRoutes, ...routes }, async (captured) => {
    const response = await handler(await signedRequest(JSON.stringify(payload), id));
    status = response.status;
    retryAfter = response.headers.get("retry-after");
    answer = await response.json();
    requests = captured;
  });
  const bodiesOf = (target: string) =>
    requests.filter(({ path }) => path === target).map(({ body }) => JSON.parse(body));
  return {
    status,
    retryAfter,
    answer,
    templateReads: requests
      .filter(({ path }) => path === "/rest/v1/email_template_versions")
      .map(({ query }) => query.get("template_key")),
    codeRequests: bodiesOf("/rest/v1/rpc/create_sign_up_code"),
    emails: bodiesOf("/emails"),
    sendKeys: requests
      .filter(({ path }) => path === "/emails")
      .map(({ headers }) => headers.get("idempotency-key")),
    records: bodiesOf("/rest/v1/rpc/log_email"),
    errors: bodiesOf("/rest/v1/rpc/log_event"),
    subjectsAsked: bodiesOf("/rest/v1/rpc/is_awaiting_first_password"),
  };
}

Deno.test("the hook logs name the action, never the recipient", async () => {
  const body = JSON.stringify({
    user: { email: "sarah@example.test" },
    email_data: { token_hash: "th-logs", email_action_type: "recovery" },
  });
  const logged = await captureConsole(() =>
    withStubbedFetch(
      {
        "/rest/v1/rpc/log_email": () => new Response(null, { status: 204 }),
        "/rest/v1/email_template_versions": () => Response.json([]),
        "/emails": () => Response.json({ id: "email_1" }),
      },
      async () => {
        assertEquals((await handler(await signedRequest(body))).status, 200);
      },
    ),
  );
  assertStringIncludes(logged, "email sent");
  assertEquals(logged.includes("example.test"), false);
});

const emailChangedPayload = (oldEmail?: string) =>
  JSON.stringify({
    user: { email: "new@example.test" },
    email_data: {
      token_hash: "",
      email_action_type: "email_changed_notification",
      old_email: oldEmail,
    },
  });

Deno.test("after an email change the old address gets the notice, without a link", async () => {
  const { status, emails } = await deliver(JSON.parse(emailChangedPayload("old@example.test")));
  assertEquals(status, 200);
  assertEquals(
    emails.map(({ to }) => to),
    [["old@example.test"]],
  );
  for (const part of [emails[0].html, emails[0].text]) {
    assertStringIncludes(part, withoutLinks("new@example.test"));
    assertEquals(part.includes("new@example.test"), false, "it cannot become a link");
  }
  assertEquals(emails[0].html.includes("token_hash"), false);
});

Deno.test("an email change notice without the old address returns 400", async () => {
  assertEquals((await answerTo(await signedRequest(emailChangedPayload()))).status, 400);
});

const emailChange = (hashes: Record<string, string>) => ({
  user: { email: "current@example.test", new_email: "new@example.test" },
  email_data: { email_action_type: "email_change", ...hashes },
});

const linkByRecipient = (emails: { to: string[]; html: string }[]) =>
  Object.fromEntries(emails.map(({ to, html }) => [to[0], html.match(/token_hash=([\w-]+)/)?.[1]]));

Deno.test("a secure email change writes to both addresses, each with its own link", async () => {
  const { status, emails } = await deliver(
    emailChange({
      token: "111111",
      token_hash_new: "hash-for-current",
      token_new: "222222",
      token_hash: "hash-for-new",
    }),
  );
  assertEquals(status, 200);
  assertEquals(emails.length, 2);
  assertEquals(linkByRecipient(emails), {
    "current@example.test": "hash-for-current",
    "new@example.test": "hash-for-new",
  });
  for (const { subject, html } of emails) {
    assertEquals(subject, "Approve your email address change");
    assertStringIncludes(html, "Approve email change");
    assertStringIncludes(html, "We received a request to change the email address");
    assertStringIncludes(html, "If you didn&#x27;t ask for this, don&#x27;t approve it");
    assertEquals(html.includes("You requested"), false);
    assertStringIncludes(html, withoutLinks("new@example.test"));
  }
});

Deno.test(
  "a change of address reads its text once, and each address gets its own link",
  async () => {
    const { status, emails, errors, templateReads } = await deliver(
      emailChange({ token_hash_new: "unread-current", token_hash: "unread-new" }),
      { "/rest/v1/email_template_versions": UNUSABLE_TEXTS["a read that fails"]! },
    );
    assertEquals([status, templateReads.length, errors.length], [200, 1, 1]);
    assertEquals(linkByRecipient(emails), {
      "current@example.test": "unread-current",
      "new@example.test": "unread-new",
    });
  },
);

Deno.test("without secure email change only the new address gets a link", async () => {
  const { status, emails } = await deliver(
    emailChange({ token: "222222", token_hash: "hash-single", token_hash_new: "", token_new: "" }),
  );
  assertEquals(status, 200);
  assertEquals(emails.length, 1);
  assertEquals(linkByRecipient(emails), { "new@example.test": "hash-single" });
});

Deno.test(
  "a secure change that fails for one address is retried with the key of each email",
  async () => {
    const payload = emailChange({ token_hash_new: "retry-current", token_hash: "retry-new" });
    let attempts = 0;
    const secondFails = () =>
      ++attempts === 2
        ? Response.json(
            { name: "application_error", message: "cannot reach new@example.test" },
            { status: 500 },
          )
        : Response.json({ id: "email_1" });
    const first = await deliver(payload, { "/emails": secondFails });
    assertEquals(first.status, 502);
    assertEquals(
      first.errors.map(({ p_source, p_message }) => [p_source, p_message]),
      [["send-email-hook", "transport reported failure"]],
    );
    assertEquals(first.errors[0].p_context, {
      action: "email_change",
      code: "EMAIL_001",
      provider_error: "application_error",
    });
    assertEquals(first.emails.length, 2);

    const retry = await deliver(payload);
    assertEquals(retry.status, 200);
    const keyByAddress = ({ emails, sendKeys }: typeof first) =>
      Object.fromEntries(emails.map(({ to }, sent) => [to, sendKeys[sent]]));
    assertEquals(keyByAddress(retry), keyByAddress(first));
    assertEquals(new Set(first.sendKeys).size, 2);
    for (const key of first.sendKeys) assertMatch(key ?? "", AUTH_EMAIL_KEY);
  },
);

Deno.test("Auth is asked to retry while the same email is still being sent", async () => {
  const { status, retryAfter, records } = await deliver(codeEmail("recovery", "384206"), {
    "/emails": () =>
      Response.json({ name: "concurrent_idempotent_requests", message: "busy" }, { status: 409 }),
  });
  assertEquals([status, retryAfter], [503, "2"]);
  assertEquals(records, []);
});

const codeEmail = (action: string, token: string, tokenHash = `hash-${crypto.randomUUID()}`) => ({
  user: { email: "sarah@example.test" },
  email_data: {
    email_action_type: action,
    token,
    token_hash: tokenHash,
  },
});

Deno.test("a sign-up code says what to do when its page is closed", async () => {
  const { emails } = await deliver(codeEmail("signup", "9517304286"));
  assertStringIncludes(
    emails[0].text.replace(/\s+/g, " "),
    "If you closed that page, sign up again",
  );
});

for (const action of ["signup", "reauthentication"]) {
  Deno.test(`${action} sends the code, never a link`, async () => {
    const { status, emails, records } = await deliver(codeEmail(action, "384206", "code-hash"));
    assertEquals(status, 200);
    assertEquals(emails.length, 1);
    assertStringIncludes(emails[0].html, withoutLinks(brand.appName));
    assertStringIncludes(emails[0].html, "384206");
    assertStringIncludes(emails[0].text, "384206");
    assertEquals(emails[0].html.includes("code-hash"), false);
    assertEquals(emails[0].html.includes("/confirm"), false);
    assertEquals(records[0].p_template, action);
    assertEquals(JSON.stringify([emails[0].subject, records]).includes("384206"), false);
  });
}

Deno.test("an identity code without its digits returns 400", async () => {
  assertEquals((await deliver(codeEmail("reauthentication", ""))).status, 400);
});

Deno.test("a sign-up without a token to protect returns 400", async () => {
  assertEquals((await deliver(codeEmail("signup", "9517304286", ""))).status, 400);
});

Deno.test("a sign-up email carries our code, and never the digits of Supabase Auth", async () => {
  const { emails, codeRequests } = await deliver(codeEmail("signup", "9517304286", "own-code"));
  assertEquals(codeRequests, [{ p_email: "sarah@example.test", p_token_hash: "own-code" }]);
  assertStringIncludes(emails[0].text, "384206");
  assertEquals(JSON.stringify(emails).includes("9517304286"), false);
});

Deno.test(
  "too many codes reach the person through Supabase Auth, and nothing is sent",
  async () => {
    const { status, answer, emails, errors } = await deliver(codeEmail("signup", "9517304286"), {
      "/rest/v1/rpc/create_sign_up_code": () =>
        Response.json({ code: "SUC01", message: "Too many" }, { status: 400 }),
    });
    assertEquals(status, 200, "Supabase Auth relays the message only of a 200");
    assertEquals(answer, { error: { http_code: 429, message: "too_many_codes" } });
    assertEquals([emails, errors], [[], []]);
  },
);

Deno.test("a code that could not be stored sends nothing and is recorded", async () => {
  const { status, emails, errors } = await deliver(codeEmail("signup", "9517304286"), {
    "/rest/v1/rpc/create_sign_up_code": () =>
      Response.json({ code: "XX000", message: "down" }, { status: 500 }),
  });
  assertEquals(status, 500);
  assertEquals(emails, []);
  assertEquals(errors.length, 1);
});

const passwordChanged = (email: string) => ({
  user: { id: crypto.randomUUID(), email },
  email_data: {
    token_hash: "",
    email_action_type: "password_changed_notification",
  },
});

Deno.test("after a password change the person gets the notice, without a link", async () => {
  const { status, emails } = await deliver(passwordChanged("changed@example.test"));
  assertEquals(status, 200);
  assertEquals(
    emails.map(({ to, subject }) => [to, subject]),
    [[["changed@example.test"], "Your password was changed"]],
  );
  assertEquals(emails[0].html.includes("token_hash"), false);
});

const linkEmail = (action: string) => ({
  user: { email: "sarah@example.test" },
  email_data: { token_hash: `named-${action}`, email_action_type: action },
});

const everyEmail = {
  signup: codeEmail("signup", "9517304286"),
  reauthentication: codeEmail("reauthentication", "571920"),
  recovery: linkEmail("recovery"),
  magiclink: linkEmail("magiclink"),
  invite: linkEmail("invite"),
  email_change: emailChange({ token_hash: "named-change" }),
  "password change": passwordChanged("named@example.test"),
  "email changed": JSON.parse(emailChangedPayload("named@example.test")),
};
for (const [what, payload] of Object.entries(everyEmail)) {
  Deno.test(`the ${what} email of an app named like a site goes out, without a link`, async () => {
    const { status, emails } = await withAppName("example.app", () => deliver(payload));
    assertEquals([status, emails.length], [200, 1]);
    assertEquals(emails[0].from, '"example.app" <noreply@example.test>');
    assertEquals(/example\.app/.test(emails[0].html + emails[0].text), false);
  });
}

const TEMPLATE_OF: Record<string, EmailKey> = {
  signup: "confirm_email",
  reauthentication: "verification_code",
  recovery: "reset_password",
  magiclink: "sign_in_link",
  email_change: "confirm_new_email",
  "password change": "password_changed",
  "email changed": "email_changed",
};
const originalSubjectOf = (what: string) =>
  EMAIL_CATALOG[TEMPLATE_OF[what]!].original.subject.replace("{{app_name}}", brand.appName);

type AuthEmail = {
  user: { email: string };
  email_data: { email_action_type: string; token_hash: string; token?: string };
};

const freshly = ({ user, email_data }: AuthEmail) => ({
  user: { ...user, id: "auth-user-id", email: `${crypto.randomUUID()}@example.test` },
  email_data: { ...email_data, token_hash: `fallback-${crypto.randomUUID()}` },
});

function assertKeepsItsSecret(
  what: string,
  { email_data }: ReturnType<typeof freshly>,
  { html, text }: { html: string; text: string },
) {
  if (what === "password change" || what === "email changed") return;
  const secret = { signup: "384206", reauthentication: email_data.token }[what];
  const link = `http://x/confirm?token_hash=${email_data.token_hash}&type=${email_data.email_action_type}`;
  assertStringIncludes(text, secret ?? link);
  assertStringIncludes(html, secret ?? link.replace("&", "&amp;"));
}

for (const [what, payload] of Object.entries(everyEmail).filter(([key]) => key in TEMPLATE_OF)) {
  Deno.test(`the ${what} email uses its own template`, async () => {
    const request = freshly(payload);
    const { emails, templateReads, records } = await deliver(request);
    assertEquals(templateReads, [`eq.${TEMPLATE_OF[what]}`]);
    assertEquals(
      [emails.length, records.map(({ p_template }) => p_template)],
      [1, [request.email_data.email_action_type]],
    );
    assertEquals(records[0].p_user_id, undefined, "Auth has not committed the new user yet");
    assertEquals(
      JSON.stringify(records).includes(request.email_data.token_hash || "no token"),
      false,
    );
    assertEquals(emails[0].subject, originalSubjectOf(what));
    assertKeepsItsSecret(what, request, emails[0]);
    assertEquals(/\{\{|\}\}/.test(emails[0].text), false);
  });
}

const paragraph = (text: string, marks?: unknown[]) => ({
  type: "paragraph",
  content: [{ type: "text", text, marks }],
});

for (const [failure, answer] of Object.entries(UNUSABLE_TEXTS)) {
  Deno.test(`${failure} sends the original recovery email once, and is reported`, async () => {
    const request = freshly(everyEmail.recovery);
    const sent = await deliver(request, { "/rest/v1/email_template_versions": answer });
    assertEquals([sent.status, sent.emails.length, sent.errors.length], [200, 1, 1]);
    assertEquals(sent.emails[0].subject, originalSubjectOf("recovery"));
    assertKeepsItsSecret("recovery", request, sent.emails[0]);
  });
}

Deno.test("the dashboard invitation ignores the App invitation that an admin edited", async () => {
  const request = freshly(everyEmail.invite);
  const stored = {
    subject: "Edited",
    body: { type: "doc", content: [paragraph(ONLY_IN_THE_EDIT), { type: "emailButton" }] },
    button_label: "Open",
    button_url: null,
  };
  const { emails, errors, records, templateReads } = await deliver(request, {
    "/rest/v1/email_template_versions": () => Response.json([stored]),
  });
  assertEquals([templateReads, errors], [[], []]);
  assertEquals(
    records.map(({ p_template, p_user_id }) => [p_template, p_user_id]),
    [["invite", undefined]],
  );
  assertEquals(JSON.stringify(records).includes(request.email_data.token_hash), false);
  assertEquals(emails[0].subject, `You're invited to ${brand.appName}`);
  assertKeepsItsSecret("invite", request, emails[0]);
  assertStringIncludes(emails[0].text, "This invitation expires in 60 minutes.");
  assertEquals((emails[0].html + emails[0].text).includes(ONLY_IN_THE_EDIT), false);
  assertEquals(/\{\{|\}\}/.test(emails[0].text), false);
});

const BLOCK_OF: Record<string, string> = {
  signup: "emailCode",
  recovery: "emailButton",
  email_change: "emailButton",
};

for (const [what, payload] of Object.entries(everyEmail).filter(([key]) => key in BLOCK_OF)) {
  Deno.test(`a render that fails sends the original ${what} email once`, async () => {
    const stored = {
      subject: "Edited",
      body: { type: "doc", content: [paragraph(ONLY_IN_THE_EDIT), { type: BLOCK_OF[what] }] },
      button_label: "Open",
      button_url: null,
    };
    const routes = { "/rest/v1/email_template_versions": () => Response.json([stored]) };
    const usable = await deliver(freshly(payload), routes);
    assertEquals([usable.emails[0].subject, usable.errors], ["Edited", []]);
    assertStringIncludes(usable.emails[0].html, ONLY_IN_THE_EDIT);
    assertStringIncludes(usable.emails[0].text, ONLY_IN_THE_EDIT);

    const request = freshly(payload);
    const sent = await whileTheFirstRenderFails(() => deliver(request, routes));
    assertEquals([sent.status, sent.emails.length, sent.errors.length], [200, 1, 1]);
    assertEquals(sent.emails[0].subject, originalSubjectOf(what));
    assertEquals((sent.emails[0].html + sent.emails[0].text).includes(ONLY_IN_THE_EDIT), false);
    assertKeepsItsSecret(what, request, sent.emails[0]);
    assertEquals(sent.codeRequests.length, what === "signup" ? 1 : 0);
  });
}

const NOTICES = {
  "password change": ["http://x/forgot-password", "Reset password"],
  "email changed": [`mailto:${brand.supportEmail}`, "Contact support"],
} as const;
for (const what of ["password change", "email changed"] as const) {
  Deno.test(`the ${what} notice has a button that helps`, async () => {
    const [destination, label] = NOTICES[what];
    const { emails, errors } = await deliver(freshly(everyEmail[what]));
    const [button = ""] = emails[0].html.match(/<a [^>]*background-color[^>]*>.*?<\/a>/s) ?? [];
    assertStringIncludes(button, `href="${destination}"`);
    assertStringIncludes(button, label);
    assertStringIncludes(emails[0].text, destination.replace("mailto:", ""));
    assertEquals(errors, []);
  });

  Deno.test(`a saved ${what} notice without a button goes out as it was saved`, async () => {
    const stored = {
      subject: "Our own notice",
      body: { type: "doc", content: [paragraph("Write to {{support_email}}.")] },
      button_label: null,
      button_url: null,
    };
    const { emails, errors } = await deliver(freshly(everyEmail[what]), {
      "/rest/v1/email_template_versions": () => Response.json([stored]),
    });
    assertEquals([emails[0].subject, errors], ["Our own notice", []]);
    assertStringIncludes(emails[0].html, `Write to ${brand.supportEmail}.`);
    assertEquals(emails[0].html.includes(NOTICES[what][1]), false);
  });
}

const edited = (...blocks: unknown[]) => ({
  subject: "Choose a new {{app_name}} password",
  body: { type: "doc", content: blocks },
  button_label: "Choose it now",
  button_url: null,
});

const linkTo = (href: string) => paragraph("our guide", [{ type: "link", attrs: { href } }]);

async function resetEmail(answer: () => Response | Promise<Response>, tokenHash: string) {
  const { status, emails, errors, records } = await deliver(
    {
      user: { email: "sarah@example.test" },
      email_data: { token_hash: tokenHash, email_action_type: "recovery" },
    },
    { "/rest/v1/email_template_versions": answer },
  );
  assertEquals([status, emails.length], [200, 1]);
  assertEquals(JSON.stringify([errors, records]).includes(tokenHash), false);
  for (const part of [emails[0].html, emails[0].text]) assertStringIncludes(part, tokenHash);
  const { subject, html, text }: Record<"subject" | "html" | "text", string> = emails[0];
  return { subject, html, text, errors };
}

async function assertSameAsThePreview(content: unknown, html: string, tokenHash: string) {
  const preview = await previewEmail("reset_password", content);
  const link = `http://x/confirm?token_hash=${tokenHash}&amp;type=recovery`;
  assertEquals(preview.ok && preview.content.html.replaceAll(EXAMPLE_LINK, link), html);
}

Deno.test("the reset email carries the text that an admin saved, in both parts", async () => {
  const stored = edited(
    paragraph("It works for {{expires_in}}, <Sarah>."),
    { type: "emailButton" },
    linkTo("{{app_url}}/help"),
  );
  const { subject, html, text, errors } = await resetEmail(() => Response.json([stored]), "th-new");
  assertEquals(errors, []);
  assertEquals(subject, `Choose a new ${brand.appName} password`);
  assertStringIncludes(html, "It works for 60 minutes, &lt;Sarah&gt;.");
  assertStringIncludes(html, "Choose it now");
  assertStringIncludes(html, `>Choose a new ${withoutLinks(brand.appName)} password</h1>`);
  await assertSameAsThePreview(stored, html, "th-new");
  assertStringIncludes(html, 'href="http://x/help"');
  assertStringIncludes(text, "It works for 60 minutes, <Sarah>.");
  assertEquals((html + text).includes("We received a request"), false);
  assertEquals(html.split("th-new").length - 1, 3, "the button, and the link in the footer");
});

const original = [{ subject: null, body: null, button_label: null, button_url: null }];

Deno.test("a version without content sends the original, and reports nothing", async () => {
  const { subject, html, errors } = await resetEmail(() => Response.json(original), "th-null");
  assertEquals([subject, errors], ["Reset your password", []]);
  assertStringIncludes(html, "We received a request");
  await assertSameAsThePreview(EMAIL_CATALOG.reset_password.original, html, "th-null");
});

Deno.test("what follows the button is small print", async () => {
  const { html } = await resetEmail(() => Response.json(original), "th-print");
  const [before = "", after = ""] = html.slice(html.indexOf("<h1")).split("Reset password</");
  assertEquals(
    [before.includes("font-size:16px"), after.includes("font-size:16px")],
    [true, false],
  );
  assertStringIncludes(after, "font-size:14px");
});

Deno.test("a text with a variable that no longer exists sends the original once", async () => {
  const stored = edited(paragraph("For {{old_name}}"), { type: "emailButton" });
  const { subject, html, errors } = await resetEmail(() => Response.json([stored]), "th-old-name");
  assertEquals(subject, "Reset your password");
  assertStringIncludes(html, "We received a request");
  assertEquals(
    errors.map(({ p_context }) => p_context),
    [{ template_key: "reset_password", reason: "it has an error in: body" }],
  );
});

Deno.test("a link that is unsafe once it is filled sends the original, with its link", async () => {
  Deno.env.set("NEXT_PUBLIC_SITE_URL", "https://good.com@evil.com");
  try {
    const stored = edited({ type: "emailButton" }, linkTo("{{app_url}}/help"));
    const { subject, errors } = await resetEmail(() => Response.json([stored]), "th-throws");
    assertEquals([subject, errors.length], ["Reset your password", 1]);
  } finally {
    Deno.env.set("NEXT_PUBLIC_SITE_URL", "http://x");
  }
});

Deno.test("an email that the provider refuses is not sent again with the original", async () => {
  const stored = edited({ type: "emailButton" });
  const refused = await deliver(
    {
      user: { email: "sarah@example.test" },
      email_data: { token_hash: "th-502", email_action_type: "recovery" },
    },
    {
      "/rest/v1/email_template_versions": () => Response.json([stored]),
      "/emails": () => Response.json({ message: "down" }, { status: 500 }),
    },
  );
  assertEquals([refused.status, refused.emails.length], [502, 1]);
});

const repeatedChanges = {
  password: passwordChanged("twice@example.test"),
  email: JSON.parse(emailChangedPayload("twice@example.test")),
};
for (const [what, change] of Object.entries(repeatedChanges)) {
  Deno.test(`a second ${what} change right after the first is told too`, async () => {
    const [first, second] = [await deliver(change), await deliver(change)];
    assertEquals([first.emails.length, second.emails.length], [1, 1]);
    assertNotEquals(first.sendKeys, second.sendKeys);
  });

  Deno.test(`the same ${what} change delivered twice has one key`, async () => {
    const id = `msg_same_${what}`;
    assertEquals(
      (await deliver(change, {}, id)).sendKeys,
      (await deliver(change, {}, id)).sendKeys,
    );
  });
}

for (const action of ["recovery", "signup", "reauthentication"]) {
  Deno.test(`Auth repeating a ${action} email under a new id keeps its key`, async () => {
    const payload = codeEmail(action, "384206", "the-token-hash");
    const [first, repeated] = [await deliver(payload), await deliver(payload)];
    const another = await deliver(codeEmail(action, "517304", "another-token-hash"));
    assertEquals(first.sendKeys, repeated.sendKeys);
    assertMatch(first.sendKeys[0] ?? "", AUTH_EMAIL_KEY);
    assertNotEquals(first.sendKeys, another.sendKeys);
  });
}

Deno.test("another code to the same address, without a link, has another key", async () => {
  const withCode = (token: string) => deliver(codeEmail("reauthentication", token, ""));
  assertNotEquals((await withCode("384206")).sendKeys, (await withCode("517304")).sendKeys);
});

const whenLoginAnswers = (answer: () => Response) => ({
  "/rest/v1/rpc/is_awaiting_first_password": answer,
});

Deno.test("the password chosen while signing up sends no notice", async () => {
  const change = passwordChanged("new@example.test");
  const { status, emails, subjectsAsked } = await deliver(
    change,
    whenLoginAnswers(() => Response.json(true)),
  );
  assertEquals(status, 200);
  assertEquals(subjectsAsked, [{ p_subject: change.user.id }]);
  assertEquals(emails, []);
});

Deno.test("a password change is told even when the login cannot be read", async () => {
  const { emails, errors } = await deliver(
    passwordChanged("unknown@example.test"),
    whenLoginAnswers(() => Response.json({ message: "down" }, { status: 400 })),
  );
  assertEquals(emails.length, 1);
  assertEquals(errors.length, 1);
});

Deno.test("a password change is told when the check of the login never answers", async () => {
  const startedAt = Date.now();
  const { emails, errors } = await deliver(passwordChanged("slow@example.test"), {
    "/rest/v1/rpc/is_awaiting_first_password": () => new Promise<Response>(() => {}),
  });
  assertEquals([emails.length, errors.length], [1, 1]);
  assertEquals(Date.now() - startedAt < 3000, true);
});

for (const action of ["phone_changed_notification", "mfa_factor_enrolled_notification"]) {
  Deno.test(`${action} has no template: it says so and sends nothing`, async () => {
    let answer: Awaited<ReturnType<typeof deliver>> | undefined;
    const logged = await captureConsole(async () => {
      answer = await deliver({
        user: { email: "sarah@example.test" },
        email_data: { email_action_type: action, token_hash: "" },
      });
    });
    assertEquals(answer?.status, 422);
    assertEquals(answer?.emails, []);
    assertStringIncludes(logged, action);
  });
}

Deno.test("a missing site address is recorded, without the address of the person", async () => {
  Deno.env.delete("NEXT_PUBLIC_SITE_URL");
  try {
    const { status, errors, emails } = await deliver({
      user: { email: "sarah@example.test" },
      email_data: {
        token_hash: "th-crash",
        email_action_type: "recovery",
        site_url: "http://auth-api.test",
      },
    });
    assertEquals(status, 500);
    assertEquals(emails, []);
    assertEquals(errors.length, 1);
    assertEquals(errors[0].p_context.action, "recovery");
    assertEquals(JSON.stringify(errors).includes("example.test"), false);
  } finally {
    Deno.env.set("NEXT_PUBLIC_SITE_URL", "http://x");
  }
});

for (const siteUrl of [undefined, "app.example.com"]) {
  Deno.test(`with the site address ${siteUrl}, a notice goes out without its button`, async () => {
    if (siteUrl) Deno.env.set("NEXT_PUBLIC_SITE_URL", siteUrl);
    else Deno.env.delete("NEXT_PUBLIC_SITE_URL");
    try {
      const { status, errors, emails } = await deliver(freshly(everyEmail["password change"]));
      assertEquals([status, emails.length, errors.length], [200, 1, 1]);
      assertEquals(emails[0].subject, "Your password was changed");
      assertStringIncludes(emails[0].html, "Reset your password now and contact us");
      assertEquals(/email-button"|forgot-password/.test(emails[0].html), false);
      assertEquals(errors[0].p_context.template_key, "password_changed");
    } finally {
      Deno.env.set("NEXT_PUBLIC_SITE_URL", "http://x");
    }
  });
}

const refusedPayloads = {
  "is not JSON": "{not json",
  "has no template": '{"user":{"email":"a@b.com"},"email_data":{"email_action_type":"x"}}',
};
for (const [what, body] of Object.entries(refusedPayloads)) {
  Deno.test(`a signed payload that ${what} is recorded`, async () => {
    const { logs } = await answerWithStubbedLogs(handler, await signedRequest(body));
    assertEquals(logs.length, 1);
  });
}

Deno.test("a hook that never verifies is recorded once a minute, not once a request", async () => {
  using time = new FakeTime(Date.now() + 120_000);
  const unsigned = () =>
    new Request("http://localhost/send-email-hook", { method: "POST", body: "{}" });
  const recordedFor = async (req = unsigned()) =>
    (await answerWithStubbedLogs(handler, req)).logs.map(({ p_context }) => p_context);
  assertEquals(await recordedFor(), [{ reason: "missing_headers" }]);
  assertEquals(await recordedFor(), []);
  const signed = await signedRequest("{}");
  const forged = new Request(signed.url, { method: "POST", headers: signed.headers, body: "[]" });
  assertEquals(await recordedFor(forged), [{ reason: "signature_mismatch" }]);
  time.tick(61_000);
  assertEquals((await recordedFor()).length, 1);
});
