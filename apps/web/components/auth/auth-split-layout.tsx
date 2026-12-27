import Link from "next/link";

import { ParetoLogo } from "@/components/pareto-logo";
import { MARKETING_LOGO } from "@/lib/marketing/site-config";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";

export async function AuthSplitLayout({ children }: { children: React.ReactNode }) {
  const { appName } = await getPublicAppSettings();
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="bg-muted relative hidden flex-col justify-start p-10 lg:flex">
        <Link
          href={MARKETING_LOGO.url}
          className="text-foreground relative z-10 flex w-fit items-center gap-2 rounded-sm focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <ParetoLogo />
          <span className="text-sm font-semibold tracking-tight">{appName}</span>
        </Link>

        <div
          aria-hidden="true"
          className="dot-grid-pattern pointer-events-none absolute inset-0 opacity-5"
        />
      </div>

      <div className="flex flex-col items-center justify-center p-6 md:p-10">
        <Link
          href={MARKETING_LOGO.url}
          className="text-foreground mb-8 inline-flex min-h-11 items-center gap-2 rounded-sm px-2 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none lg:hidden"
        >
          <ParetoLogo />
          <span className="text-sm font-semibold tracking-tight">{appName}</span>
        </Link>

        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
