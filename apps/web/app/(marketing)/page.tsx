import type { Metadata } from "next";

import { HeroMain } from "@/components/marketing";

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
  return <HeroMain />;
}
