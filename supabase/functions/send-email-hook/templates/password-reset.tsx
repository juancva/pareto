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
import React from "npm:react@19.3.1";

import { styles } from "../../_shared/email-styles.ts";

const COLOR_TEXT_SECONDARY = "#4a4a4a";

export type PasswordResetEmailProps = {
  appName: string;
  actionUrl: string;
  expiresInMinutes?: number;
  logoUrl?: string;
  supportEmail?: string;
};

export default function PasswordResetEmail({
  appName,
  actionUrl,
  expiresInMinutes = 60,
  logoUrl,
  supportEmail,
}: PasswordResetEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>Reset your {appName} password</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Section style={styles.header}>
            {logoUrl ? (
              <Img src={logoUrl} height={40} alt={appName} />
            ) : (
              <Text style={{ ...styles.heading, margin: "0 0 24px" }}>{appName}</Text>
            )}
          </Section>

          <Heading style={styles.heading}>Reset your password</Heading>
          <Text style={styles.paragraph}>
            We received a request to reset your {appName} password. Click the button below to choose
            a new one.
          </Text>
          <Button href={actionUrl} style={styles.button}>
            Reset password
          </Button>
          <Text style={styles.paragraph}>
            This link expires in {expiresInMinutes} minutes. If you did not request a password
            reset, you can safely ignore this email.
          </Text>
          <Hr style={styles.hr} />
          <Text style={styles.footer}>
            If the button does not work, copy and paste this URL into your browser:{" "}
            <Link href={actionUrl} style={{ color: COLOR_TEXT_SECONDARY }}>
              {actionUrl}
            </Link>
            {supportEmail ? (
              <>
                {" "}
                Need help?{" "}
                <Link href={`mailto:${supportEmail}`} style={styles.linkMuted}>
                  {supportEmail}
                </Link>
              </>
            ) : null}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

PasswordResetEmail.PreviewProps = {
  appName: "Pareto",
  actionUrl: "https://example.com/confirm?token_hash=abc123&type=recovery",
  expiresInMinutes: 60,
  logoUrl: undefined,
  supportEmail: "support@example.com",
} satisfies PasswordResetEmailProps;
