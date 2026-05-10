import { Suspense } from "react";

import { AuthButton, AuthButtonCompact } from "@/components/auth/auth-button";
import { Footer, Navbar } from "@/components/marketing";
import { Skeleton } from "@/components/ui/skeleton";
import {
  MARKETING_COPYRIGHT_YEAR,
  MARKETING_LEGAL_LINKS,
  MARKETING_LOGO,
} from "@/lib/marketing/site-config";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const { appName } = await getPublicAppSettings();

  return (
    <div className="flex min-h-svh flex-col">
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
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <Footer
        copyright={`© ${MARKETING_COPYRIGHT_YEAR} ${appName}. All rights reserved.`}
        legalLinks={MARKETING_LEGAL_LINKS.map((link) => ({ ...link }))}
      />
    </div>
  );
}
