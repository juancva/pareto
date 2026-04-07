import { Suspense } from "react";

import { AuthButton } from "@/components/auth-button";
import { Footer7 } from "@/components/marketing/footer7";
import { Navbar2 } from "@/components/marketing/navbar2";
import { MarketingSocialIcon } from "@/components/marketing/social-icon";
import { ThemeSwitcher } from "@/components/theme-switcher";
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

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <Navbar2
        logo={MARKETING_LOGO}
        menu={MARKETING_PRIMARY_NAV.map((item) => ({ ...item }))}
        authActions={
          <Suspense fallback={<Skeleton className="h-9 w-20" />}>
            <AuthButton />
          </Suspense>
        }
        trailing={<ThemeSwitcher />}
      />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <Footer7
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
