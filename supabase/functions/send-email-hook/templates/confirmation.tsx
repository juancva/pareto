/**
 * Confirmation / signup email template for the GoTrue send-email hook.
 *
 * ADR-0080: Two-adapters parity. This Deno template is the hook-path equivalent
 * of the Node GoTrue baked-HTML confirmation template. When Fase 2 creates
 * apps/web/lib/email/components/EmailLayout.tsx and a confirmation template,
 * this file MUST stay visually identical to that Node version.
 *
 * Key differences from the GoTrue SMTP baked-HTML path:
 *   - actionUrl is the REAL pre-built URL passed by B2 (not a GoTrue {{ .ConfirmationURL }} placeholder).
 *   - No {{ .Token }} / {{ .TokenHash }} placeholders — the hook builds the URL itself.
 *   - logoUrl is an OPTIONAL prop; when absent, a text wordmark is shown instead of an image.
 *     Never render <Img src=""> — that breaks in most clients and causes spam flags.
 */
// react-email version pinned to 0.0.33 (not ^1.0.10 like the Node templates).
// 1.0.10 accesses process.env at import time, which fails in the Deno edge sandbox.
// Visual output is equivalent for all components this project uses.
// Upgrade when react-email ships a Deno-safe version. See ADR-0126 §Known version gap.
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
} from "npm:@react-email/components@0.0.33";
import React from "npm:react@19";

import { styles } from "../../_shared/email-styles.ts";

// F1: COLOR_TEXT_SECONDARY (~9:1 contrast) for the fallback action URL.
// The URL carries the auth token — must be readable if CTA button fails.
// Support-email links remain COLOR_TEXT_MUTED (truly supplementary).
const COLOR_TEXT_SECONDARY = "#4a4a4a";

export type ConfirmationEmailProps = {
  /** Display name of the application (e.g. "Pareto"). */
  appName: string;
  /** The full pre-built confirmation URL (token embedded by B2). */
  actionUrl: string;
  /** Optional absolute URL of the brand logo (PNG/SVG, ≥2× for retina, ≤40px display height). */
  logoUrl?: string;
  /** Support email shown in footer. */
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
