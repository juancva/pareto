import { Button, Text } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";

import { EmailLayout } from "../_shared/email-layout.tsx";
import { styles } from "../_shared/email-styles.ts";

export type InvitationEmailProps = {
  appName: string;
  organizationName: string;
  invitedBy: string;
  acceptUrl: string;
  logoUrl?: string;
  supportEmail?: string;
  postalAddress?: string;
};

export function invitationSubject(appName: string): string {
  return `You have an invitation on ${appName}`;
}

const ZERO_WIDTH_SPACE = "\u200b";

function withoutLinks(writtenByAUser: string): string {
  return writtenByAUser.replace(/[.:/@]/g, `$&${ZERO_WIDTH_SPACE}`);
}

export default function InvitationEmail({
  organizationName,
  invitedBy,
  acceptUrl,
  ...brand
}: InvitationEmailProps) {
  return (
    <EmailLayout
      {...brand}
      title={invitationSubject(brand.appName)}
      preview={`${invitedBy} invited you to join an organization.`}
    >
      <Text style={styles.paragraph}>
        {invitedBy} invited you to join the organization &ldquo;{withoutLinks(organizationName)}
        &rdquo; on {brand.appName}.
      </Text>
      <Button href={acceptUrl} style={styles.button}>
        See the invitation
      </Button>
      <Text style={styles.paragraph}>
        The link expires in 7 days and works only for this email address. If you do not know this
        person, ignore this email: nothing happens until you accept.
      </Text>
    </EmailLayout>
  );
}

InvitationEmail.PreviewProps = {
  appName: "Pareto",
  organizationName: "Acme",
  invitedBy: "ada@example.test",
  acceptUrl: "https://example.com/invitation?token=preview",
  supportEmail: "support@example.test",
  logoUrl: undefined,
  postalAddress: "123 Main St, San Francisco, CA 94105",
} satisfies InvitationEmailProps;
