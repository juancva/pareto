import type { Metadata } from "next";

import { Hero10 } from "@/components/marketing/hero10";

const TITLE = "Blueprint: ship your SaaS faster";
const DESCRIPTION =
  "Pareto boilerplate for Next.js + Supabase apps. Auth, admin, payments, and the 20% of scaffolding that covers 80% of what you need.";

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
  return <Hero10 />;
}
