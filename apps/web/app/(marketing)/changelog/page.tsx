import type { Metadata } from "next";

import { ChangelogSection } from "@/components/marketing";

export const metadata: Metadata = {
  title: "Changelog",
  description: "Release notes for Blueprint. See what shipped in each version.",
  robots: { index: false, follow: false },
};

export default function ChangelogPage() {
  return <ChangelogSection />;
}
