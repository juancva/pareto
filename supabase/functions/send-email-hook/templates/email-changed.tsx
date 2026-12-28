import { Text } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";

import { EmailLayout } from "../../_shared/email-layout.tsx";
import { styles } from "../../_shared/email-styles.ts";

export type EmailChangedEmailProps = {
  appName: string;
  newEmail: string;
  logoUrl?: string;
  supportEmail?: string;
};

export default function EmailChangedEmail({ newEmail, ...brand }: EmailChangedEmailProps) {
  return (
    <EmailLayout
      {...brand}
      title="Your email address was changed"
      preview={`Your ${brand.appName} account now uses another email address.`}
    >
      <Text style={styles.paragraph}>
        The email address of your {brand.appName} account is now {newEmail}. This address can no
        longer sign in to it.
      </Text>
      <Text style={styles.paragraph}>
        If you made this change, you do not need to do anything. If you did not, someone else may
        have access to your account: contact us right away
        {brand.supportEmail ? ` at ${brand.supportEmail}` : ""}.
      </Text>
    </EmailLayout>
  );
}

EmailChangedEmail.PreviewProps = {
  appName: "Pareto",
  newEmail: "newemail@example.test",
  logoUrl: undefined,
  supportEmail: "support@example.test",
} satisfies EmailChangedEmailProps;
