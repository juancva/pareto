/**
 * GoTrue auth email source: magic_link template.
 *
 * Build-time source for build-auth-templates.sh (Estrategia A -- render-based).
 * render() is called with magicUrl="{{ .ConfirmationURL }}" so GoTrue's
 * Go template variable is preserved verbatim in the baked href.
 *
 * Token source: @/lib/email/styles -- no inline hex or pixel values allowed.
 * Tracked in git; the baked supabase/templates/magic_link.html is gitignored.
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

export type MagicLinkEmailProps = {
  /** Brand name shown in copy and preview text. */
  appName: string;
  /**
   * Sign-in href. In production build-auth-templates.sh passes the literal
   * string "{{ .ConfirmationURL }}" here so GoTrue injects the real link.
   * In preview / tests, pass a real URL.
   */
  magicUrl: string;
  supportEmail?: string;
};

export function MagicLinkEmail({ appName, magicUrl, supportEmail }: MagicLinkEmailProps) {
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
      </Head>
      <Preview>Click below to sign in to {appName}. Valid for 1 hour, one-time use.</Preview>
      <Body
        style={{
          margin: 0,
          padding: 0,
          backgroundColor: COLOR_BACKGROUND,
          fontFamily: FONT_FAMILY,
        }}
      >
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
                      Your sign-in link
                    </Heading>

                    <Text
                      style={{
                        margin: "0 0 16px",
                        fontSize: FONT_SIZE_BASE,
                        lineHeight: "26px",
                        color: COLOR_TEXT_SECONDARY,
                      }}
                    >
                      Click the button below to sign in to {appName}. This link is valid for 1 hour
                      and can only be used once.
                    </Text>

                    <Text
                      style={{
                        margin: "0 0 24px",
                        fontSize: FONT_SIZE_BASE,
                        lineHeight: "26px",
                        color: COLOR_TEXT_SECONDARY,
                      }}
                    >
                      If you did not request this link, you can safely ignore this email.
                    </Text>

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
                              href={magicUrl}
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
                              Sign in to {appName}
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
                        href={magicUrl}
                        style={{
                          color: COLOR_TEXT_MUTED,
                          wordBreak: "break-all",
                        }}
                      >
                        {magicUrl}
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

MagicLinkEmail.PreviewProps = {
  appName: "Acme",
  magicUrl: "https://example.com/auth/confirm?token=abc123",
  supportEmail: "support@example.com",
} satisfies MagicLinkEmailProps;
