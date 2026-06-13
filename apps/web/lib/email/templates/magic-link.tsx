/**
 * GoTrue auth email source: magic_link template.
 *
 * Build-time source for build-auth-templates.sh (Estrategia A -- render-based).
 * render() is called with magicUrl="{{ .ConfirmationURL }}" so GoTrue's
 * Go template variable is preserved verbatim in the baked href.
 *
 * Token source: @/lib/email/styles -- no inline hex or pixel values allowed.
 * Tracked in git; the baked supabase/templates/magic_link.html is gitignored.
 *
 * Invariant: {{ .ConfirmationURL }} MUST appear in the href as-is.
 * Never URL-encode it or route it through Resend click-tracking.
 *
 * ADR-0080: structure MUST match the Deno hook template at
 *   supabase/functions/send-email-hook/templates/magic-link.tsx.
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

export type MagicLinkEmailProps = {
  /** Brand name shown in copy and preview text. */
  appName: string;
  /**
   * Sign-in href. In production build-auth-templates.sh passes the literal
   * string "{{ .ConfirmationURL }}" here so GoTrue injects the real link.
   * In preview / tests, pass a real URL.
   */
  magicUrl: string;
  /** Optional brand logo URL. When absent, EmailLayout renders the appName wordmark. */
  logoUrl?: string;
  supportEmail?: string;
  /** Physical mailing address for CAN-SPAM compliance. */
  postalAddress?: string;
};

export function MagicLinkEmail({
  appName,
  magicUrl,
  logoUrl,
  supportEmail,
  postalAddress,
}: MagicLinkEmailProps) {
  return (
    <EmailLayout
      appName={appName}
      logoUrl={logoUrl}
      supportEmail={supportEmail}
      postalAddress={postalAddress}
      previewText={`Click below to sign in to ${appName}. Valid for 1 hour, one-time use.`}
    >
      <EmailHeading>Your sign-in link</EmailHeading>
      <EmailText>
        Click the button below to sign in to {appName}. This link is valid for 1 hour and can only
        be used once.
      </EmailText>
      <EmailText>If you did not request this link, you can safely ignore this email.</EmailText>
      <EmailButton href={magicUrl}>Sign in to {appName}</EmailButton>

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
        <Link href={magicUrl} style={{ color: COLOR_TEXT_SECONDARY, wordBreak: "break-all" }}>
          {magicUrl}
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

MagicLinkEmail.PreviewProps = {
  appName: "Acme",
  magicUrl: "https://example.com/auth/confirm?token=abc123",
  logoUrl: undefined,
  supportEmail: "support@example.com",
  postalAddress: undefined,
} satisfies MagicLinkEmailProps;
