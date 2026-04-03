import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "How we collect, use, and protect your data.",
  alternates: {
    canonical: "/legal/privacy",
  },
};

export default function PrivacyPolicyPage() {
  return (
    <>
      <h1>Privacy policy</h1>
      <p className="text-muted-foreground text-sm">Last updated: January 1, 2026</p>
      <p>
        This is a placeholder privacy policy for your application. Replace this content with your
        actual privacy policy, reviewed by legal counsel, when you fork this template for a new
        project.
      </p>

      <h2>1. Information we collect</h2>
      <p>
        We collect information you provide directly, such as your name, email address, and account
        details when you register or update your profile. We also collect usage data automatically,
        including pages visited, features used, device information, and IP address, to improve the
        service.
      </p>

      <h2>2. How we use your information</h2>
      <p>
        Your information is used to provide and maintain the service, authenticate your identity,
        send transactional notifications (such as password resets), and improve the user experience.
        We do not sell your personal data to third parties.
      </p>

      <h2>3. Cookies and analytics</h2>
      <p>
        This application may use cookies and similar technologies for authentication, preferences,
        and analytics. Analytics cookies are only activated with your consent via the cookie banner.
        You can change your cookie preferences at any time by clearing your browser&apos;s site data
        for this domain, which will prompt the consent banner to reappear on your next visit.
      </p>

      <h2>4. Data retention</h2>
      <p>
        We retain your data for as long as your account is active or as needed to provide the
        service. When you delete your account, we remove your personal data within 30 days, except
        where retention is required to comply with legal obligations or resolve disputes.
      </p>

      <h2>5. Third-party services</h2>
      <p>
        This application may integrate with third-party services for functionality such as payment
        processing, email delivery, and analytics. These services have their own privacy policies,
        and we encourage you to review them. We share only the minimum data necessary for each
        integration to function.
      </p>

      <h2>6. Your rights</h2>
      <p>
        Depending on your location, you may have the following rights regarding your personal data:
      </p>
      <p>
        Under the GDPR (European Economic Area): the right to access, rectify, erase, restrict
        processing, data portability, and object to processing of your personal data.
      </p>
      <p>
        Under the CCPA (California): the right to know what personal information is collected, the
        right to delete your personal information, and the right to opt out of the sale of personal
        information.
      </p>
      <p>
        To exercise any of these rights, contact us using the information in the Contact us section
        below. We will respond to your request within the timeframe required by applicable law.
      </p>

      <h2>7. Contact us</h2>
      <p>
        If you have questions about this privacy policy or wish to exercise your data rights, please
        contact us at: <span className="text-muted-foreground">[your-email@example.com]</span>.
        Replace this placeholder with your actual contact information.
      </p>
    </>
  );
}
