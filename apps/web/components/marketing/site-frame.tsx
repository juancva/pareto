import { Suspense, type ReactNode } from "react";

import { AuthButton } from "@/components/auth/auth-button";
import { Footer } from "@/components/marketing/footer";
import { Navbar } from "@/components/marketing/navbar";
import { Skeleton } from "@/components/ui/skeleton";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";
import { cn } from "@repo/utils";

interface SiteFrameProps {
  children: ReactNode;
  className?: string;
}

export async function SiteFrame({ children, className }: SiteFrameProps) {
  const { appName } = await getPublicAppSettings();

  return (
    <div className="flex min-h-svh flex-col">
      <Navbar
        appName={appName}
        authButton={
          <Suspense
            fallback={<Skeleton className="size-11 rounded-full lg:h-9 lg:w-20 lg:rounded-md" />}
          >
            <AuthButton />
          </Suspense>
        }
      />
      <main id="main-content" className={cn("flex-1", className)}>
        {children}
      </main>
      <Footer appName={appName} />
    </div>
  );
}
