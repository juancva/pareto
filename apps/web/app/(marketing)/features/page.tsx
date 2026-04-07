import type { Metadata } from "next";

import { Cta11 } from "@/components/marketing/cta11";
import { Feature158 } from "@/components/marketing/feature158";
import { Feature190 } from "@/components/marketing/feature190";
import { Feature250 } from "@/components/marketing/feature250";

export const metadata: Metadata = {
  title: "Features",
  description:
    "Everything you need to ship a production-ready Next.js + Supabase app: auth, RLS, admin, observability, design system, and logging wired in from day one.",
  robots: { index: false, follow: false },
};

export default function FeaturesPage() {
  return (
    <>
      <Feature250 />
      <Feature190 />
      <Feature158 />
      <Cta11
        heading="Fork Blueprint and ship your idea"
        description="A production-ready Next.js + Supabase boilerplate. Fork it, customize it, and launch your next project without starting from scratch."
        buttons={[
          {
            text: "Fork on GitHub",
            href: "https://github.com/your-org/blueprint",
            variant: "default",
          },
          { text: "Read the docs", href: "/docs", variant: "outline" },
        ]}
      />
    </>
  );
}
