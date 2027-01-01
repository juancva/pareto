import React from "npm:react@19.3.1";

import { Column, Link, Page } from "./email-elements.tsx";
import { emailCss, looks } from "./email-styles.ts";
import type { EmailBrand } from "./email-brand.ts";

export type EmailLayoutProps = EmailBrand & {
  title: string;
  preview: string;
  privateLink?: string;
  children?: React.ReactNode;
};

const footerStart = ({ appName, postalAddress }: Pick<EmailBrand, "appName" | "postalAddress">) =>
  `${appName}${postalAddress ? `, ${postalAddress}` : ""} · Need help? `;

const PARAGRAPH_BREAK = "\n\n";
const LINE = "-".repeat(40);

export function layoutText(
  { appName, title, supportEmail, postalAddress, privateLink }: Omit<EmailLayoutProps, "preview">,
  body: string,
): string {
  return [
    title.toUpperCase(),
    body,
    LINE,
    privateLink && `Button not working? Open this link: ${privateLink}`,
    footerStart({ appName, postalAddress }) + supportEmail,
  ]
    .filter(Boolean)
    .join(PARAGRAPH_BREAK);
}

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
    <html dir="ltr" lang="en">
      <head>
        <meta httpEquiv="Content-Type" content="text/html; charset=UTF-8" />
        <meta name="x-apple-disable-message-reformatting" />
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <style>{emailCss(fontUrl)}</style>
      </head>
      <Page look={looks.body} preview={preview}>
        <Column look={looks.container}>
          {logoUrl ? (
            <img src={logoUrl} height={40} alt={appName} {...looks.logo} />
          ) : (
            <p {...looks.nameInPlaceOfLogo}>{appName}</p>
          )}
          <h1 {...looks.heading}>{title}</h1>
          {children}
          <hr {...looks.hr} />
          {privateLink && (
            <p {...looks.footer}>
              {"Button not working? Open this link: "}
              <Link href={privateLink} look={looks.footerLink}>
                {privateLink}
              </Link>
            </p>
          )}
          <p {...looks.footer}>
            {footerStart({ appName, postalAddress })}
            <Link href={`mailto:${supportEmail}`} look={looks.footerLink}>
              {supportEmail}
            </Link>
          </p>
        </Column>
      </Page>
    </html>
  );
}
