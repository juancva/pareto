import { Text } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";

import { EmailLayout } from "../../_shared/email-layout.tsx";
import { styles } from "../../_shared/email-styles.ts";

export type PasswordChangedEmailProps = {
  appName: string;
  logoUrl?: string;
  supportEmail?: string;
};

export default function PasswordChangedEmail(brand: PasswordChangedEmailProps) {
  return (
    <EmailLayout
      {...brand}
      title="Your password was changed"
      preview={`Your ${brand.appName} account has a new password.`}
    >
      <Text style={styles.paragraph}>Your {brand.appName} account has a new password.</Text>
      <Text style={styles.paragraph}>
        If you made this change, you do not need to do anything. If you did not, someone else may
        have access to your account: choose a new password with &quot;Forgot your password?&quot; on
        the login page, and contact us right away
        {brand.supportEmail ? ` at ${brand.supportEmail}` : ""}.
      </Text>
    </EmailLayout>
  );
}

PasswordChangedEmail.PreviewProps = {
  appName: "Pareto",
  logoUrl: undefined,
  supportEmail: "support@example.test",
} satisfies PasswordChangedEmailProps;
