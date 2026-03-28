import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How we collect, use, and protect your data.",
};

export default function PrivacyPolicyPage() {
  return (
    <>
      <h1>Privacy Policy</h1>
      <p className="text-muted-foreground text-sm">Last updated: January 1, 2026</p>
      <p>
        This is a placeholder for your Privacy Policy. Replace this content with your actual privacy
        policy when you fork this template for a new project.
      </p>
      <h2>1. Information We Collect</h2>
      <p>
        We collect information you provide directly, such as your email address and account details,
        as well as usage data to improve the service.
      </p>
      <h2>2. How We Use Your Information</h2>
      <p>
        Your information is used to provide and maintain the service, send notifications, and
        improve the user experience.
      </p>
      <h2>3. Data Retention</h2>
      <p>
        We retain your data for as long as your account is active or as needed to provide the
        service and comply with legal obligations.
      </p>
    </>
  );
}
