import type { Metadata } from "next";

import { Changelog5 } from "@/components/marketing/changelog5";

export const metadata: Metadata = {
  title: "Changelog",
  description: "Release notes for Blueprint. See what shipped in each version.",
  robots: { index: false, follow: false },
};

export default function ChangelogPage() {
  return <Changelog5 />;
}
