import type { Metadata } from "next";

import { MarketingPlaceholder } from "@/components/marketing/marketing-placeholder";

export const metadata: Metadata = {
  title: "Support",
  description: "Get help with Blueprint.",
  robots: { index: false, follow: false },
};

export default function SupportPage() {
  return (
    <MarketingPlaceholder
      title="Support"
      description="We're working on this page. Check back soon."
    />
  );
}
