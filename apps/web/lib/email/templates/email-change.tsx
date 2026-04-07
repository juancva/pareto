/**
 * Email change confirmation template sent when a user updates their email address.
 * Sent to the NEW email address with a confirmation link.
 */
import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Text,
} from "@react-email/components";

export type EmailChangeProps = {
  appName: string;
  confirmUrl: string;
  newEmail: string;
  supportEmail?: string;
};

const main: React.CSSProperties = {
  backgroundColor: "#f6f9fc",
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Ubuntu, sans-serif',
};

const container: React.CSSProperties = {
  backgroundColor: "#ffffff",
  margin: "0 auto",
  padding: "40px 24px",
  borderRadius: "8px",
  maxWidth: "600px",
};

const heading: React.CSSProperties = {
  fontSize: "24px",
  fontWeight: "bold" as const,
  color: "#1a1a1a",
  margin: "0 0 16px",
};

const paragraph: React.CSSProperties = {
  fontSize: "16px",
  lineHeight: "26px",
  color: "#4a4a4a",
  margin: "0 0 16px",
};

const button: React.CSSProperties = {
  backgroundColor: "#171717",
  borderRadius: "6px",
  color: "#ffffff",
  fontSize: "16px",
  fontWeight: "bold" as const,
  textDecoration: "none",
  textAlign: "center" as const,
  display: "block",
  padding: "12px 24px",
  boxSizing: "border-box" as const,
};

const code: React.CSSProperties = {
  backgroundColor: "#f4f4f4",
  borderRadius: "4px",
  padding: "2px 6px",
  fontFamily: "monospace",
  fontSize: "14px",
};

const hr: React.CSSProperties = {
  borderColor: "#e6e6e6",
  margin: "24px 0",
};

const footer: React.CSSProperties = {
  fontSize: "12px",
  lineHeight: "20px",
  color: "#8c8c8c",
  margin: "0",
};

export function EmailChangeEmail({
  appName,
  confirmUrl,
  newEmail,
  supportEmail,
}: EmailChangeProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>Confirm your new email for {appName}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={heading}>Confirm Email Change</Heading>
          <Text style={paragraph}>
            You requested to change your {appName} email address to{" "}
            <span style={code}>{newEmail}</span>. Click the button below to confirm.
          </Text>
          <Button href={confirmUrl} style={button}>
            Confirm New Email
          </Button>
          <Text style={paragraph}>
            If you did not request this change, you can safely ignore this email and your email
            address will remain unchanged.
          </Text>
          <Hr style={hr} />
          <Text style={footer}>
            If the button does not work, copy and paste this URL into your browser:{" "}
            <Link href={confirmUrl} style={{ color: "#8c8c8c" }}>
              {confirmUrl}
            </Link>
            {supportEmail ? (
              <>
                {" "}
                Need help? <Link href={`mailto:${supportEmail}`}>{supportEmail}</Link>
              </>
            ) : null}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

EmailChangeEmail.PreviewProps = {
  appName: "Blueprint",
  confirmUrl: "https://example.com/confirm?token=abc123",
  newEmail: "newemail@example.com",
  supportEmail: "support@example.com",
} satisfies EmailChangeProps;
