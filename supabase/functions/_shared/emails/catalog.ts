import type { EmailDocument } from "./internal/document.ts";

export type EmailContent = {
  subject: string;
  body: EmailDocument;
  button_label: string | null;
  button_url: string | null;
};

export type EmailCategory = "Sign-in and account" | "Security notices" | "Invitations and welcome";

export type EmailAction = "link" | "code" | "own" | "none";

export const EMAIL_VARIABLES = {
  app_name: { label: "App name" },
  app_url: { label: "App address" },
  expires_in: { label: "Time until it expires" },
} as const;

export type EmailVariable = keyof typeof EMAIL_VARIABLES;

export interface EmailTemplate {
  name: string;
  category: EmailCategory;
  trigger: string;
  preheader: string;
  action: EmailAction;
  minutes_until_expiry: number;
  variables: readonly EmailVariable[];
  original: EmailContent;
}

export const EMAIL_CATALOG = {
  reset_password: {
    name: "Reset password",
    category: "Sign-in and account",
    trigger: "Someone asks for a new password",
    preheader: "Reset your {{app_name}} password",
    action: "link",
    minutes_until_expiry: 60,
    variables: ["app_name", "app_url", "expires_in"],
    original: {
      subject: "Reset your password",
      body: {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Hi there," }] },
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "We received a request to reset your {{app_name}} password. Click the button below to choose a new one.",
              },
            ],
          },
          { type: "emailButton" },
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "This link expires in {{expires_in}}. If you did not request a password reset, you can safely ignore this email.",
              },
            ],
          },
        ],
      },
      button_label: "Reset password",
      button_url: null,
    },
  },
} satisfies Record<string, EmailTemplate>;

export type EmailKey = keyof typeof EMAIL_CATALOG;

export function isEmailKey(key: unknown): key is EmailKey {
  return typeof key === "string" && Object.hasOwn(EMAIL_CATALOG, key);
}
