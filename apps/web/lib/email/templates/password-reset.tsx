/**
 * GoTrue auth email source: recovery (password-reset) template.
 *
 * Build-time source for build-auth-templates.sh (Estrategia A -- render-based).
 * render() is called with confirmUrl="{{ .ConfirmationURL }}" so GoTrue's
 * Go template variable is preserved verbatim in the baked href.
 *
 * Token source: @/lib/email/styles -- no inline hex or pixel values allowed.
 * Tracked in git; the baked supabase/templates/recovery.html is gitignored.
 *
 * Invariant: {{ .ConfirmationURL }} MUST appear in the href as-is.
 * Never URL-encode it or route it through Resend click-tracking.
 */
import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";

import {
  BORDER_RADIUS_BUTTON,
  BORDER_RADIUS_CARD,
  COLOR_BACKGROUND,
  COLOR_BORDER,
  COLOR_BUTTON_BG,
  COLOR_BUTTON_TEXT,
  COLOR_CONTAINER,
  COLOR_TEXT_MUTED,
  COLOR_TEXT_PRIMARY,
  COLOR_TEXT_SECONDARY,
  CONTAINER_MAX_WIDTH,
  CONTAINER_PADDING,
  FONT_FAMILY,
  FONT_SIZE_BASE,
  FONT_SIZE_SMALL,
} from "@/lib/email/styles";

export type PasswordResetEmailProps = {
  /** Brand name shown in copy and preview text. */
  appName: string;
  /**
   * CTA href. In production build-auth-templates.sh passes the literal string
   * "{{ .ConfirmationURL }}" here so GoTrue injects the real link at send time.
   * In preview / tests, pass a real URL.
   */
  confirmUrl: string;
  supportEmail?: string;
};

export function PasswordResetEmail({ appName, confirmUrl, supportEmail }: PasswordResetEmailProps) {
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
      </Head>
      <Preview>We received a password reset request for your {appName} account.</Preview>
      <Body
        style={{
          margin: 0,
          padding: 0,
          backgroundColor: COLOR_BACKGROUND,
          fontFamily: FONT_FAMILY,
        }}
      >
        {/* Outer centering wrapper */}
        <table
          role="presentation"
          cellPadding={0}
          cellSpacing={0}
          border={0}
          width="100%"
          style={{ backgroundColor: COLOR_BACKGROUND }}
        >
          <tbody>
            <tr>
              <td align="center" style={{ padding: "40px 16px" }}>
                <Container
                  style={{
                    maxWidth: CONTAINER_MAX_WIDTH,
                    width: "100%",
                    backgroundColor: COLOR_CONTAINER,
                    borderRadius: BORDER_RADIUS_CARD,
                  }}
                >
                  <Section style={{ padding: CONTAINER_PADDING }}>
                    {/* Wordmark header: replicates wordmarkStyle from EmailLayout */}
                    <Text
                      style={{
                        fontSize: "20px",
                        fontWeight: "bold",
                        color: COLOR_TEXT_PRIMARY,
                        margin: "0 0 24px",
                      }}
                    >
                      {appName}
                    </Text>

                    <Heading
                      as="h1"
                      style={{
                        margin: "0 0 16px",
                        fontSize: "24px",
                        fontWeight: "bold",
                        color: COLOR_TEXT_PRIMARY,
                        lineHeight: "1.3",
                      }}
                    >
                      Reset your password
                    </Heading>

                    <Text
                      style={{
                        margin: "0 0 16px",
                        fontSize: FONT_SIZE_BASE,
                        lineHeight: "26px",
                        color: COLOR_TEXT_SECONDARY,
                      }}
                    >
                      We received a request to reset your {appName} account password. Click the
                      button below to choose a new password.
                    </Text>

                    <Text
                      style={{
                        margin: "0 0 24px",
                        fontSize: FONT_SIZE_BASE,
                        lineHeight: "26px",
                        color: COLOR_TEXT_SECONDARY,
                      }}
                    >
                      {/*
                       * Anti-enumeration copy (L2-07): preserve exactly.
                       * The phrase "If you did not request a password reset"
                       * must not be made more specific (e.g., mentioning
                       * whether an account exists) to prevent user enumeration.
                       */}
                      This link expires in 1 hour. If you did not request a password reset, you can
                      safely ignore this email. Your password will not change.
                    </Text>

                    {/*
                     * CTA: raw <a> in a table cell for Outlook/Gmail/Apple Mail parity.
                     * confirmUrl is NEVER URL-encoded (invariant above).
                     */}
                    <table role="presentation" cellPadding={0} cellSpacing={0} border={0}>
                      <tbody>
                        <tr>
                          <td
                            style={{
                              borderRadius: BORDER_RADIUS_BUTTON,
                              backgroundColor: COLOR_BUTTON_BG,
                            }}
                          >
                            <a
                              href={confirmUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                display: "inline-block",
                                padding: "12px 24px",
                                fontSize: FONT_SIZE_BASE,
                                fontWeight: "bold",
                                color: COLOR_BUTTON_TEXT,
                                textDecoration: "none",
                                borderRadius: BORDER_RADIUS_BUTTON,
                                backgroundColor: COLOR_BUTTON_BG,
                              }}
                            >
                              Reset password
                            </a>
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    <Hr style={{ borderColor: COLOR_BORDER, margin: "24px 0" }} />

                    <Text
                      style={{
                        margin: 0,
                        fontSize: FONT_SIZE_SMALL,
                        lineHeight: "20px",
                        color: COLOR_TEXT_MUTED,
                      }}
                    >
                      If the button above does not work, copy and paste this URL into your browser:
                      <br />
                      <Link
                        href={confirmUrl}
                        style={{
                          color: COLOR_TEXT_MUTED,
                          wordBreak: "break-all",
                        }}
                      >
                        {confirmUrl}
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
                  </Section>
                </Container>
              </td>
            </tr>
          </tbody>
        </table>
      </Body>
    </Html>
  );
}

PasswordResetEmail.PreviewProps = {
  appName: "Acme",
  confirmUrl: "https://example.com/update-password?token=abc123",
  supportEmail: "support@example.com",
} satisfies PasswordResetEmailProps;
