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
  Text,
} from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";

import { CLASSES, emailCss, styles } from "./email-styles.ts";
import type { EmailBrand } from "./email-brand.ts";

export type EmailLayoutProps = EmailBrand & {
  title: string;
  preview: string;
  privateLink?: string;
  children?: React.ReactNode;
};

export function EmailLayout({
  appName,
  title,
  preview,
  logoUrl,
  fontUrl,
  supportEmail,
  postalAddress,
  privateLink,
  children,
}: EmailLayoutProps) {
  return (
    <Html lang="en">
      <Head>
        {React.createElement("meta", { name: "color-scheme", content: "light dark" })}
        {React.createElement("meta", { name: "supported-color-schemes", content: "light dark" })}
        {React.createElement("style", null, emailCss(fontUrl))}
      </Head>
      <Preview>{preview}</Preview>
      <Body className={CLASSES.page} style={styles.body}>
        <Container style={styles.container}>
          {logoUrl ? (
            <Img src={logoUrl} height={40} alt={appName} style={styles.logo} />
          ) : (
            <Text className={CLASSES.title} style={{ ...styles.heading, margin: "0 0 28px" }}>
              {appName}
            </Text>
          )}
          <Heading className={CLASSES.title} style={styles.heading}>
            {title}
          </Heading>
          {children}
          <Hr className={CLASSES.line} style={styles.hr} />
          {privateLink && (
            <Text className={CLASSES.quiet} style={styles.footer}>
              {"Button not working? Open this link: "}
              <Link href={privateLink} className={CLASSES.quiet} style={styles.footerLink}>
                {privateLink}
              </Link>
            </Text>
          )}
          <Text className={CLASSES.quiet} style={styles.footer}>
            {appName}
            {postalAddress ? `, ${postalAddress}` : null}
            {" · Need help? "}
            <Link
              href={`mailto:${supportEmail}`}
              className={CLASSES.quiet}
              style={styles.footerLink}
            >
              {supportEmail}
            </Link>
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
