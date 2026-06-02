/**
 * Email change confirmation template for the GoTrue send-email hook.
 *
 * ADR-0080: Two-adapters parity. This Deno template is the hook-path equivalent
 * of apps/web/lib/email/templates/email-change.tsx (Node). When Fase 2 refactors
 * that Node template to use EmailLayout, this file MUST stay visually identical.
 *
 * GoTrue sends this template for `email_action_type = "email_change"`.
 * The hook receives BOTH the old email (user.email) and new email (new_email)
 * in the payload. B2 passes them as props.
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
} from "npm:@react-email/components@0.0.33";
import React from "npm:react@19";

import { styles } from "../../_shared/email-styles.ts";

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
      <Preview>Confirm your new email for {appName}</Preview>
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

          <Heading style={styles.heading}>Confirm email change</Heading>
          <Text style={styles.paragraph}>
            You requested to change your {appName} email address to {newEmail}. Click the button
            below to confirm.
          </Text>
          <Button href={actionUrl} style={styles.button}>
            Confirm new email
          </Button>
          <Text style={styles.paragraph}>
            If you did not request this change, you can safely ignore this email. Your email address
            will remain unchanged.
          </Text>
          <Hr style={styles.hr} />
          <Text style={styles.footer}>
            If the button does not work, copy and paste this URL into your browser:{" "}
            <Link href={actionUrl} style={styles.linkMuted}>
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

EmailChangeEmail.PreviewProps = {
  appName: "Pareto",
  actionUrl: "https://example.com/confirm?token_hash=abc123&type=email_change",
  newEmail: "newemail@example.com",
  logoUrl: undefined,
  supportEmail: "support@example.com",
} satisfies EmailChangeEmailProps;
