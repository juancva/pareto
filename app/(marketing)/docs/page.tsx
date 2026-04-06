import type { Metadata } from "next";

import { MarketingPlaceholder } from "@/components/marketing/marketing-placeholder";

export const metadata: Metadata = {
  title: "Docs",
  description: "Documentation for Blueprint.",
  robots: { index: false, follow: false },
};

export default function DocsPage() {
  return (
    <MarketingPlaceholder title="Docs" description="We're working on this page. Check back soon." />
  );
}
