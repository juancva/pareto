import { Text } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";

import { EmailLayout } from "../../_shared/email-layout.tsx";
import { styles } from "../../_shared/email-styles.ts";

export type ReauthenticationEmailProps = {
  appName: string;
  code: string;
  logoUrl?: string;
  supportEmail?: string;
};

export default function ReauthenticationEmail({ code, ...brand }: ReauthenticationEmailProps) {
  return (
    <EmailLayout
      {...brand}
      title="Confirm it is you"
      preview={`Your ${brand.appName} verification code.`}
    >
      <Text style={styles.paragraph}>
        Enter this code in {brand.appName} to continue. It is single-use and expires shortly.
      </Text>
      <Text style={{ ...styles.code, fontSize: "24px", padding: "12px 24px" }}>{code}</Text>
      <Text style={styles.paragraph}>
        Never share this code. If you did not request it, someone else may have access to your
        account: change your password.
      </Text>
    </EmailLayout>
  );
}

ReauthenticationEmail.PreviewProps = {
  appName: "Pareto",
  code: "123456",
  logoUrl: undefined,
  supportEmail: "support@example.test",
} satisfies ReauthenticationEmailProps;
