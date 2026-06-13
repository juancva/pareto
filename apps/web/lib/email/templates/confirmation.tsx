/**
 * GoTrue auth email source: confirmation (signup) template.
 *
 * Build-time source for build-auth-templates.sh (Estrategia A -- render-based).
 * render() is called with confirmUrl="{{ .ConfirmationURL }}" so GoTrue's
 * Go template variable is preserved verbatim in the baked href.
 *
 * Token source: @/lib/email/styles -- no inline hex or pixel values allowed.
 * Tracked in git; the baked supabase/templates/confirmation.html is gitignored.
 *
 * Invariant: {{ .ConfirmationURL }} MUST appear in the href as-is.
 * Never URL-encode it or route it through Resend click-tracking.
 *
 * ADR-0080: structure MUST match the Deno hook template at
 *   supabase/functions/send-email-hook/templates/confirmation.tsx.
 * The hook-rendered (Deno) email and baked-fallback (Node) email must look identical.
 */
import { Hr, Link, Text } from "@react-email/components";

import { EmailButton, EmailHeading, EmailLayout, EmailText } from "@/lib/email/components";
import {
  COLOR_BORDER,
  COLOR_TEXT_MUTED,
  COLOR_TEXT_SECONDARY,
  FONT_SIZE_SMALL,
} from "@/lib/email/styles";

export type ConfirmationEmailProps = {
  /** Brand name shown in copy and preview text. */
  appName: string;
  /**
   * CTA href. In production build-auth-templates.sh passes the literal string
   * "{{ .ConfirmationURL }}" here so GoTrue injects the real link at send time.
   * In preview / tests, pass a real URL.
   */
  confirmUrl: string;
  /** Optional brand logo URL. When absent, EmailLayout renders the appName wordmark. */
  logoUrl?: string;
  supportEmail?: string;
  /** Physical mailing address for CAN-SPAM compliance. */
  postalAddress?: string;
};

export function ConfirmationEmail({
  appName,
  confirmUrl,
  logoUrl,
  supportEmail,
  postalAddress,
}: ConfirmationEmailProps) {
  return (
    <EmailLayout
      appName={appName}
      logoUrl={logoUrl}
      supportEmail={supportEmail}
      postalAddress={postalAddress}
      previewText={`Click below to confirm your ${appName} email and activate your account.`}
    >
      <EmailHeading>Confirm your email</EmailHeading>
      <EmailText>
        Thanks for signing up for {appName}. Please confirm your email address by clicking the
        button below.
      </EmailText>
      <EmailText>
        This link expires in 24 hours. If you did not create an account, you can safely ignore this
        email.
      </EmailText>
      <EmailButton href={confirmUrl}>Confirm email</EmailButton>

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

ConfirmationEmail.PreviewProps = {
  appName: "Acme",
  confirmUrl: "https://example.com/confirm?token=abc123",
  logoUrl: undefined,
  supportEmail: "support@example.com",
  postalAddress: undefined,
} satisfies ConfirmationEmailProps;
