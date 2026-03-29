/**
 * Welcome email template sent after user signup.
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

export type WelcomeEmailProps = {
  appName: string;
  userName?: string;
  dashboardUrl: string;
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

export function WelcomeEmail({ appName, userName, dashboardUrl, supportEmail }: WelcomeEmailProps) {
  const greeting = userName ? `Hi ${userName},` : "Hi there,";

  return (
    <Html lang="en">
      <Head />
      <Preview>Welcome to {appName}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={heading}>Welcome to {appName}</Heading>
          <Text style={paragraph}>{greeting}</Text>
          <Text style={paragraph}>Thanks for signing up! Your account is ready to go.</Text>
          <Button href={dashboardUrl} style={button}>
            Go to Dashboard
          </Button>
          <Hr style={hr} />
          <Text style={footer}>
            If you did not create this account, you can safely ignore this email.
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

WelcomeEmail.PreviewProps = {
  appName: "Blueprint",
  userName: "Jane",
  dashboardUrl: "https://example.com/protected",
  supportEmail: "support@example.com",
} satisfies WelcomeEmailProps;
