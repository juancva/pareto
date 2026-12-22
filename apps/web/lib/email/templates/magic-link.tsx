import { Hr, Link, Text } from "@react-email/components";

import { EmailButton, EmailHeading, EmailLayout, EmailText } from "@/lib/email/components";
import {
  COLOR_BORDER,
  COLOR_TEXT_MUTED,
  COLOR_TEXT_SECONDARY,
  FONT_SIZE_SMALL,
} from "@/lib/email/styles";

export type MagicLinkEmailProps = {
  appName: string;
  magicUrl: string;
  logoUrl?: string;
  supportEmail?: string;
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
