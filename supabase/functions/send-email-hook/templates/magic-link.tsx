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

export type MagicLinkEmailProps = {
  appName: string;
  actionUrl: string;
  logoUrl?: string;
  supportEmail?: string;
};

export default function MagicLinkEmail({
  appName,
  actionUrl,
  logoUrl,
  supportEmail,
}: MagicLinkEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>Sign in to {appName}</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Section style={styles.header}>
            {logoUrl ? (
              <Img src={logoUrl} height={40} alt={appName} />
            ) : (
              <Text style={{ ...styles.heading, margin: "0 0 24px" }}>{appName}</Text>
            )}
          </Section>

          <Heading style={styles.heading}>Sign in to {appName}</Heading>
          <Text style={styles.paragraph}>
            Click the button below to sign in to your account. This link is single-use and expires
            shortly.
          </Text>
          <Button href={actionUrl} style={styles.button}>
            Sign in
          </Button>
          <Text style={styles.paragraph}>
            If you did not request this sign-in link, you can safely ignore this email. Your account
            is not at risk.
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

MagicLinkEmail.PreviewProps = {
  appName: "Pareto",
  actionUrl: "https://example.com/confirm?token_hash=abc123&type=magiclink",
  logoUrl: undefined,
  supportEmail: "support@example.com",
} satisfies MagicLinkEmailProps;
