Deno.env.set("SUPABASE_URL", "http://127.0.0.1:54321");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"test-secret-key"}');
Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", '{"default":"test-publishable-key"}');
Deno.env.set("NEXT_PUBLIC_SITE_URL", "https://app.example.com");

import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

import { withStubbedFetch } from "../tests/stub-fetch.ts";
import { composeEmail } from "./compose.ts";

const { createServiceClient } = await import("../supabase-client.ts");

const SECRET = "https://app.example.com/confirm?token_hash=aB";
const text = (written: string, ...marks: unknown[]) => ({ type: "text", text: written, marks });
const block = (type: string, ...content: unknown[]) => ({ type, content });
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

Deno.test("what a person wrote stays on its line and in its order", async () => {
  const { html } = await invitation({
    organization_name:
      "Acme\r\n\u2028\u2029\u0085Your\u200e\u200f\u061c account\u202e is\u2066 locked",
    inviter_email: "ada@example.com",
  });
  assertStringIncludes(html, "Acme Your account is locked");
});

Deno.test(
  "a saved text keeps its headings, its lists, its quotes, its line breaks and its marks",
  async () => {
    const paragraph = (...content: unknown[]) => block("paragraph", ...content);
    const item = (...content: unknown[]) => block("listItem", ...content);
    const heading = (level: number, title: string) => ({
      ...block("heading", text(title)),
      attrs: { level },
    });
    const { html } = await resetEmail(
      saved(
        heading(2, "large"),
        heading(3, "small"),
        paragraph(text("first "), { type: "hardBreak" }, text("second", { type: "bold" })),
        paragraph(text("third", { type: "italic" }), text("fourth", { type: "underline" })),
        block(
          "bulletList",
          item(paragraph(text("one"))),
          item(paragraph(text("two")), block("orderedList", item(paragraph(text("inside"))))),
        ),
        block("blockquote", paragraph(text("quoted"))),
        BUTTON,
      ),
    );
    assertStringIncludes(
      html.replace(/<(\w+) [^>]*>/g, "<$1>"),
      "<h2>large</h2><h3>small</h3>" +
        "<p>first <br/><strong>second</strong></p>" +
        "<p><em>third</em><u>fourth</u></p>" +
        "<ul><li><p>one</p></li><li><p>two</p><ol><li><p>inside</p></li></ol></li></ul>" +
        "<blockquote><p>quoted</p></blockquote>",
    );
  },
);

Deno.test("the text that Resend writes skips the hidden preview", async () => {
  const { html } = await resetEmail(saved(BUTTON));
  const [hidden = ""] = html.match(/<div [^>]*max-width:0[^>]*>/) ?? [];
  assertStringIncludes(hidden, 'data-skip-in-text="true"');
});

Deno.test("the preview of an email ends at 150 characters, and never inside one", async () => {
  const { html } = await invitation({
    organization_name: "Acme",
    inviter_email: `${"😀".repeat(200)}@example.com`,
  });
  const [, preview = ""] = html.match(/max-width:0[^>]*>([^<]*)</) ?? [];
  assertEquals([preview.isWellFormed(), [...preview].length], [true, 150]);
});

Deno.test(
  "Outlook, which ignores the padding of a link, gets the same space around it",
  async () => {
    const { html } = await resetEmail(saved(BUTTON));
    const [button = ""] = html.match(/<a [^>]*email-button.*?<\/a>/s) ?? [];
    const [, vertical, horizontal] = button.match(/padding:(\d+)px (\d+)px/) ?? [];
    assert(vertical && horizontal, "the email has no button with its own padding");
    const [before = "", after = ""] = button
      .split("Choose\nit")
      .map((side) => side.match(/<!--\[if mso\]>.*?<!\[endif\]-->/s)?.[0] ?? "");
    for (const side of [before, after]) {
      const [, percent] = side.match(/mso-font-width:(\d+)%/) ?? [];
      const spaces = side.split("&#8202;").length - 1;
      assertEquals((Number(percent) / 100) * 2 * spaces, Number(horizontal));
    }
    const [, labelRaisedPoints] = button.match(/<span style="[^"]*mso-text-raise:(\d+)/) ?? [];
    assertEquals((Number(labelRaisedPoints) * 4) / 3, Number(vertical));
    const [, raisedPoints] = before.match(/mso-text-raise:(\d+)/) ?? [];
    assertEquals((Number(raisedPoints) * 4) / 3, Number(vertical) * 2);
  },
);
