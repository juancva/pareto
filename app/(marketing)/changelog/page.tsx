import type { Metadata } from "next";

import { MarketingPlaceholder } from "@/components/marketing/marketing-placeholder";

export const metadata: Metadata = {
  title: "Changelog",
  description: "Release notes for Blueprint.",
  robots: { index: false, follow: false },
};

export default function ChangelogPage() {
  return (
    <MarketingPlaceholder
      title="Changelog"
      description="We're working on this page. Check back soon."
    />
  );
}
