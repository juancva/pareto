import type { Metadata } from "next";

import { CtaSection } from "@/components/marketing/cta-section";
import { FeatureShowcase } from "@/components/marketing/feature-showcase";
import { Hero } from "@/components/marketing/hero";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  return (
    <>
      <Hero />
      <FeatureShowcase />
      <CtaSection />
    </>
  );
}
