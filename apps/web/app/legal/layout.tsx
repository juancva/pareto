import { Suspense } from "react";

import { LegalNav } from "./legal-nav";

import { AuthButton, AuthButtonCompact } from "@/components/auth/auth-button";
import { Footer, Navbar } from "@/components/marketing";
import { RealtimeRefreshListener } from "@/components/realtime/realtime-refresh-listener";
import { Skeleton } from "@/components/ui/skeleton";
import {
  MARKETING_COPYRIGHT_YEAR,
  MARKETING_LEGAL_LINKS,
  MARKETING_LOGO,
} from "@/lib/marketing/site-config";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";

export default async function LegalLayout({ children }: { children: React.ReactNode }) {
  const { appName } = await getPublicAppSettings();

  return (
    <div className="flex min-h-svh flex-col">
      {/* Live Refresh (Mechanism B), scoped: only /legal/* renders the
          tag-cached legal pages, so the listener mounts here, not in root. */}
      <RealtimeRefreshListener channel="legal-pages-updates" event="legal_page_changed" />
      <Navbar
        logo={{ ...MARKETING_LOGO, title: appName }}
        menu={[]}
        authActions={
          <Suspense fallback={<Skeleton className="h-9 w-20" />}>
            <AuthButton />
          </Suspense>
        }
        mobileTopBarSlot={
          <Suspense fallback={<Skeleton className="size-11 rounded-full" />}>
            <AuthButtonCompact />
          </Suspense>
        }
      />
      <main id="main-content" className="mx-auto max-w-2xl flex-1 px-6 pt-8 pb-16">
        <LegalNav />
        <article className="[&>p]:text-foreground space-y-4 [&>h1]:text-3xl [&>h1]:font-bold [&>h1]:tracking-tight [&>h2]:mt-8 [&>h2]:text-xl [&>h2]:font-semibold [&>p]:leading-relaxed">
          {children}
        </article>
      </main>
      <Footer
        copyright={`© ${MARKETING_COPYRIGHT_YEAR} ${appName}. All rights reserved.`}
        legalLinks={MARKETING_LEGAL_LINKS.map((link) => ({ ...link }))}
      />
    </div>
  );
}
