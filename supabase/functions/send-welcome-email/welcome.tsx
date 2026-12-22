import { Button, Text } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";

import { EmailLayout } from "../_shared/email-layout.tsx";
import { styles } from "../_shared/email-styles.ts";

export type WelcomeEmailProps = {
  appName: string;
  dashboardUrl: string;
  userName?: string;
  logoUrl?: string;
  supportEmail?: string;
  postalAddress?: string;
};

export function welcomeSubject(appName: string): string {
  return `Welcome to ${appName}`;
}

export default function WelcomeEmail({ dashboardUrl, userName, ...brand }: WelcomeEmailProps) {
  return (
    <EmailLayout
      {...brand}
      title={welcomeSubject(brand.appName)}
      preview={`Your ${brand.appName} account is ready. Here's how to get started.`}
    >
      <Text style={styles.paragraph}>{userName ? `Hi ${userName},` : "Hi there,"}</Text>
      <Text style={styles.paragraph}>
        Thanks for signing up. Your account is ready and you can access everything from your
        dashboard.
      </Text>
      <Button href={dashboardUrl} style={styles.button}>
        Go to Dashboard
      </Button>
      <Text style={styles.paragraph}>
        If you did not create this account, you can safely ignore this email.
      </Text>
    </EmailLayout>
  );
}

WelcomeEmail.PreviewProps = {
  appName: "Pareto",
  userName: "Jane",
  dashboardUrl: "https://example.com",
  supportEmail: "support@example.com",
  logoUrl: undefined,
  postalAddress: "123 Main St, San Francisco, CA 94105",
} satisfies WelcomeEmailProps;
