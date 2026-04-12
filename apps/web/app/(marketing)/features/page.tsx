import type { Metadata } from "next";
import dynamic from "next/dynamic";

import { CtaSection, FeatureCompare, FeatureShowcase } from "@/components/marketing";

const FeatureGrid = dynamic(
  () => import("@/components/marketing/feature250").then((mod) => ({ default: mod.Feature250 })),
  { ssr: false },
);

export const metadata: Metadata = {
  title: "Features",
  description:
    "Everything you need to ship a production-ready Next.js + Supabase app: auth, RLS, admin, observability, design system, and logging wired in from day one.",
  robots: { index: false, follow: false },
};

export default function FeaturesPage() {
  return (
    <>
      <FeatureGrid />
      <FeatureShowcase />
      <FeatureCompare />
      <CtaSection
        heading="Fork Blueprint and ship your idea"
        description="A production-ready Next.js + Supabase boilerplate. Fork it, customize it, and launch your next project without starting from scratch."
      />
    </>
  );
}
