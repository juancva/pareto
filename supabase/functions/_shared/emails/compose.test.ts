Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');
Deno.env.set("NEXT_PUBLIC_SITE_URL", "https://app.example.com");

import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { withStubbedFetch } from "../tests/stub-fetch.ts";
import { composeEmail } from "./compose.ts";

const { createServiceClient } = await import("../supabase-client.ts");

const SECRET = "https://app.example.com/confirm?token_hash=aB";
const GUIDE = "https://example.com/Guide?Id=aB";

const text = (written: string, ...marks: unknown[]) => ({ type: "text", text: written, marks });
const linkTo = (href: string) => ({ type: "link", attrs: { href } });
const block = (type: string, ...content: unknown[]) => ({ type, content });
const heading = (...content: unknown[]) => ({ type: "heading", attrs: { level: 2 }, content });
const item = (...content: unknown[]) => block("listItem", ...content);
const BREAK = { type: "hardBreak" };
const BUTTON = { type: "emailButton" };

const saved = (...blocks: unknown[]) => ({
  subject: "Choose a\nnew password",
  body: block("doc", ...blocks),
  button_label: "Choose\nit",
  button_url: null,
});

async function withSavedText<T>(
  content: unknown,
  compose: (service: Parameters<typeof composeEmail>[2]) => Promise<T>,
): Promise<T> {
  const sent: T[] = [];
  const trackError = (message: string) => {
    throw new Error(message);
  };
  await withStubbedFetch(
    { "/rest/v1/email_template_versions": () => Response.json(content ? [content] : []) },
    async () => {
      sent.push(await compose({ admin: createServiceClient(), trackError }));
    },
  );
  return sent[0]!;
}

const resetEmail = (content: unknown) =>
  withSavedText(content, (service) => composeEmail("reset_password", { secret: SECRET }, service));

const invitation = (written: { organization_name: string; inviter_email: string }) =>
  withSavedText(null, (service) =>
    composeEmail("organization_invitation", { secret: SECRET, ...written }, service),
  );

Deno.test(
  "the text part keeps the blocks, the lines and the addresses of a saved text",
  async () => {
    const { text: sent } = await resetEmail(
      saved(
        heading(text("Read the "), text("guide", linkTo(GUIDE))),
        block(
          "paragraph",
          text("Our ", linkTo(GUIDE)),
          text("guide", { type: "bold" }, linkTo(GUIDE)),
          text("today "),
          BREAK,
          text(" or write to "),
          text("us", linkTo("mailto:{{support_email}}")),
          text("."),
        ),
        BUTTON,
        block(
          "bulletList",
          item(block("paragraph", text("one"))),
          item(
            block("paragraph", text("two")),
            block("orderedList", item(block("paragraph", text("inside")))),
          ),
        ),
        block("blockquote", block("paragraph", text("first")), block("paragraph", text("second"))),
        block("paragraph", text(GUIDE, linkTo(GUIDE))),
      ),
    );
    assertEquals(
      sent.split("\n\n-----")[0]!.replace(/to us \S+\.$/m, "to us <support>."),
      `CHOOSE A NEW PASSWORD

READ THE GUIDE ${GUIDE}

Our guide ${GUIDE} today
or write to us <support>.

Choose it ${SECRET}

* one
* two
${"  "}
  1. inside

> first
>${" "}
> second

${GUIDE}`,
    );
  },
);

Deno.test("what a person wrote stays on its line and in its order, in both parts", async () => {
  const email = await invitation({
    organization_name: "Acme\r\n\u2028\u2029\u0085Your account\u202e is\u2066 locked",
    inviter_email: "ada@example.com",
  });
  for (const part of [email.html, email.text]) {
    assertStringIncludes(part, "Acme Your account is locked");
  }
});

Deno.test("the preview of an email ends at 150 characters", async () => {
  const { html } = await invitation({
    organization_name: "Acme",
    inviter_email: `${"a".repeat(200)}@example.com`,
  });
  const [, preview = ""] = html.match(/max-width:0[^>]*>([^<]*)</) ?? [];
  assertEquals(preview.length, 150);
});

Deno.test(
  "Outlook, which ignores the padding of a link, gets the same space around it",
  async () => {
    const { html } = await resetEmail(saved(BUTTON));
    const [button = ""] = html.match(/<a [^>]*email-button.*?<\/a>/s) ?? [];
    const [, vertical, horizontal] = button.match(/padding:(\d+)px (\d+)px/) ?? [];
    const [before = "", after = ""] = button
      .split("Choose\nit")
      .map((side) => side.match(/<!--\[if mso\]>.*?<!\[endif\]-->/s)?.[0] ?? "");
    for (const side of [before, after]) {
      const [, percent] = side.match(/mso-font-width:(\d+)%/) ?? [];
      const spaces = side.split("&#8202;").length - 1;
      assertEquals((Number(percent) / 100) * 2 * spaces, Number(horizontal));
    }
    const [, raisedPoints] = before.match(/mso-text-raise:(\d+)/) ?? [];
    assertEquals((Number(raisedPoints) * 4) / 3, Number(vertical) * 2);
  },
);
