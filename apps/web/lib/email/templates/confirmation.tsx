import { Hr, Link, Text } from "@react-email/components";

import { EmailButton, EmailHeading, EmailLayout, EmailText } from "@/lib/email/components";
import {
  COLOR_BORDER,
  COLOR_TEXT_MUTED,
  COLOR_TEXT_SECONDARY,
  FONT_SIZE_SMALL,
} from "@/lib/email/styles";

export type ConfirmationEmailProps = {
  appName: string;
  confirmUrl: string;
  logoUrl?: string;
  supportEmail?: string;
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
