Deno.env.set("EMAIL_TEMPLATES_TEST", "1");
Deno.env.set("ENV", "production");
Deno.env.set("ALLOWED_ORIGINS", "https://app.example.com");
Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');
Deno.env.set("NEXT_PUBLIC_SITE_URL", "https://app.example.com");

import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { brand } from "../_shared/brand.ts";
import { captureConsole } from "../_shared/capture-console.ts";
import { EMAIL_CATALOG, EXAMPLE_LINK, isEmailKey } from "../_shared/emails/catalog.ts";
import { composeEmail } from "../_shared/emails/compose.ts";
import {
  type CapturedRequest,
  fakeUserJwt,
  type FetchRoutes,
  withStubbedFetch,
} from "../_shared/stub-fetch.ts";
import { withAppName } from "../_shared/with-app-name.ts";
import { withoutLinks } from "../_shared/without-links.ts";

const { handler } = await import("./index.ts");
const { createServiceClient } = await import("../_shared/supabase-client.ts");

const SAVE = "/rest/v1/rpc/save_email_template_version";
const ORIGINAL = EMAIL_CATALOG.reset_password.original;
const BUTTON = { type: "emailButton" };

const paragraph = (text: string, marks?: unknown[]) => ({
  type: "paragraph",
  attrs: { textAlign: null },
  content: [{ type: "text", text, marks }],
});

const linkTo = (href: string) =>
  paragraph("our guide", [{ type: "link", attrs: { href, target: null, class: null } }]);

const written = (...blocks: unknown[]) => ({
  subject: "Choose a new password",
  body: { type: "doc", content: blocks },
  button_label: "Choose it now",
  button_url: null,
});

async function call(body: unknown, routes: FetchRoutes = {}) {
  const userId = crypto.randomUUID();
  const healthyRoutes: FetchRoutes = {
    "/rest/v1/rpc/get_my_actor_id": () => Response.json(userId),
    "/auth/v1/user": () => Response.json({ id: userId, email: "ada@example.test" }),
    "/rest/v1/rpc/is_admin": () => Response.json(true),
    "/rest/v1/rpc/log_event": () => new Response(null, { status: 204 }),
    [SAVE]: () => Response.json({ version: 4 }),
  };
  let response = new Response();
  let requests: CapturedRequest[] = [];
  await captureConsole(() =>
    withStubbedFetch({ ...healthyRoutes, ...routes }, async (captured) => {
      response = await handler(
        new Request("http://localhost/email-templates", {
          method: "POST",
          headers: { authorization: `Bearer ${fakeUserJwt(userId)}` },
          body: JSON.stringify(body),
        }),
      );
      requests = captured;
    }),
  );
  const { data, error } = await response.json();
  const saves = requests.filter(({ path }) => path === SAVE).map(({ body }) => JSON.parse(body));
  return { userId, status: response.status, data, error, saves };
}

const preview = (content: unknown, key = "reset_password") =>
  call({ action: "preview", key, content });

const save = (content: unknown, changes: Record<string, unknown> = {}, routes?: FetchRoutes) =>
  call(
    { action: "save", key: "reset_password", name: "Reset", version: 3, content, ...changes },
    routes,
  );

async function send(content: unknown, secret: string) {
  let email = { subject: "", html: "", text: "" };
  await withStubbedFetch(
    { "/rest/v1/email_template_versions": () => Response.json([content]) },
    async () => {
      const trackError = (message: string) => {
        throw new Error(message);
      };
      email = await composeEmail(
        "reset_password",
        { secret },
        { admin: createServiceClient(), trackError },
      );
    },
  );
  return email;
}

Deno.test("a preview shows the same HTML that a send delivers", async () => {
  const link = "https://app.example.com/confirm?token_hash=abc";
  for (const content of [ORIGINAL, written(paragraph("Dear {{app_name}} user"), BUTTON)]) {
    const { data } = await preview(content);
    assertEquals(data.html.replaceAll(EXAMPLE_LINK, link), (await send(content, link)).html);
  }
});

const refused: Record<string, [content: unknown, field: string, message: string]> = {
  "an unknown variable": [written(paragraph("{{first_name}}"), BUTTON), "body", "{{first_name}}"],
  "a variable with spaces": [
    written(paragraph("{{ app_name }}"), BUTTON),
    "body",
    "{{ app_name }}",
  ],
  "a variable with one brace": [written(paragraph("{app_name}"), BUTTON), "body", "{app_name}"],
  "braces that never close": [written(paragraph("Hi {{app_name"), BUTTON), "body", "{{app_name"],
  "an unknown variable in the subject": [
    { ...written(BUTTON), subject: "{{organization}}" },
    "subject",
    "{{organization}}",
  ],
  "an unknown variable in the button": [
    { ...written(BUTTON), button_label: "{{x}}" },
    "button_label",
    "{{x}}",
  ],
  "an empty subject": [{ ...written(BUTTON), subject: " " }, "subject", "Write a subject"],
  "a button without text": [{ ...written(BUTTON), button_label: "" }, "button_label", "Write"],
  "a long button": [{ ...written(BUTTON), button_label: "x".repeat(41) }, "button_label", "40"],
  "an address for the private link": [
    { ...written(BUTTON), button_url: "https://evil.example" },
    "button_url",
    "The app writes the address",
  ],
  "no button": [written(paragraph("Hello")), "body", "needs its button"],
  "two buttons": [written(BUTTON, BUTTON), "body", "only one button"],
  "a code": [written(BUTTON, { type: "emailCode" }), "body", "no code"],
  "an image": [written(BUTTON, { type: "image", attrs: { src: "x" } }), "body", "Images"],
  "a mark we do not send": [
    written(BUTTON, paragraph("x", [{ type: "strike" }])),
    "body",
    "strike",
  ],
  "a body that is not a document": [{ ...written(), body: "text" }, "body", "not allowed"],
  "a long body": [written(BUTTON, paragraph("é".repeat(12_500))), "body", "too long"],
};
for (const [what, [content, field, message]] of Object.entries(refused)) {
  Deno.test(`${what} is refused in the preview and on save, never replaced`, async () => {
    const { status, data } = await preview(content);
    assertEquals([status, data.html], [200, undefined]);
    const problems: { field: string; message: string }[] = data.problems;
    const about = problems.filter((problem) => problem.field === field);
    assertStringIncludes(about.map((problem) => problem.message).join(" "), message);

    const saved = await save(content);
    assertEquals([saved.status, saved.error.code, saved.saves], [422, "22023", []]);
  });
}

for (const key of Object.keys(EMAIL_CATALOG).filter(isEmailKey)) {
  const { original } = EMAIL_CATALOG[key];

  Deno.test(`the original of ${key} previews filled, and is stored without content`, async () => {
    const { data } = await preview(original, key);
    assertEquals(data.problems, undefined);
    assertStringIncludes(data.html, withoutLinks(brand.appName));
    assertEquals(/\{\{|\}\}/.test(data.html), false);
    const { status, saves } = await save(original, { key });
    assertEquals([status, saves[0].p_content], [200, null]);
  });
}

const CODE = { type: "emailCode" };
const HOME = "{{app_url}}/";
const own = (button_label: string | null, button_url: string | null, blocks = [BUTTON]) => ({
  ...written(...blocks),
  button_label,
  button_url,
});

const GUIDE = [{ type: "link", attrs: { href: "https://example.com" } }];

const refusedElsewhere: Record<string, [key: string, content: unknown, message: string]> = {
  "a sign-up email without its code": ["confirm_email", written(paragraph("Hi")), "needs its code"],
  "a verification without its code": ["verification_code", written(), "needs its code"],
  "two codes": ["confirm_email", written(CODE, CODE), "only one code"],
  "a button in a code email": ["confirm_email", written(CODE, BUTTON), "no button"],
  "the organization name in a subject": [
    "organization_invitation",
    { ...written(BUTTON), subject: "Join {{organization_name}}" },
    "{{organization_name}} is written by people",
  ],
  "the address of the inviter in a subject": [
    "organization_invitation",
    { ...written(BUTTON), subject: "From {{inviter_email}}" },
    "{{inviter_email}} is written by people",
  ],
  "a link over the organization name": [
    "organization_invitation",
    written(BUTTON, paragraph("Join {{organization_name}}", GUIDE)),
    "{{organization_name}} is written by people. Use it in the text, not in a link.",
  ],
  "a link over the address of the inviter": [
    "organization_invitation",
    written(BUTTON, paragraph("{{inviter_email}}", [{ type: "bold" }, ...GUIDE])),
    "{{inviter_email}} is written by people. Use it in the text, not in a link.",
  ],
  "the organization name in the button": [
    "organization_invitation",
    { ...written(BUTTON), button_label: "Join {{organization_name}}" },
    "{{organization_name}} is written by people. Use it in the text, not in the button.",
  ],
  "the organization name in a link": [
    "organization_invitation",
    written(BUTTON, linkTo("https://example.com/{{organization_name}}")),
    "Change the link",
  ],
  "a variable of another email": [
    "welcome",
    { ...own("Go", HOME), subject: "{{new_email}}" },
    "not a variable of this email",
  ],
  "a button of its own without an address": ["welcome", own("Go", null), "https://"],
  "a button of its own without a label": ["welcome", own(null, HOME), "Write the text"],
  "a button of its own to a script": ["welcome", own("Go", "javascript:alert(1)"), "https://"],
  "a button of its own to a hidden site": [
    "welcome",
    own("Go", "https://good.com@evil.com"),
    "https://",
  ],
  "two buttons of its own": ["welcome", own("Go", HOME, [BUTTON, BUTTON]), "only one button"],
};
for (const [what, [key, content, message]] of Object.entries(refusedElsewhere)) {
  Deno.test(`${what} is refused in the preview and on save`, async () => {
    const { data } = await preview(content, key);
    const problems: { message: string }[] = data.problems;
    assertStringIncludes(problems.map((problem) => problem.message).join(" "), message);
    const saved = await save(content, { key });
    assertEquals([saved.status, saved.saves], [422, []]);
  });
}

for (const key of ["password_changed", "email_changed"]) {
  Deno.test(`the button of ${key} can be removed`, async () => {
    const { status, saves } = await save(written(paragraph("It changed.")), { key });
    const { button_label, button_url } = saves[0].p_content;
    assertEquals([status, button_label, button_url], [200, null, null]);
  });
}

Deno.test("a welcome without a button forgets the label and the address it had", async () => {
  const { status, saves } = await save(own("Go", HOME, []), { key: "welcome" });
  const { button_label, button_url } = saves[0].p_content;
  assertEquals([status, button_label, button_url], [200, null, null]);
});

Deno.test("the button of Welcome takes a page of the app as the admin writes it", async () => {
  const { status, saves } = await save(own("Go", " /login "), { key: "welcome" });
  assertEquals([status, saves[0].p_content.button_url], [200, "{{app_url}}/login"]);
});

const links: Record<string, boolean> = {
  "https://example.com/guide?a=1#b": true,
  "HTTPS://example.com": true,
  "{{app_url}}/help": true,
  "/login": true,
  "/\\evil.com": false,
  "{{app_url}}": false,
  "{{app_url}}.evil.com/": false,
  "{{app_url}}@evil.com/": false,
  "https://example.com/{{app_name}}": false,
  "https://example.com/{{app_url}}": false,
  "javascript:alert(1)": false,
  "http://example.com": false,
  "mailto:a@example.com": false,
  "mailto:{{support_email}}": true,
  "mailto:{{support_email}}?bcc=a@example.com": false,
  "mailto:{{support_email}},a@example.com": false,
  "mailto:{{new_email}}": false,
  "//example.com": false,
  "example.com": false,
  "": false,
  "https://good.com@evil.com": false,
  "https://@evil.com": false,
  "https:///evil.com": false,
  "https:\\\\evil.com": false,
  "https://good.com\\@evil.com": false,
  "https://evil.com/\u0000": false,
  "https://evil.com/a b": false,
};
for (const [href, isAllowed] of Object.entries(links)) {
  Deno.test(
    `the link ${JSON.stringify(href)} is ${isAllowed ? "allowed" : "refused"}`,
    async () => {
      const { data } = await preview(written(BUTTON, linkTo(href)));
      assertEquals(typeof data.html === "string", isAllowed);
      assertEquals(data.problems?.length, isAllowed ? undefined : 1);
    },
  );
}

Deno.test("a link in the text is underlined, so that it does not look like the text", async () => {
  const { data } = await preview(written(BUTTON, linkTo("/help")));
  const [link] = data.html.match(/<a [^>]*href="https:\/\/app\.example\.com\/help"[^>]*>/) ?? [];
  assertStringIncludes(link ?? "", "text-decoration:underline");
});

Deno.test("the button fits its text, and takes the whole width on a phone", async () => {
  const { data } = await preview(ORIGINAL);
  const [button] = data.html.match(/<a [^>]*class="email-button"[^>]*>/) ?? [];
  assertStringIncludes(button ?? "", "display:inline-block");
  assertStringIncludes(
    data.html,
    "@media (max-width: 480px) { .email-button { display: block !important; } }",
  );
});

Deno.test("a link that is unsafe once it is filled is a problem of the preview", async () => {
  Deno.env.set("NEXT_PUBLIC_SITE_URL", "https://good.com@evil.com");
  try {
    const { data } = await preview(written(BUTTON, linkTo("{{app_url}}/help")));
    assertEquals([data.html, data.problems.length], [undefined, 1]);
  } finally {
    Deno.env.set("NEXT_PUBLIC_SITE_URL", "https://app.example.com");
  }
});

Deno.test("a save stores what the admin wrote, without what the editor adds", async () => {
  const { userId, status, data, saves } = await save(
    written({ ...BUTTON, attrs: { class: null } }, linkTo("/help")),
  );
  assertEquals([status, data], [200, { version: 4 }]);
  const link = { type: "link", attrs: { href: "{{app_url}}/help" } };
  assertEquals(saves, [
    {
      p_template_key: "reset_password",
      p_expected_version: 3,
      p_name: "Reset",
      p_actor_id: userId,
      p_content: written(BUTTON, {
        type: "paragraph",
        content: [{ type: "text", text: "our guide", marks: [link] }],
      }),
    },
  ]);
});

Deno.test("a text equal to the original is stored without content", async () => {
  const content = ORIGINAL.body.content.map((node) => ({ ...node, attrs: { textAlign: null } }));
  const { saves } = await save({ ...ORIGINAL, body: { type: "doc", content } });
  assertEquals(saves.length, 1);
  assertEquals(saves[0].p_content, null);
});

Deno.test("the filled subject has 60 characters at most, except in the original", async () => {
  const fits = 60 - brand.appName.length;
  const named = (length: number) => ({
    ...written(BUTTON),
    subject: `{{app_name}}${"x".repeat(length)}`,
  });
  assertEquals((await save(named(fits))).status, 200);
  assertEquals((await save(named(fits + 1))).status, 422);
  await withAppName("A".repeat(80), async () => {
    const { original } = EMAIL_CATALOG.welcome;
    assertEquals(original.subject.includes("{{app_name}}"), true);
    assertEquals((await save(original, { key: "welcome" })).status, 200);
    const oneWordMore = { ...original, subject: `${original.subject}!` };
    assertEquals((await save(oneWordMore, { key: "welcome" })).status, 422);
    assertEquals((await send(named(0), "https://x")).subject, "A".repeat(80));
  });
});

Deno.test("the filled subject is measured with the address of this site", async () => {
  const subject = { ...written(BUTTON), subject: `{{app_url}} ${"x".repeat(35)}` };
  const statusOn = async (siteUrl: string) => {
    Deno.env.set("NEXT_PUBLIC_SITE_URL", siteUrl);
    try {
      return (await save(subject)).status;
    } finally {
      Deno.env.set("NEXT_PUBLIC_SITE_URL", "https://app.example.com");
    }
  };
  assertEquals(await statusOn("https://a.example"), 200);
  assertEquals(await statusOn("https://a-longer-name.example.com"), 422);
});

Deno.test("a control character that a value brings to the subject becomes a space", async () => {
  await withAppName("Two\r\nlines", async () => {
    const email = await send({ ...written(BUTTON), subject: "{{app_name}}" }, "https://x");
    assertEquals(email.subject, "Two lines");

    const longest = { ...written(BUTTON), subject: `{{app_name}}${"x".repeat(51)}` };
    assertEquals((await send(longest, "https://x")).subject.length, 60);
    assertEquals((await save(longest)).status, 200, "the limit counts the subject as it is sent");
  });
});

Deno.test("someone who is not an App Admin can neither preview nor save", async () => {
  const notAdmin = { "/rest/v1/rpc/is_admin": () => Response.json(false) };
  for (const action of ["preview", "save"]) {
    const { status, data, saves } = await save(ORIGINAL, { action }, notAdmin);
    assertEquals([status, data, saves], [403, null, []]);
  }
});

Deno.test("when the role cannot be read, nobody passes", async () => {
  const down = { "/rest/v1/rpc/is_admin": () => Response.json({ message: "x" }, { status: 400 }) };
  const { status, saves } = await save(ORIGINAL, {}, down);
  assertEquals([status, saves], [500, []]);
});

const refusals: Record<string, [code: string, status: number, answered: string]> = {
  "a newer version": ["40001", 409, "40001"],
  "an admin who lost the role": ["42501", 403, "42501"],
  "a database that fails": ["XX000", 500, "unexpected"],
};
for (const [what, [code, expected, answered]] of Object.entries(refusals)) {
  Deno.test(`${what} is answered with ${expected}`, async () => {
    const refuse = () => Response.json({ code, message: "refused" }, { status: 400 });
    const { status, error } = await save(ORIGINAL, {}, { [SAVE]: refuse });
    assertEquals([status, error.code], [expected, answered]);
  });
}

const malformed: Record<string, Record<string, unknown>> = {
  "an unknown action": { action: "send" },
  "an unknown email": { key: "constructor" },
};
const rejected: Record<string, Record<string, unknown>> = {
  "an empty name": { name: " " },
  "a long name": { name: "x".repeat(81) },
  "a name that is not a text": { name: 7 },
  "a version that is not a number": { version: "3" },
  "a version with decimals": { version: 1.5 },
  "a version below zero": { version: -1 },
};
for (const [cases, expected] of [
  [malformed, 400],
  [rejected, 422],
] as const) {
  for (const [what, changes] of Object.entries(cases)) {
    Deno.test(`${what} is refused with ${expected}`, async () => {
      const { status, saves } = await save(ORIGINAL, changes);
      assertEquals([status, saves], [expected, []]);
    });
  }
}

type SentBy<K extends Parameters<typeof composeEmail>[0]> = Parameters<typeof composeEmail<K>>[1];

Deno.test("a sender that forgets a value of its email does not compile", () => {
  const complete: SentBy<"organization_invitation"> = {
    secret: "",
    organization_name: "",
    inviter_email: "",
  };
  // @ts-expect-error -- the organization name is missing
  const withoutName: SentBy<"organization_invitation"> = { secret: "", inviter_email: "" };
  // @ts-expect-error -- the code is missing
  const withoutCode: SentBy<"confirm_email"> = {};
  assertEquals([complete, withoutName, withoutCode].length, 3);
});
