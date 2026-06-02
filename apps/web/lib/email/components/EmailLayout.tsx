/**
 * EmailLayout: single structural wrapper for every Pareto transactional email.
 *
 * Design intent (Matte pattern): a rounded white card centred on a neutral background,
 * text-first header that degrades gracefully when images are blocked, and an optional
 * hero slot for templates that want brand imagery.
 *
 * Dark-mode posture: force light in Apple Mail / iOS Mail via color-scheme meta tags.
 * Values from styles.ts remain legible under automatic inversion (acceptable dark).
 *
 * Standard: agent-os/standards/frontend/transactional-email-templates.md
 */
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
  /** Brand name. Rendered as header wordmark when logoUrl is absent. */
  appName: string;
  /** Hosted logo URL. Renders a max-height 40px image in the header if provided. */
  logoUrl?: string;
  /** Support address shown as a mailto link in the footer. */
  supportEmail?: string;
  /** Physical address for CAN-SPAM compliance. */
  postalAddress?: string;
  /**
   * Inbox preview pane text. Keep unique per template: different from the H1.
   * The whitespace trick fills the snippet so body copy does not bleed in.
   */
  previewText?: string;
  /** Optional hero slot rendered between header and content. Default: nothing. */
  hero?: ReactNode;
  /** Main email content. */
  children: ReactNode;
};

// ── Design tokens (all values from SSoT: apps/web/lib/email/styles.ts) ────────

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

/**
 * Zero-width spaces fill the inbox preview snippet so body copy never bleeds
 * into the preview pane when previewText is short.
 */
const PREVIEW_SPACER = "​".repeat(150);

// ── Component ─────────────────────────────────────────────────────────────────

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
        {/* Dark-mode posture per frontend/transactional-email-templates: declare light+dark
            so clients render predictably; tokens stay legible under auto-inversion. */}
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
          {/* Header: logo image (if provided) or wordmark text fallback */}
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

          {/* Footer: brand, support link, postal address, boilerplate */}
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
