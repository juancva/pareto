import { Button, Text } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";

import { EmailLayout } from "../../_shared/email-layout.tsx";
import { styles } from "../../_shared/email-styles.ts";
import { LinkFooter } from "./link-footer.tsx";

export type MagicLinkEmailProps = {
  appName: string;
  actionUrl: string;
  logoUrl?: string;
  supportEmail?: string;
};

export default function MagicLinkEmail({ actionUrl, ...brand }: MagicLinkEmailProps) {
  return (
    <EmailLayout
      {...brand}
      title={`Sign in to ${brand.appName}`}
      preview={`Sign in to ${brand.appName}`}
      footer={<LinkFooter actionUrl={actionUrl} supportEmail={brand.supportEmail} />}
    >
      <Text style={styles.paragraph}>
        Click the button below to sign in to your account. This link is single-use and expires
        shortly.
      </Text>
      <Button href={actionUrl} style={styles.button}>
        Sign in
      </Button>
      <Text style={styles.paragraph}>
        If you did not request this sign-in link, you can safely ignore this email. Your account is
        not at risk.
      </Text>
    </EmailLayout>
  );
}

MagicLinkEmail.PreviewProps = {
  appName: "Pareto",
  actionUrl: "https://example.com/confirm?token_hash=abc123&type=magiclink",
  logoUrl: undefined,
  supportEmail: "support@example.test",
} satisfies MagicLinkEmailProps;
