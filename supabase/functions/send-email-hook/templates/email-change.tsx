import { Button, Link, Text } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";

import { EmailLayout } from "../../_shared/email-layout.tsx";
import { styles } from "../../_shared/email-styles.ts";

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
      title="Confirm your new email"
      preview={`Confirm your new email address to update your ${brand.appName} account.`}
      footer={
        <>
          <Text style={styles.footer}>
            If the button above does not work, copy and paste this URL into your browser:
          </Text>
          <Text style={styles.footer}>
            <Link
              href={actionUrl}
              style={{ ...styles.link, wordBreak: "break-all" } as React.CSSProperties}
            >
              {actionUrl}
            </Link>
          </Text>
          {brand.supportEmail ? (
            <Text style={{ ...styles.footer, margin: "8px 0 0" }}>
              Need help? Contact us at{" "}
              <Link href={`mailto:${brand.supportEmail}`} style={styles.linkMuted}>
                {brand.supportEmail}
              </Link>
            </Text>
          ) : null}
        </>
      }
    >
      <Text style={styles.paragraph}>
        You requested an email change for your {brand.appName} account. Please confirm your new
        email address:
      </Text>
      <Text style={styles.paragraph}>{newEmail}</Text>
      <Text style={styles.paragraph}>
        This link expires in 24 hours. If you did not request this change, please contact us
        immediately.
      </Text>
      <Button href={actionUrl} style={styles.button}>
        Confirm new email
      </Button>
    </EmailLayout>
  );
}

EmailChangeEmail.PreviewProps = {
  appName: "Pareto",
  actionUrl: "https://example.com/confirm?token_hash=abc123&type=email_change",
  newEmail: "newemail@example.com",
  logoUrl: undefined,
  supportEmail: "support@example.com",
} satisfies EmailChangeEmailProps;
