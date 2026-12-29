import { Button, Link, Text } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";

import { EmailLayout } from "../../_shared/email-layout.tsx";
import { styles } from "../../_shared/email-styles.ts";

export type InviteEmailProps = {
  appName: string;
  actionUrl: string;
  logoUrl?: string;
  supportEmail?: string;
};

export default function InviteEmail({ actionUrl, ...brand }: InviteEmailProps) {
  return (
    <EmailLayout
      {...brand}
      title={`Join ${brand.appName}`}
      preview={`You have been invited to ${brand.appName}. Accept to open your account.`}
    >
      <Text style={styles.paragraph}>
        You have been invited to {brand.appName}. Click the button below to accept the invitation
        and open your account.
      </Text>
      <Button href={actionUrl} style={styles.button}>
        Accept invitation
      </Button>
      <Text style={styles.paragraph}>
        If you were not expecting this invitation, you can safely ignore this email.
      </Text>
      <Text style={styles.footer}>
        If the button does not work, copy and paste this URL into your browser:{" "}
        <Link href={actionUrl} style={styles.linkMuted}>
          {actionUrl}
        </Link>
      </Text>
    </EmailLayout>
  );
}

InviteEmail.PreviewProps = {
  appName: "Pareto",
  actionUrl: "https://example.com/confirm?token_hash=abc123&type=invite",
  logoUrl: undefined,
  supportEmail: "support@example.test",
} satisfies InviteEmailProps;
