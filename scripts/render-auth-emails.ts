import { render } from "@react-email/render";
import { writeFileSync } from "fs";
import { join } from "path";
import React from "react";
import { ConfirmationEmail } from "../apps/web/lib/email/templates/confirmation";
import { EmailChangeEmail } from "../apps/web/lib/email/templates/email-change";
import { MagicLinkEmail } from "../apps/web/lib/email/templates/magic-link";
import { PasswordResetEmail } from "../apps/web/lib/email/templates/password-reset";

const APP_NAME = process.env.APP_NAME ?? "App";
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL ?? "";
if (!process.env.OUTPUT_DIR) {
  console.error("[render-auth-emails] ERROR: OUTPUT_DIR env var is required.");
  process.exit(1);
}
const OUTPUT_DIR: string = process.env.OUTPUT_DIR;

const CONFIRMATION_URL = "{{ .ConfirmationURL }}";
const NEW_EMAIL = "{{ .Email }}";

const support = SUPPORT_EMAIL || undefined;

const templates: Array<{ name: string; element: React.ReactElement }> = [
  {
    name: "recovery",
    element: React.createElement(PasswordResetEmail, {
      appName: APP_NAME,
      confirmUrl: CONFIRMATION_URL,
      logoUrl: undefined,
      supportEmail: support,
    }),
  },
  {
    name: "email_change",
    element: React.createElement(EmailChangeEmail, {
      appName: APP_NAME,
      confirmUrl: CONFIRMATION_URL,
      newEmail: NEW_EMAIL,
      logoUrl: undefined,
      supportEmail: support,
    }),
  },
  {
    name: "confirmation",
    element: React.createElement(ConfirmationEmail, {
      appName: APP_NAME,
      confirmUrl: CONFIRMATION_URL,
      logoUrl: undefined,
      supportEmail: support,
    }),
  },
  {
    name: "magic_link",
    element: React.createElement(MagicLinkEmail, {
      appName: APP_NAME,
      magicUrl: CONFIRMATION_URL,
      logoUrl: undefined,
      supportEmail: support,
    }),
  },
];

async function main(): Promise<void> {
  let failed = 0;

  for (const { name, element } of templates) {
    const html = await render(element, { pretty: false });

    if (!html.includes(CONFIRMATION_URL)) {
      console.error(
        `[render-auth-emails] CRITICAL: ${name}.html does not contain ` +
          `{{ .ConfirmationURL }} verbatim. Render may have URL-encoded it. Aborting.`,
      );
      failed++;
      continue;
    }

    const outputPath = join(OUTPUT_DIR, `${name}.html`);
    writeFileSync(outputPath, html, "utf8");
    console.log(`[render-auth-emails] Wrote: ${outputPath}`);
  }

  if (failed > 0) {
    process.exit(1);
  }
}

void main();
