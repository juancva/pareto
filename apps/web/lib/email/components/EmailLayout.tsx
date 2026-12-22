import type { CSSProperties, ReactNode } from "react";
import {
  Body,
  Container,
  Head,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";

import {
  BORDER_RADIUS_CARD,
  COLOR_BACKGROUND,
  COLOR_CONTAINER,
  COLOR_TEXT_MUTED,
  COLOR_TEXT_PRIMARY,
  CONTAINER_MAX_WIDTH,
  CONTAINER_PADDING,
  FONT_FAMILY,
  FONT_SIZE_SMALL,
} from "@/lib/email/styles";

export type EmailLayoutProps = {
  appName: string;
  logoUrl?: string;
  supportEmail?: string;
  postalAddress?: string;
  previewText?: string;
  hero?: ReactNode;
  children: ReactNode;
};

const bodyStyle: CSSProperties = {
  backgroundColor: COLOR_BACKGROUND,
  fontFamily: FONT_FAMILY,
  margin: "0",
  padding: "32px 0",
};

const containerStyle: CSSProperties = {
  backgroundColor: COLOR_CONTAINER,
  borderRadius: BORDER_RADIUS_CARD,
  maxWidth: CONTAINER_MAX_WIDTH,
  margin: "0 auto",
  padding: CONTAINER_PADDING,
};

const wordmarkStyle: CSSProperties = {
  fontSize: "20px",
  fontWeight: "bold",
  color: COLOR_TEXT_PRIMARY,
  margin: "0 0 24px",
};

const footerTextStyle: CSSProperties = {
  fontSize: FONT_SIZE_SMALL,
  lineHeight: "20px",
  color: COLOR_TEXT_MUTED,
  margin: "0",
};

const footerLinkStyle: CSSProperties = {
  color: COLOR_TEXT_MUTED,
  textDecoration: "underline",
};

const PREVIEW_SPACER = "​".repeat(150);

export function EmailLayout({
  appName,
  logoUrl,
  supportEmail,
  postalAddress,
  previewText,
  hero,
  children,
}: EmailLayoutProps) {
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
      </Head>

      {previewText ? (
        <Preview>
          {previewText}
          {PREVIEW_SPACER}
        </Preview>
      ) : null}

      <Body style={bodyStyle}>
        <Container style={containerStyle}>
          <Section>
            {logoUrl ? (
              <Img
                src={logoUrl}
                height={40}
                alt={appName}
                style={{ display: "block", marginBottom: "24px" }}
              />
            ) : (
              <Text style={wordmarkStyle}>{appName}</Text>
            )}
          </Section>

          {hero ? <Section>{hero}</Section> : null}

          <Section>{children}</Section>

          <Section>
            <Text style={footerTextStyle}>
              {appName}
              {supportEmail ? (
                <>
                  {" · "}
                  <Link href={`mailto:${supportEmail}`} style={footerLinkStyle}>
                    {supportEmail}
                  </Link>
                </>
              ) : null}
              {postalAddress ? (
                <>
                  {" · "}
                  {postalAddress}
                </>
              ) : null}
            </Text>
            <Text style={{ ...footerTextStyle, marginTop: "8px" }}>
              If you did not request this, you can safely ignore this email.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}
