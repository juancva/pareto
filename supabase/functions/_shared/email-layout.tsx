import {
  Body,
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

import { styles } from "./email-styles.ts";
import type { EmailBrand } from "./get-brand.ts";

export type EmailLayoutProps = EmailBrand & {
  title: string;
  preview: string;
  actionUrl?: string;
  children?: React.ReactNode;
};

export function EmailLayout({
  appName,
  title,
  preview,
  logoUrl,
  supportEmail,
  postalAddress,
  actionUrl,
  children,
}: EmailLayoutProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Section style={styles.header}>
            {logoUrl ? (
              <Img src={logoUrl} height={40} alt={appName} />
            ) : (
              <Text style={{ ...styles.heading, margin: "0 0 24px" }}>{appName}</Text>
            )}
          </Section>
          <Heading style={styles.heading}>{title}</Heading>
          {children}
          <Hr style={styles.hr} />
          {actionUrl ? (
            <Text style={styles.footer}>
              If the button does not work, copy and paste this URL into your browser:{" "}
              <Link href={actionUrl} style={styles.link}>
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
          ) : (
            <Text style={styles.footer}>
              {appName}
              {postalAddress ? `, ${postalAddress}` : null}
              {supportEmail ? (
                <>
                  {". Need help? "}
                  <Link href={`mailto:${supportEmail}`} style={styles.linkMuted}>
                    {supportEmail}
                  </Link>
                </>
              ) : null}
            </Text>
          )}
        </Container>
      </Body>
    </Html>
  );
}
