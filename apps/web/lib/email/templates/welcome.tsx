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
  /** Hosted brand logo URL. If absent, the layout falls back to the appName wordmark. */
  logoUrl?: string;
  /** Physical mailing address for CAN-SPAM compliance. If absent, the footer omits it. */
  postalAddress?: string;
};

/**
 * Returns the welcome email subject line.
 * Extracted so route.ts can import it without duplicating the string.
 */
export function welcomeSubject(appName: string): string {
  return `Welcome to ${appName}`;
}

export function WelcomeEmail({
  appName,
  userName,
  dashboardUrl,
  supportEmail,
  logoUrl,
  postalAddress,
}: WelcomeEmailProps) {
  const greeting = userName ? `Hi ${userName},` : "Hi there,";

  return (
    <EmailLayout
      appName={appName}
      logoUrl={logoUrl}
      postalAddress={postalAddress}
      supportEmail={supportEmail}
      previewText={`Your ${appName} account is ready. Here's how to get started.`}
    >
      <EmailHeading>Welcome to {appName}</EmailHeading>
      <EmailText>{greeting}</EmailText>
      <EmailText>
        Thanks for signing up. Your account is ready and you can access everything from your
        dashboard.
      </EmailText>
      <EmailButton href={dashboardUrl}>Go to Dashboard</EmailButton>
      <EmailDivider />
      <EmailText muted>
        If you did not create this account, you can safely ignore this email.
      </EmailText>
    </EmailLayout>
  );
}

WelcomeEmail.PreviewProps = {
  appName: "Pareto",
  userName: "Jane",
  dashboardUrl: "https://example.com/portal",
  supportEmail: "support@example.com",
  logoUrl: "https://example.com/logo.png",
  postalAddress: "123 Main St, San Francisco, CA 94105",
} satisfies WelcomeEmailProps;
