import type { Metadata } from "next";

import { CtaSection, FeatureShowcase, HeroMain } from "@/components/marketing";

const TITLE = "Pareto: start secure, ship quality, move fast";
const DESCRIPTION =
  "Next.js + Supabase boilerplate with auth, admin, observability, and the best practices serious apps need. Fork and start building today.";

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
