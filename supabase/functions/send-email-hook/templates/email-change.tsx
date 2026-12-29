import { Button, Text } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";

import { EmailLayout } from "../../_shared/email-layout.tsx";
import { styles } from "../../_shared/email-styles.ts";
import { LinkFooter } from "./link-footer.tsx";

export type EmailChangeEmailProps = {
  appName: string;
  actionUrl: string;
  newEmail: string;
  logoUrl?: string;
  supportEmail?: string;
};

export default function EmailChangeEmail({ actionUrl, newEmail, ...brand }: EmailChangeEmailProps) {
  return (
    <EmailLayout
      {...brand}
      title="Approve your email change"
      preview={`Approve it only if you asked to change the email of your ${brand.appName} account.`}
      footer={<LinkFooter actionUrl={actionUrl} supportEmail={brand.supportEmail} />}
    >
      <Text style={styles.paragraph}>
        Someone asked to change the email of your {brand.appName} account to this address:
      </Text>
      <Text style={styles.paragraph}>{newEmail}</Text>
      <Text style={styles.paragraph}>
        Approve it only if you asked for this change. If you did not, contact us immediately. This
        link expires in 60 minutes.
      </Text>
      <Button href={actionUrl} style={styles.button}>
        Approve email change
      </Button>
    </EmailLayout>
  );
}

EmailChangeEmail.PreviewProps = {
  appName: "Pareto",
  actionUrl: "https://example.com/confirm?token_hash=abc123&type=email_change",
  newEmail: "newemail@example.test",
  logoUrl: undefined,
  supportEmail: "support@example.test",
} satisfies EmailChangeEmailProps;
