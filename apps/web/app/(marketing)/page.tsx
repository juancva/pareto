import type { Metadata } from "next";

import { CtaSection } from "@/components/marketing/cta-section";
import { FeatureShowcase } from "@/components/marketing/feature-showcase";
import { Hero } from "@/components/marketing/hero";

const TITLE = "Pareto: start secure, ship quality, move fast";
const DESCRIPTION =
  "Next.js + Supabase boilerplate with auth, admin, observability, and the best practices serious apps need. Fork and start building today.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    url: "/",
  },
};

export default function Home() {
  return (
    <>
      <Hero />
      <FeatureShowcase />
      <CtaSection />
    </>
  );
}
