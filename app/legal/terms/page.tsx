import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms of Service for using this application.",
};

export default function TermsOfServicePage() {
  return (
    <>
      <h1>Terms of Service</h1>
      <p className="text-muted-foreground text-sm">Last updated: January 1, 2026</p>
      <p>
        This is a placeholder for your Terms of Service. Replace this content with your actual terms
        when you fork this template for a new project.
      </p>
      <h2>1. Acceptance of Terms</h2>
      <p>
        By accessing or using this application, you agree to be bound by these Terms of Service and
        all applicable laws and regulations.
      </p>
      <h2>2. Use of Service</h2>
      <p>
        You are responsible for maintaining the confidentiality of your account credentials and for
        all activities that occur under your account.
      </p>
      <h2>3. Changes to Terms</h2>
      <p>
        We reserve the right to modify these terms at any time. Continued use of the service after
        changes constitutes acceptance of the new terms.
      </p>
    </>
  );
}
