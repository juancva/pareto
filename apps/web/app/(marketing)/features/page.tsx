import type { Metadata } from "next";

import { CtaSection, FeatureCompare, FeatureGrid, FeatureShowcase } from "@/components/marketing";

export const metadata: Metadata = {
  title: "Features",
  description:
    "Everything you need to ship a production-ready Next.js + Supabase app: auth, RLS, admin, observability, design system, and logging wired in from day one. Best practices baked in, not bolted on.",
  robots: { index: false, follow: false },
};

export default function FeaturesPage() {
  return (
    <>
      <FeatureGrid />
      <FeatureShowcase />
      <FeatureCompare />
      <CtaSection
        heading="Fork Pareto and ship your idea"
        description="A production-ready Next.js + Supabase base where best practices are baked in, not bolted on. Fork it, customize it, and ship without gluing auth and admin from scratch."
      />
    </>
  );
}
