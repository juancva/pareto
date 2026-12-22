import { Button, Text } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";

import { EmailLayout } from "../../_shared/email-layout.tsx";
import { styles } from "../../_shared/email-styles.ts";
import { LinkFooter } from "./link-footer.tsx";

export type PasswordResetEmailProps = {
  appName: string;
  actionUrl: string;
  expiresInMinutes?: number;
  logoUrl?: string;
  supportEmail?: string;
};

export default function PasswordResetEmail({
  actionUrl,
  expiresInMinutes = 60,
  ...brand
}: PasswordResetEmailProps) {
  return (
    <EmailLayout
      {...brand}
      title="Reset your password"
      preview={`Reset your ${brand.appName} password`}
      footer={<LinkFooter actionUrl={actionUrl} supportEmail={brand.supportEmail} />}
    >
      <Text style={styles.paragraph}>
        We received a request to reset your {brand.appName} password. Click the button below to
        choose a new one.
      </Text>
      <Button href={actionUrl} style={styles.button}>
        Reset password
      </Button>
      <Text style={styles.paragraph}>
        This link expires in {expiresInMinutes} minutes. If you did not request a password reset,
        you can safely ignore this email.
      </Text>
    </EmailLayout>
  );
}

PasswordResetEmail.PreviewProps = {
  appName: "Pareto",
  actionUrl: "https://example.com/confirm?token_hash=abc123&type=recovery",
  expiresInMinutes: 60,
  logoUrl: undefined,
  supportEmail: "support@example.com",
} satisfies PasswordResetEmailProps;
