import type { EmailBlock, EmailDocument } from "./internal/document.ts";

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
    category: "Sign-in and account",
    trigger: "Someone signs up",
    preheader: "Your code to open your {{app_name}} account.",
    action: "code",
    expires_in: "10 minutes",
    variables: ["app_name", "app_url", "expires_in"],
    original: {
      subject: "Confirm your email",
      body: {
        type: "doc",
        content: [
          paragraph(
            "Enter this code on the page where you signed up for {{app_name}}. It works once and expires in {{expires_in}}. If you closed that page, sign up again with this address to get a new code.",
          ),
          CODE,
          paragraph(
            "Never share this code. If you did not sign up for {{app_name}}, you can safely ignore this email.",
          ),
        ],
      },
      button_label: null,
      button_url: null,
    },
  },
  reset_password: {
    name: "Reset password",
    category: "Sign-in and account",
    trigger: "Someone asks for a new password",
    preheader: "Reset your {{app_name}} password",
    action: "link",
    expires_in: SUPABASE_AUTH_LIFE,
    variables: ["app_name", "app_url", "expires_in"],
    original: {
      subject: "Reset your password",
      body: {
        type: "doc",
        content: [
          paragraph("Hi there,"),
          paragraph(
            "We received a request to reset your {{app_name}} password. Click the button below to choose a new one.",
          ),
          BUTTON,
          paragraph(
            "This link expires in {{expires_in}}. If you did not request a password reset, you can safely ignore this email.",
          ),
        ],
      },
      button_label: "Reset password",
      button_url: null,
    },
  },
  sign_in_link: {
    name: "Sign-in link",
    category: "Sign-in and account",
    trigger: "Someone asks for a link to log in",
    preheader: "Sign in to {{app_name}}",
    action: "link",
    expires_in: SUPABASE_AUTH_LIFE,
    variables: ["app_name", "app_url", "expires_in"],
    original: {
      subject: "Your sign-in link",
      body: {
        type: "doc",
        content: [
          paragraph(
            "Click the button below to sign in to your account. This link is single-use and expires shortly.",
          ),
          BUTTON,
          paragraph(
            "If you did not request this sign-in link, you can safely ignore this email. Your account is not at risk.",
          ),
        ],
      },
      button_label: "Sign in",
      button_url: null,
    },
  },
  confirm_new_email: {
    name: "Confirm a new email",
    category: "Sign-in and account",
    trigger: "Someone asks to change the email of their account",
    preheader: "Approve it only if you asked to change the email of your {{app_name}} account.",
    action: "link",
    expires_in: SUPABASE_AUTH_LIFE,
    variables: ["app_name", "app_url", "expires_in", "new_email"],
    original: {
      subject: "Approve your email change",
      body: {
        type: "doc",
        content: [
          paragraph(
            "Someone asked to change the email of your {{app_name}} account to this address:",
          ),
          paragraph("{{new_email}}"),
          paragraph(
            "Approve it only if you asked for this change. If you did not, contact us immediately. This link expires in {{expires_in}}.",
          ),
          BUTTON,
        ],
      },
      button_label: "Approve email change",
      button_url: null,
    },
  },
  verification_code: {
    name: "Verification code",
    category: "Sign-in and account",
    trigger: "Someone has to prove who they are before a sensitive change",
    preheader: "Your {{app_name}} verification code.",
    action: "code",
    expires_in: SUPABASE_AUTH_LIFE,
    variables: ["app_name", "app_url", "expires_in"],
    original: {
      subject: "Your verification code",
      body: {
        type: "doc",
        content: [
          paragraph(
            "Enter this code in {{app_name}} to continue. It is single-use and expires shortly.",
          ),
          CODE,
          paragraph(
            "Never share this code. If you did not request it, someone else may have access to your account: change your password.",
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
    preheader: "Your {{app_name}} account has a new password.",
    action: "own",

    variables: ["app_name", "app_url", "support_email"],
    original: {
      subject: "Your password was changed",
      body: {
        type: "doc",
        content: [
          paragraph("Your {{app_name}} account has a new password."),
          paragraph(
            "If you made this change, you do not need to do anything. If you did not, someone else may have access to your account. Use the button below right away, and then write to us at {{support_email}}.",
          ),
          BUTTON,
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
    preheader: "Your {{app_name}} account now uses another email address.",
    action: "own",

    variables: ["app_name", "app_url", "support_email", "new_email"],
    original: {
      subject: "Your email address was changed",
      body: {
        type: "doc",
        content: [
          paragraph(
            "The email address of your {{app_name}} account is now {{new_email}}. This address can no longer sign in to it.",
          ),
          paragraph(
            "If you made this change, you do not need to do anything. If you did not, someone else may have access to your account: tell us right away.",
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
    trigger: "You invite someone from the Supabase dashboard",
    preheader: "You have been invited to {{app_name}}. Accept to open your account.",
    action: "link",
    expires_in: SUPABASE_AUTH_LIFE,
    variables: ["app_name", "app_url", "expires_in"],
    original: {
      subject: "You have been invited",
      body: {
        type: "doc",
        content: [
          paragraph(
            "You have been invited to {{app_name}}. Click the button below to accept the invitation and open your account.",
          ),
          BUTTON,
          paragraph("If you were not expecting this invitation, you can safely ignore this email."),
        ],
      },
      button_label: "Accept invitation",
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
      subject: "You have an invitation on {{app_name}}",
      body: {
        type: "doc",
        content: [
          paragraph(
            "{{inviter_email}} invited you to join the organization “{{organization_name}}” on {{app_name}}.",
          ),
          BUTTON,
          paragraph(
            "The link expires in {{expires_in}} and works only for this email address. If you do not know this person, ignore this email: nothing happens until you accept.",
          ),
        ],
      },
      button_label: "See the invitation",
      button_url: null,
    },
  },
  welcome: {
    name: "Welcome",
    category: "Invitations and welcome",
    trigger: "Someone finishes their sign-up",
    send_setting: "email_welcome_enabled",
    preheader: "Your {{app_name}} account is ready. Here's how to get started.",
    action: "own",

    variables: ["app_name", "app_url"],
    original: {
      subject: "Welcome to {{app_name}}",
      body: {
        type: "doc",
        content: [
          paragraph("Hi there,"),
          paragraph(
            "Thanks for signing up. Your account is ready and you can access everything from your dashboard.",
          ),
          BUTTON,
          paragraph("If you did not create this account, you can safely ignore this email."),
        ],
      },
      button_label: "Go to Dashboard",
      button_url: "{{app_url}}/portal",
    },
  },
} satisfies Record<string, EmailTemplate>;

export type EmailKey = keyof typeof EMAIL_CATALOG;

export const EMAIL_SEND_SETTINGS = Object.values<EmailTemplate>(EMAIL_CATALOG).flatMap(
  ({ send_setting }) => send_setting ?? [],
);

export function isEmailKey(key: unknown): key is EmailKey {
  return typeof key === "string" && Object.hasOwn(EMAIL_CATALOG, key);
}
