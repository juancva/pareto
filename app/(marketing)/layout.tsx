import { Suspense } from "react";

import { AuthButton } from "@/components/auth-button";
import { Footer7 } from "@/components/marketing/footer7";
import { Navbar2 } from "@/components/marketing/navbar2";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Skeleton } from "@/components/ui/skeleton";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Navbar2
        logo={{
          url: "/",
          src: "/logo.svg",
          alt: "Blueprint logo",
          title: "Blueprint",
        }}
        menu={[
          { title: "Features", url: "#features" },
          { title: "Pricing", url: "#pricing" },
          { title: "Docs", url: "#docs" },
        ]}
        authActions={
          <Suspense fallback={<Skeleton className="h-9 w-20" />}>
            <AuthButton />
          </Suspense>
        }
        trailing={<ThemeSwitcher />}
      />
      <main id="main-content">{children}</main>
      <Footer7
        logo={{
          url: "/",
          src: "/logo.svg",
          alt: "Blueprint logo",
          title: "Blueprint",
        }}
        description="Pareto boilerplate for Next.js + Supabase apps. The 20% that covers 80% of what you need."
        sections={[
          {
            title: "Product",
            links: [
              { name: "Features", href: "#features" },
              { name: "Pricing", href: "#pricing" },
              { name: "Documentation", href: "#docs" },
            ],
          },
          {
            title: "Resources",
            links: [
              { name: "GitHub", href: "https://github.com" },
              { name: "Changelog", href: "#changelog" },
              { name: "Support", href: "#support" },
            ],
          },
          {
            title: "Legal",
            links: [
              { name: "Privacy Policy", href: "/legal/privacy" },
              { name: "Terms of Service", href: "/legal/terms" },
            ],
          },
        ]}
        copyright={`\u00a9 ${new Date().getFullYear()} Blueprint. All rights reserved.`}
        legalLinks={[
          { name: "Terms of Service", href: "/legal/terms" },
          { name: "Privacy Policy", href: "/legal/privacy" },
        ]}
      />
    </>
  );
}
