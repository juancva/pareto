/**
 * Password reset email template with a time-limited action link.
 * Generic branding via props so each fork can customize.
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

export type PasswordResetEmailProps = {
  appName: string;
  resetUrl: string;
  expiresInMinutes?: number;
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

export function PasswordResetEmail({
  appName,
  resetUrl,
  expiresInMinutes = 60,
  supportEmail,
}: PasswordResetEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>Reset your {appName} password</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={heading}>Reset Your Password</Heading>
          <Text style={paragraph}>
            We received a request to reset your {appName} password. Click the button below to choose
            a new one.
          </Text>
          <Button href={resetUrl} style={button}>
            Reset password
          </Button>
          <Text style={paragraph}>
            This link expires in {expiresInMinutes} minutes. If you did not request a password
            reset, you can safely ignore this email.
          </Text>
          <Hr style={hr} />
          <Text style={footer}>
            If the button does not work, copy and paste this URL into your browser:{" "}
            <Link href={resetUrl} style={{ color: "#8c8c8c" }}>
              {resetUrl}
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

PasswordResetEmail.PreviewProps = {
  appName: "Blueprint",
  resetUrl: "https://example.com/update-password?token=abc123",
  expiresInMinutes: 60,
  supportEmail: "support@example.com",
} satisfies PasswordResetEmailProps;
