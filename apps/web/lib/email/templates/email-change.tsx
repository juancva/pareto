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
  appName: string;
  confirmUrl: string;
  newEmail?: string;
  logoUrl?: string;
  supportEmail?: string;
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
        {/* WHY: this copy must not reveal whether an account exists. */}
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
