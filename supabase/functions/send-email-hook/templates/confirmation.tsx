import { Button, Text } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";

import { EmailLayout } from "../../_shared/email-layout.tsx";
import { styles } from "../../_shared/email-styles.ts";
import { LinkFooter } from "./link-footer.tsx";

export type ConfirmationEmailProps = {
  appName: string;
  actionUrl: string;
  logoUrl?: string;
  supportEmail?: string;
};

export default function ConfirmationEmail({ actionUrl, ...brand }: ConfirmationEmailProps) {
  return (
    <EmailLayout
      {...brand}
      title="Confirm your email"
      preview={`Confirm your ${brand.appName} account`}
      footer={<LinkFooter actionUrl={actionUrl} supportEmail={brand.supportEmail} />}
    >
      <Text style={styles.paragraph}>
        Thanks for signing up for {brand.appName}. Click the button below to confirm your email
        address and activate your account.
      </Text>
      <Button href={actionUrl} style={styles.button}>
        Confirm email
      </Button>
      <Text style={styles.paragraph}>
        If you did not create an account with {brand.appName}, you can safely ignore this email.
      </Text>
    </EmailLayout>
  );
}

ConfirmationEmail.PreviewProps = {
  appName: "Pareto",
  actionUrl: "https://example.com/confirm?token_hash=abc123&type=signup",
  logoUrl: undefined,
  supportEmail: "support@example.com",
} satisfies ConfirmationEmailProps;
