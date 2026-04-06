import type { Metadata } from "next";

import { Hero10 } from "@/components/marketing/hero10";

export const metadata: Metadata = {
  openGraph: {
    title: "Blueprint",
    description: "Pareto boilerplate for Next.js + Supabase apps.",
    type: "website",
  },
};

export default function Home() {
  return <Hero10 />;
}
