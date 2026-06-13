/**
 * Password reset (recovery) email template for the GoTrue send-email hook.
 *
 * ADR-0080: Two-adapters parity. This Deno template is the hook-path equivalent
 * of apps/web/lib/email/templates/password-reset.tsx (Node). When Fase 2 refactors
 * that Node template to use EmailLayout, this file MUST stay visually identical.
 *
 * Key differences from the GoTrue SMTP baked-HTML path:
 *   - actionUrl is the REAL pre-built URL passed by B2 (not a GoTrue {{ .ConfirmationURL }} placeholder).
 *   - logoUrl is an OPTIONAL prop; when absent, a text wordmark is shown instead of an image.
 *     Never render <Img src=""> — that breaks in most clients and causes spam flags.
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

// F1: COLOR_TEXT_SECONDARY (~9:1 contrast) for the fallback action URL.
// The URL carries the auth token — must be readable if CTA button fails.
// Support-email links remain COLOR_TEXT_MUTED (truly supplementary).
const COLOR_TEXT_SECONDARY = "#4a4a4a";

export type PasswordResetEmailProps = {
  /** Display name of the application (e.g. "Pareto"). */
  appName: string;
  /** The full pre-built password-reset URL (token embedded by B2). */
  actionUrl: string;
  /** Token expiry in minutes (shown in body copy). Default: 60. */
  expiresInMinutes?: number;
  /** Optional absolute URL of the brand logo (PNG/SVG, ≥2× for retina, ≤40px display height). */
  logoUrl?: string;
  /** Support email shown in footer. */
  supportEmail?: string;
};

export default function PasswordResetEmail({
  appName,
  actionUrl,
  expiresInMinutes = 60,
  logoUrl,
  supportEmail,
}: PasswordResetEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>Reset your {appName} password</Preview>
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

          <Heading style={styles.heading}>Reset your password</Heading>
          <Text style={styles.paragraph}>
            We received a request to reset your {appName} password. Click the button below to choose
            a new one.
          </Text>
          <Button href={actionUrl} style={styles.button}>
            Reset password
          </Button>
          <Text style={styles.paragraph}>
            This link expires in {expiresInMinutes} minutes. If you did not request a password
            reset, you can safely ignore this email.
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

PasswordResetEmail.PreviewProps = {
  appName: "Pareto",
  actionUrl: "https://example.com/confirm?token_hash=abc123&type=recovery",
  expiresInMinutes: 60,
  logoUrl: undefined,
  supportEmail: "support@example.com",
} satisfies PasswordResetEmailProps;
