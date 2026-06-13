/**
 * GoTrue auth email source: email_change template.
 *
 * Build-time source for build-auth-templates.sh (Estrategia A -- render-based).
 * render() is called with confirmUrl="{{ .ConfirmationURL }}" and
 * newEmail="{{ .Email }}" so GoTrue's Go template variables are preserved
 * verbatim in the baked HTML.
 *
 * Token source: @/lib/email/styles -- no inline hex or pixel values allowed.
 * Tracked in git; the baked supabase/templates/email_change.html is gitignored.
 *
 * Invariant: {{ .ConfirmationURL }} MUST appear in the href as-is.
 * Never URL-encode it or route it through Resend click-tracking.
 *
 * ADR-0080: structure MUST match the Deno hook template at
 *   supabase/functions/send-email-hook/templates/email-change.tsx.
 * Parity note: the Deno template shows newEmail as plain Text (no bold), matching
 * this Node version for visual consistency across both rendering paths.
 */
import { Hr, Link, Text } from "@react-email/components";

import { EmailButton, EmailHeading, EmailLayout, EmailText } from "@/lib/email/components";
import {
  COLOR_BORDER,
  COLOR_TEXT_MUTED,
  COLOR_TEXT_SECONDARY,
  FONT_SIZE_BASE,
  FONT_SIZE_SMALL,
} from "@/lib/email/styles";

export type EmailChangeEmailProps = {
  /** Brand name shown in copy and preview text. */
  appName: string;
  /**
   * CTA href. In production build-auth-templates.sh passes the literal string
   * "{{ .ConfirmationURL }}" here so GoTrue injects the real link at send time.
   * In preview / tests, pass a real URL.
   */
  confirmUrl: string;
  /**
   * New email address being confirmed. In production build-auth-templates.sh
   * passes "{{ .Email }}" so GoTrue injects the value at send time.
   * Optional so the component renders gracefully in previews without it.
   */
  newEmail?: string;
  /** Optional brand logo URL. When absent, EmailLayout renders the appName wordmark. */
  logoUrl?: string;
  supportEmail?: string;
  /** Physical mailing address for CAN-SPAM compliance. */
  postalAddress?: string;
};

export function EmailChangeEmail({
  appName,
  confirmUrl,
  newEmail,
  logoUrl,
  supportEmail,
  postalAddress,
}: EmailChangeEmailProps) {
  return (
    <EmailLayout
      appName={appName}
      logoUrl={logoUrl}
      supportEmail={supportEmail}
      postalAddress={postalAddress}
      previewText={`Confirm your new email address to update your ${appName} account.`}
    >
      <EmailHeading>Confirm your new email</EmailHeading>
      <EmailText>
        You requested an email change for your {appName} account. Please confirm your new email
        address:
      </EmailText>
      {newEmail ? (
        <Text
          style={{
            margin: "0 0 24px",
            fontSize: FONT_SIZE_BASE,
            lineHeight: "26px",
            color: COLOR_TEXT_SECONDARY,
          }}
        >
          {newEmail}
        </Text>
      ) : null}
      <EmailText>
        {/*
         * Anti-enumeration copy (L2-07): preserve exactly.
         * Do not confirm whether an account exists with this email.
         */}
        This link expires in 24 hours. If you did not request this change, please contact us
        immediately.
      </EmailText>
      <EmailButton href={confirmUrl}>Confirm new email</EmailButton>

      <Hr style={{ borderColor: COLOR_BORDER, margin: "24px 0" }} />

      <Text
        style={{
          margin: 0,
          fontSize: FONT_SIZE_SMALL,
          lineHeight: "20px",
          color: COLOR_TEXT_MUTED,
        }}
      >
        If the button above does not work, copy and paste this URL into your browser:
        <br />
        <Link href={confirmUrl} style={{ color: COLOR_TEXT_SECONDARY, wordBreak: "break-all" }}>
          {confirmUrl}
        </Link>
      </Text>
      {supportEmail ? (
        <Text
          style={{
            margin: "8px 0 0",
            fontSize: FONT_SIZE_SMALL,
            lineHeight: "20px",
            color: COLOR_TEXT_MUTED,
          }}
        >
          Need help? Contact us at{" "}
          <Link href={`mailto:${supportEmail}`} style={{ color: COLOR_TEXT_MUTED }}>
            {supportEmail}
          </Link>
        </Text>
      ) : null}
    </EmailLayout>
  );
}

EmailChangeEmail.PreviewProps = {
  appName: "Acme",
  confirmUrl: "https://example.com/confirm?token=abc123",
  newEmail: "newemail@example.com",
  logoUrl: undefined,
  supportEmail: "support@example.com",
  postalAddress: undefined,
} satisfies EmailChangeEmailProps;
