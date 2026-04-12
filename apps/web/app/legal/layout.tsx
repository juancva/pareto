import { Suspense } from "react";

import { LegalNav } from "./legal-nav";
import { LegalRealtimeWatcher } from "./legal-realtime-watcher";

import { AuthButton } from "@/components/auth/auth-button";
import { Footer, Navbar, MarketingSocialIcon } from "@/components/marketing";
import { Skeleton } from "@/components/ui/skeleton";
import {
  MARKETING_COPYRIGHT_YEAR,
  MARKETING_DESCRIPTION,
  MARKETING_FOOTER_SECTIONS,
  MARKETING_LEGAL_LINKS,
  MARKETING_LOGO,
  MARKETING_PRIMARY_NAV,
  MARKETING_SOCIAL_LINKS,
} from "@/lib/marketing/site-config";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <Navbar
        logo={MARKETING_LOGO}
        menu={MARKETING_PRIMARY_NAV.map((item) => ({ ...item }))}
        authActions={
          <Suspense fallback={<Skeleton className="h-9 w-20" />}>
            <AuthButton />
          </Suspense>
        }
      />
      <main id="main-content" className="mx-auto max-w-2xl flex-1 px-6 pt-8 pb-16">
        <LegalRealtimeWatcher />
        <LegalNav />
        <article className="[&>p]:text-foreground space-y-4 [&>h1]:text-3xl [&>h1]:font-bold [&>h1]:tracking-tight [&>h2]:mt-8 [&>h2]:text-xl [&>h2]:font-semibold [&>p]:leading-relaxed">
          {children}
        </article>
      </main>
      <Footer
        logo={MARKETING_LOGO}
        description={MARKETING_DESCRIPTION}
        sections={MARKETING_FOOTER_SECTIONS.map((section) => ({
          title: section.title,
          links: section.links.map((link) => ({ ...link })),
        }))}
        copyright={`\u00a9 ${MARKETING_COPYRIGHT_YEAR} Blueprint. All rights reserved.`}
        legalLinks={MARKETING_LEGAL_LINKS.map((link) => ({ ...link }))}
        socialLinks={MARKETING_SOCIAL_LINKS.map((s) => ({
          icon: <MarketingSocialIcon platform={s.platform} />,
          href: s.href,
          label: s.label,
          disabled: s.disabled,
        }))}
      />
    </div>
  );
}
