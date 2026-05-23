import type { Metadata } from "next";

import { CtaSection, FeatureShowcase, HeroMain } from "@/components/marketing";

const TITLE = "Pareto: start secure, ship quality, move fast";
const DESCRIPTION =
  "Next.js + Supabase boilerplate with best practices baked in, not bolted on. Auth, admin, observability, and the 20% of scaffolding that covers most of what serious apps need.";

export const metadata: Metadata = {
  title: TITLE,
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
      <HeroMain />
      <FeatureShowcase />
      <CtaSection
        heading="Fork Pareto and ship your idea"
        description="A production-ready Next.js + Supabase base where best practices are baked in, not bolted on. Fork it, customize it, and ship without gluing auth and admin from scratch."
        buttons={[
          {
            text: "View on GitHub",
            href: "https://github.com/juancva/pareto",
            variant: "default",
          },
          {
            text: "Read the docs",
            href: "/legal/terms",
            variant: "outline",
          },
        ]}
      />
    </>
  );
}
