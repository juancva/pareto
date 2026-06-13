/**
 * Email change confirmation template for the GoTrue send-email hook.
 *
 * ADR-0080: Two-adapters parity. This Deno template MUST match
 * apps/web/lib/email/templates/email-change.tsx (Node) in copy and layout.
 *
 * GoTrue sends this template for `email_action_type = "email_change"`.
 * The hook receives BOTH the old email (user.email) and new email (new_email)
 * in the payload. B2 passes them as props.
 *
 * Security copy (L2-07): "This link expires in 24 hours. If you did not request
 * this change, please contact us immediately." — preserve exactly; do not weaken
 * to "you can safely ignore this email" (that phrasing hides urgency for account
 * takeover scenarios).
 */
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

// Pull semantic color constants directly so this file stays portable (no EmailLayout).
// Values mirror apps/web/lib/email/styles.ts per ADR-0080.
const COLOR_TEXT_SECONDARY = "#4a4a4a";
const COLOR_TEXT_MUTED = "#8c8c8c";
const FONT_SIZE_SMALL = "12px";

export type EmailChangeEmailProps = {
  /** Display name of the application (e.g. "Pareto"). */
  appName: string;
  /** The full pre-built email-change confirmation URL (token embedded by B2). */
  actionUrl: string;
  /** The new email address being confirmed. Shown in body copy. */
  newEmail: string;
  /** Optional absolute URL of the brand logo (PNG/SVG, ≥2× for retina, ≤40px display height). */
  logoUrl?: string;
  /** Support email shown in footer. */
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
          {/* Brand header: logo image when available, text wordmark as fallback.
              NEVER render <Img src=""> — an empty src causes broken-image icons
              in clients and is a common spam trigger. */}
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
          {/* New email shown as a standalone styled block, matching the Node template. */}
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
          {/*
           * Anti-enumeration copy (L2-07): preserve exactly.
           * Do not confirm whether an account exists with this email.
           * Expiry + contact-us are both required; "safely ignore" is NOT sufficient.
           */}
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
          {/* F1: COLOR_TEXT_SECONDARY (≥4.5:1) for the fallback URL — it carries the auth
              token and must be readable if the CTA button fails. */}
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
