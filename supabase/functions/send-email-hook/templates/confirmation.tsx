import { Text } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";

import { EmailLayout } from "../../_shared/email-layout.tsx";
import { styles } from "../../_shared/email-styles.ts";

export type ConfirmationEmailProps = {
  appName: string;
  code: string;
  logoUrl?: string;
  supportEmail?: string;
};

export default function ConfirmationEmail({ code, ...brand }: ConfirmationEmailProps) {
  return (
    <EmailLayout
      {...brand}
      title="Confirm your email"
      preview={`Your code to open your ${brand.appName} account.`}
    >
      <Text style={styles.paragraph}>
        Enter this code on the page where you signed up for {brand.appName}. It works once and
        expires in 10 minutes. If you closed that page, sign up again with this address to get a new
        code.
      </Text>
      <Text style={{ ...styles.code, fontSize: "24px", padding: "12px 24px" }}>{code}</Text>
      <Text style={styles.paragraph}>
        Never share this code. If you did not sign up for {brand.appName}, you can safely ignore
        this email.
      </Text>
    </EmailLayout>
  );
}

ConfirmationEmail.PreviewProps = {
  appName: "Pareto",
  code: "123456",
  logoUrl: undefined,
  supportEmail: "support@example.test",
} satisfies ConfirmationEmailProps;
