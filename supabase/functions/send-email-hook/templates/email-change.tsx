import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.2.0";

import { styles } from "../../_shared/email-styles.ts";

const COLOR_TEXT_SECONDARY = "#4a4a4a";
const COLOR_TEXT_MUTED = "#8c8c8c";
const FONT_SIZE_SMALL = "12px";

export type EmailChangeEmailProps = {
  appName: string;
  actionUrl: string;
  newEmail: string;
  logoUrl?: string;
  supportEmail?: string;
};

export default function EmailChangeEmail({
  appName,
  actionUrl,
  newEmail,
  logoUrl,
  supportEmail,
}: EmailChangeEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>Confirm your new email address to update your {appName} account.</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Section style={styles.header}>
            {logoUrl ? (
              <Img src={logoUrl} height={40} alt={appName} />
            ) : (
              <Text style={{ ...styles.heading, margin: "0 0 24px" }}>{appName}</Text>
            )}
          </Section>

          <Heading style={styles.heading}>Confirm your new email</Heading>
          <Text style={styles.paragraph}>
            You requested an email change for your {appName} account. Please confirm your new email
            address:
          </Text>
          <Text
            style={{
              margin: "0 0 16px",
              fontSize: "16px",
              lineHeight: "26px",
              color: COLOR_TEXT_SECONDARY,
            }}
          >
            {newEmail}
          </Text>
          {/* WHY: this copy must not reveal whether an account exists. */}
          <Text style={styles.paragraph}>
            This link expires in 24 hours. If you did not request this change, please contact us
            immediately.
          </Text>
          <Button href={actionUrl} style={styles.button}>
            Confirm new email
          </Button>
          <Hr style={styles.hr} />
          <Text style={{ ...styles.footer, margin: "0" }}>
            If the button above does not work, copy and paste this URL into your browser:
          </Text>
          <Text style={{ ...styles.footer, margin: "0" }}>
            <Link
              href={actionUrl}
              style={{ color: COLOR_TEXT_SECONDARY, wordBreak: "break-all" } as React.CSSProperties}
            >
              {actionUrl}
            </Link>
          </Text>
          {supportEmail ? (
            <Text
              style={{
                margin: "8px 0 0",
                fontSize: FONT_SIZE_SMALL,
                lineHeight: "20px",
                color: COLOR_TEXT_MUTED,
              }}
            >
              Need help? Contact us at{" "}
              <Link href={`mailto:${supportEmail}`} style={{ color: COLOR_TEXT_MUTED }}>
                {supportEmail}
              </Link>
            </Text>
          ) : null}
        </Container>
      </Body>
    </Html>
  );
}

EmailChangeEmail.PreviewProps = {
  appName: "Pareto",
  actionUrl: "https://example.com/confirm?token_hash=abc123&type=email_change",
  newEmail: "newemail@example.com",
  logoUrl: undefined,
  supportEmail: "support@example.com",
} satisfies EmailChangeEmailProps;
