/**
 * Welcome email template sent after user signup.
 *
 * Generic branding via props so each fork can customize without touching this file.
 * Uses EmailLayout + primitives; zero inline style objects (all values via tokens).
 *
 * Standard: agent-os/standards/frontend/transactional-email-templates.md
 * Token SSoT: apps/web/lib/email/styles.ts
 */
import {
  EmailButton,
  EmailDivider,
  EmailHeading,
  EmailLayout,
  EmailText,
} from "@/lib/email/components";

export type WelcomeEmailProps = {
  appName: string;
  userName?: string;
  dashboardUrl: string;
  supportEmail?: string;
};

export function WelcomeEmail({ appName, userName, dashboardUrl, supportEmail }: WelcomeEmailProps) {
  const greeting = userName ? `Hi ${userName},` : "Hi there,";

  return (
    <EmailLayout
      appName={appName}
      supportEmail={supportEmail}
      previewText={`Welcome to ${appName} — your account is ready.`}
    >
      <EmailHeading>Welcome to {appName}</EmailHeading>
      <EmailText>{greeting}</EmailText>
      <EmailText>Thanks for signing up! Your account is ready to go.</EmailText>
      <EmailButton href={dashboardUrl}>Go to Dashboard</EmailButton>
      <EmailDivider />
      <EmailText muted>If you did not create this account, you can safely ignore this email.</EmailText>
    </EmailLayout>
  );
}

WelcomeEmail.PreviewProps = {
  appName: "Pareto",
  userName: "Jane",
  dashboardUrl: "https://example.com/portal",
  supportEmail: "support@example.com",
} satisfies WelcomeEmailProps;
