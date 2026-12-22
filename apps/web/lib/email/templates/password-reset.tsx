import { Hr, Link, Text } from "@react-email/components";

import { EmailButton, EmailHeading, EmailLayout, EmailText } from "@/lib/email/components";
import {
  COLOR_BORDER,
  COLOR_TEXT_MUTED,
  COLOR_TEXT_SECONDARY,
  FONT_SIZE_SMALL,
} from "@/lib/email/styles";

export type PasswordResetEmailProps = {
  appName: string;
  confirmUrl: string;
  logoUrl?: string;
  supportEmail?: string;
  postalAddress?: string;
};

export function PasswordResetEmail({
  appName,
  confirmUrl,
  logoUrl,
  supportEmail,
  postalAddress,
}: PasswordResetEmailProps) {
  return (
    <EmailLayout
      appName={appName}
      logoUrl={logoUrl}
      supportEmail={supportEmail}
      postalAddress={postalAddress}
      previewText={`We received a password reset request for your ${appName} account.`}
    >
      <EmailHeading>Reset your password</EmailHeading>
      <EmailText>
        We received a request to reset your {appName} account password. Click the button below to
        choose a new password.
      </EmailText>
      <EmailText>
        {/* WHY: this copy must not reveal whether an account exists. */}
        This link expires in 1 hour. If you did not request a password reset, you can safely ignore
        this email. Your password will not change.
      </EmailText>
      <EmailButton href={confirmUrl}>Reset password</EmailButton>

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

PasswordResetEmail.PreviewProps = {
  appName: "Acme",
  confirmUrl: "https://example.com/update-password?token=abc123",
  logoUrl: undefined,
  supportEmail: "support@example.com",
  postalAddress: undefined,
} satisfies PasswordResetEmailProps;
