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
} from "npm:@react-email/components@1.0.12";
import React from "npm:react@19.3.1";

import { emailCss, looks } from "./email-styles.ts";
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
      <Body {...looks.body}>
        <Container {...looks.container}>
          {logoUrl ? (
            <Img src={logoUrl} height={40} alt={appName} {...looks.logo} />
          ) : (
            <Text {...looks.nameInPlaceOfLogo}>{appName}</Text>
          )}
          <Heading {...looks.heading}>{title}</Heading>
          {children}
          <Hr {...looks.hr} />
          {privateLink && (
            <Text {...looks.footer}>
              {"Button not working? Open this link: "}
              <Link href={privateLink} {...looks.footerLink}>
                {privateLink}
              </Link>
            </Text>
          )}
          <Text {...looks.footer}>
            {appName}
            {postalAddress ? `, ${postalAddress}` : null}
            {" · Need help? "}
            <Link href={`mailto:${supportEmail}`} {...looks.footerLink}>
              {supportEmail}
            </Link>
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
