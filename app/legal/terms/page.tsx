import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms of Service for using this application.",
  alternates: {
    canonical: "/legal/terms",
  },
};

export default function TermsOfServicePage() {
  return (
    <>
      <h1>Terms of Service</h1>
      <p className="text-muted-foreground text-sm">Last updated: January 1, 2026</p>
      <p>
        This is a placeholder for your Terms of Service. Replace this content with your actual
        terms, reviewed by legal counsel, when you fork this template for a new project.
      </p>

      <h2>1. Acceptance of Terms</h2>
      <p>
        By accessing or using this application, you agree to be bound by these Terms of Service and
        all applicable laws and regulations. If you do not agree with any part of these terms, you
        must not use the service.
      </p>

      <h2>2. Use of Service</h2>
      <p>
        You agree to use the service only for lawful purposes and in accordance with these terms.
        You must not use the service in any way that could damage, disable, or impair the service,
        or interfere with any other party&apos;s use of the service.
      </p>

      <h2>3. User Accounts</h2>
      <p>
        You are responsible for maintaining the confidentiality of your account credentials and for
        all activities that occur under your account. You must notify us immediately of any
        unauthorized use of your account. We reserve the right to suspend or terminate accounts that
        violate these terms.
      </p>

      <h2>4. Intellectual Property</h2>
      <p>
        The service and its original content, features, and functionality are owned by the service
        operator and are protected by applicable intellectual property laws. You retain ownership of
        any content you submit to the service, but grant us a license to use, display, and
        distribute that content as necessary to operate the service.
      </p>

      <h2>5. Limitation of Liability</h2>
      <p>
        To the maximum extent permitted by law, the service operator shall not be liable for any
        indirect, incidental, special, consequential, or punitive damages, or any loss of profits or
        revenues, whether incurred directly or indirectly, arising from your use of the service.
      </p>

      <h2>6. Disclaimer of Warranties</h2>
      <p>
        The service is provided on an &quot;as is&quot; and &quot;as available&quot; basis, without
        warranties of any kind, either express or implied, including but not limited to implied
        warranties of merchantability, fitness for a particular purpose, and non-infringement.
      </p>

      <h2>7. Changes to Terms</h2>
      <p>
        We reserve the right to modify these terms at any time. We will provide notice of material
        changes by updating the &quot;Last updated&quot; date at the top of this page. Continued use
        of the service after changes constitutes acceptance of the new terms.
      </p>

      <h2>8. Governing Law</h2>
      <p>
        These terms shall be governed by and construed in accordance with the laws of{" "}
        <span className="text-muted-foreground">[Your Jurisdiction]</span>, without regard to its
        conflict of law provisions. Replace this placeholder with your applicable jurisdiction.
      </p>

      <h2>9. Contact Us</h2>
      <p>
        If you have questions about these Terms of Service, please contact us at:{" "}
        <span className="text-muted-foreground">[your-email@example.com]</span>. Replace this
        placeholder with your actual contact information.
      </p>
    </>
  );
}
