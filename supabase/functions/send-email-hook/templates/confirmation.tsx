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

export type ConfirmationEmailProps = {
  appName: string;
  actionUrl: string;
  logoUrl?: string;
  supportEmail?: string;
};

export default function ConfirmationEmail({
  appName,
  actionUrl,
  logoUrl,
  supportEmail,
}: ConfirmationEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>Confirm your {appName} account</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Section style={styles.header}>
            {logoUrl ? (
              <Img src={logoUrl} height={40} alt={appName} />
            ) : (
              <Text style={{ ...styles.heading, margin: "0 0 24px" }}>{appName}</Text>
            )}
          </Section>

          <Heading style={styles.heading}>Confirm your email</Heading>
          <Text style={styles.paragraph}>
            Thanks for signing up for {appName}. Click the button below to confirm your email
            address and activate your account.
          </Text>
          <Button href={actionUrl} style={styles.button}>
            Confirm email
          </Button>
          <Text style={styles.paragraph}>
            If you did not create an account with {appName}, you can safely ignore this email.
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

ConfirmationEmail.PreviewProps = {
  appName: "Pareto",
  actionUrl: "https://example.com/confirm?token_hash=abc123&type=signup",
  logoUrl: undefined,
  supportEmail: "support@example.com",
} satisfies ConfirmationEmailProps;
