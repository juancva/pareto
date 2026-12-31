import type { EmailBlock, EmailDocument } from "./internal/document.ts";

export type EmailContent = {
  subject: string;
  body: EmailDocument;
  button_label: string | null;
  button_url: string | null;
};

export type EmailCategory = "Login and account" | "Security notices" | "Invitations and welcome";

export type EmailAction = "link" | "code" | "own" | "none";

export const EMAIL_VARIABLES = {
  app_name: { label: "App name" },
  app_url: { label: "App address" },
  support_email: { label: "Support email" },
  expires_in: { label: "Time until it expires" },
  new_email: { label: "New email address" },
  organization_name: { label: "Organization name" },
  inviter_email: { label: "Email of the person who invites" },
} as const;

export type EmailVariable = keyof typeof EMAIL_VARIABLES;

export const SAMPLES_OF_WRITTEN_BY_PEOPLE = {
  new_email: "sarah.new@example.com",
  organization_name: "Acme",
  inviter_email: "ada@example.com",
} as const satisfies Partial<Record<EmailVariable, string>>;

export const EXAMPLE_LINK = "https://app.example.com/example-of-the-private-link";
export const EXAMPLE_CODE = "123456";

export type WrittenByPeople = keyof typeof SAMPLES_OF_WRITTEN_BY_PEOPLE;

export function isWrittenByPeople(name: string): name is WrittenByPeople {
  return Object.hasOwn(SAMPLES_OF_WRITTEN_BY_PEOPLE, name);
}

export interface EmailTemplate {
  name: string;
  category: EmailCategory;
  trigger: string;
  send_setting?: `email_${string}_enabled`;
  preheader: string;
  action: EmailAction;
  expires_in?: string;
  variables: readonly EmailVariable[];
  original: EmailContent;
}

const paragraph = (text: string): EmailBlock => ({
  type: "paragraph",
  content: [{ type: "text", text }],
});

const SUPABASE_AUTH_LIFE = "60 minutes";
const BUTTON: EmailBlock = { type: "emailButton" };
const CODE: EmailBlock = { type: "emailCode" };

export const EMAIL_CATALOG = {
  confirm_email: {
    name: "Confirm your email",
    category: "Login and account",
    trigger: "Someone signs up",
    preheader: "Your code to open your account.",
    action: "code",
    expires_in: "10 minutes",
    variables: ["app_name", "app_url", "expires_in"],
    original: {
      subject: "Confirm your email address",
      body: {
        type: "doc",
        content: [
          paragraph("Enter this code on the page where you signed up."),
          CODE,
          paragraph(
            "This code expires in {{expires_in}} and works once. Don't share it with anyone. If you closed that page, sign up again with this email address to get a new code.",
          ),
          paragraph("If you didn't sign up, you can ignore this email."),
        ],
      },
      button_label: null,
      button_url: null,
    },
  },
  reset_password: {
    name: "Reset password",
    category: "Login and account",
    trigger: "Someone asks for a new password",
    preheader: "Use this link to choose a new password.",
    action: "link",
    expires_in: SUPABASE_AUTH_LIFE,
    variables: ["app_name", "app_url", "expires_in"],
    original: {
      subject: "Reset your password",
      body: {
        type: "doc",
        content: [
          paragraph("We received a request to reset your password."),
          BUTTON,
          paragraph(
            "This link expires in {{expires_in}}. If you didn't ask for this, you can ignore this email. Your password won't change.",
          ),
        ],
      },
      button_label: "Reset password",
      button_url: null,
    },
  },
  sign_in_link: {
    name: "Login link",
    category: "Login and account",
    trigger: "Someone asks for a link to log in",
    preheader: "Use it to log in without your password.",
    action: "link",
    expires_in: SUPABASE_AUTH_LIFE,
    variables: ["app_name", "app_url", "expires_in"],
    original: {
      subject: "Your login link",
      body: {
        type: "doc",
        content: [
          paragraph("Use this link to log in. You don't need your password."),
          BUTTON,
          paragraph(
            "This link expires in {{expires_in}} and works once. If you didn't ask for it, you can ignore this email. Your account is not at risk.",
          ),
        ],
      },
      button_label: "Log in",
      button_url: null,
    },
  },
  confirm_new_email: {
    name: "Confirm a new email",
    category: "Login and account",
    trigger: "Someone asks to change the email of their account",
    preheader: "Approve it only if you asked to change the email address of your account.",
    action: "link",
    expires_in: SUPABASE_AUTH_LIFE,
    variables: ["app_name", "app_url", "expires_in", "new_email"],
    original: {
      subject: "Approve your email address change",
      body: {
        type: "doc",
        content: [
          paragraph(
            "We received a request to change the email address of your account to {{new_email}}.",
          ),
          BUTTON,
          paragraph(
            "This link expires in {{expires_in}}. If you didn't ask for this, don't approve it and contact us right away.",
          ),
        ],
      },
      button_label: "Approve email change",
      button_url: null,
    },
  },
  verification_code: {
    name: "Verification code",
    category: "Login and account",
    trigger: "Someone has to prove who they are before a sensitive change",
    preheader: "Enter it in the app to confirm it's you.",
    action: "code",
    expires_in: SUPABASE_AUTH_LIFE,
    variables: ["app_name", "app_url", "expires_in"],
    original: {
      subject: "Your verification code",
      body: {
        type: "doc",
        content: [
          paragraph("Enter this code in the app to continue."),
          CODE,
          paragraph(
            "This code expires in {{expires_in}} and works once. Don't share it with anyone.",
          ),
          paragraph(
            "If you didn't ask for it, someone may have access to your account. Change your password.",
          ),
        ],
      },
      button_label: null,
      button_url: null,
    },
  },
  password_changed: {
    name: "Password changed",
    category: "Security notices",
    trigger: "The password of an account changed",
    preheader: "Your account has a new password.",
    action: "own",

    variables: ["app_name", "app_url", "support_email"],
    original: {
      subject: "Your password was changed",
      body: {
        type: "doc",
        content: [
          paragraph(
            "The password of your account was just changed. If this was you, there's nothing else to do.",
          ),
          paragraph(
            "If it wasn't you, someone else may have access to your account. Reset your password now and contact us right away at {{support_email}}.",
          ),
          BUTTON,
        ],
      },
      button_label: "Reset password",
      button_url: "{{app_url}}/forgot-password",
    },
  },
  password_paused: {
    name: "Password paused",
    category: "Security notices",
    trigger: "Someone types too many wrong passwords for an account",
    preheader: "Nobody got in. You can wait, or reset it to get in now.",
    action: "own",

    variables: ["app_name", "app_url", "support_email"],
    original: {
      subject: "Your password is paused for 15 minutes",
      body: {
        type: "doc",
        content: [
          paragraph(
            "There were several attempts to log in to your account with a wrong password. Nobody got in with those attempts, and we paused your password for 15 minutes.",
          ),
          paragraph(
            "Where you're already logged in, nothing changes. To log in somewhere else, wait 15 minutes, or reset your password to get in now.",
          ),
          BUTTON,
          paragraph(
            "If it wasn't you, someone may be trying to guess your password. If it's short, or you use it on other sites, reset it.",
          ),
        ],
      },
      button_label: "Reset password",
      button_url: "{{app_url}}/forgot-password",
    },
  },
  email_changed: {
    name: "Email changed",
    category: "Security notices",
    trigger: "The email of an account changed. It goes to the old address",
    preheader: "Your account now uses another email address.",
    action: "own",

    variables: ["app_name", "app_url", "support_email", "new_email"],
    original: {
      subject: "Your email address was changed",
      body: {
        type: "doc",
        content: [
          paragraph(
            "Your account now uses the email address {{new_email}}. You can no longer log in with this one.",
          ),
          paragraph(
            "If this was you, there's nothing else to do. If it wasn't, someone else may have access to your account. Contact us right away at {{support_email}}.",
          ),
          BUTTON,
        ],
      },
      button_label: "Contact support",
      button_url: "mailto:{{support_email}}",
    },
  },
  app_invitation: {
    name: "App invitation",
    category: "Invitations and welcome",
    trigger: "An App Admin invites someone to the app",
    preheader: "{{inviter_email}} invited you to open an account.",
    action: "link",
    expires_in: "7 days",
    variables: ["app_name", "app_url", "expires_in", "inviter_email"],
    original: {
      subject: "You're invited to {{app_name}}",
      body: {
        type: "doc",
        content: [
          paragraph("{{inviter_email}} invited you to open an account."),
          BUTTON,
          paragraph(
            "This invitation expires in {{expires_in}} and only works for this email address. If you weren't expecting it, you can ignore this email. Nothing happens until you accept.",
          ),
        ],
      },
      button_label: "View invitation",
      button_url: null,
    },
  },
  organization_invitation: {
    name: "Organization invitation",
    category: "Invitations and welcome",
    trigger: "An Owner or Org Admin invites someone to an Organization",
    preheader: "{{inviter_email}} invited you to join an organization.",
    action: "link",
    expires_in: "7 days",
    variables: ["app_name", "app_url", "expires_in", "organization_name", "inviter_email"],
    original: {
      subject: "You're invited to an organization on {{app_name}}",
      body: {
        type: "doc",
        content: [
          paragraph("{{inviter_email}} invited you to join {{organization_name}}."),
          BUTTON,
          paragraph(
            "This invitation expires in {{expires_in}} and only works for this email address. If you weren't expecting it, you can ignore this email. Nothing happens until you accept.",
          ),
        ],
      },
      button_label: "View invitation",
      button_url: null,
    },
  },
  welcome: {
    name: "Welcome",
    category: "Invitations and welcome",
    trigger: "Someone finishes their sign-up",
    send_setting: "email_welcome_enabled",
    preheader: "Your account is ready. Here's how to get started.",
    action: "own",

    variables: ["app_name", "app_url"],
    original: {
      subject: "Welcome to {{app_name}}",
      body: {
        type: "doc",
        content: [
          paragraph("Your account is ready. Open your dashboard to get started."),
          BUTTON,
          paragraph("If you didn't create this account, contact us."),
        ],
      },
      button_label: "Go to dashboard",
      button_url: "{{app_url}}/portal",
    },
  },
} satisfies Record<string, EmailTemplate>;

export const DASHBOARD_INVITATION = {
  name: "Invitation from the Supabase dashboard",
  category: "Invitations and welcome",
  trigger: "The owner invites someone from the Supabase dashboard",
  preheader: "Someone invited you to open an account.",
  action: "link",
  expires_in: SUPABASE_AUTH_LIFE,
  variables: ["app_name", "app_url", "expires_in"],
  original: {
    subject: "You're invited to {{app_name}}",
    body: {
      type: "doc",
      content: [
        paragraph("Accept the invitation to set up your account."),
        BUTTON,
        paragraph(
          "This invitation expires in {{expires_in}}. If you weren't expecting it, you can ignore this email.",
        ),
      ],
    },
    button_label: "Accept invitation",
    button_url: null,
  },
} as const satisfies EmailTemplate;

export type EmailKey = keyof typeof EMAIL_CATALOG;

export const EMAIL_SEND_SETTINGS = Object.values<EmailTemplate>(EMAIL_CATALOG).flatMap(
  ({ send_setting }) => send_setting ?? [],
);

export function isEmailKey(key: unknown): key is EmailKey {
  return typeof key === "string" && Object.hasOwn(EMAIL_CATALOG, key);
}
