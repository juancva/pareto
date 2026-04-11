import Link from "next/link";

import { BlueprintLogo } from "@/components/blueprint-logo";
import { MARKETING_LOGO } from "@/lib/marketing/site-config";

export function AuthSplitLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      {/* Left panel: branding — hidden on mobile */}
      <div className="bg-foreground relative hidden flex-col justify-between p-10 lg:flex">
        {/* Top: clickable wordmark */}
        <Link
          href={MARKETING_LOGO.url}
          aria-label="Go to homepage"
          className="text-background relative z-10 flex w-fit items-center gap-2 rounded-sm focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <BlueprintLogo />
          <span className="text-sm font-semibold tracking-tight">{MARKETING_LOGO.title}</span>
        </Link>

        {/* Center: decorative dot grid */}
        <div
          aria-hidden="true"
          className="dot-grid-pattern pointer-events-none absolute inset-0 opacity-5"
        />

        {/* Bottom: quote + attribution */}
        <blockquote className="relative z-10 space-y-2">
          <p className="text-background/80 text-base leading-relaxed">
            &ldquo;This boilerplate saved us two weeks of setup. Auth, permissions, and the admin
            panel were ready to customize from day one.&rdquo;
          </p>
          <footer>
            <p className="text-background/80 text-sm font-medium">Your Name</p>
            <p className="text-background/60 text-xs">Founder, Your Company</p>
          </footer>
        </blockquote>
      </div>

      {/* Right panel: form area */}
      <div className="flex flex-col items-center justify-center p-6 md:p-10">
        {/* Mobile brand header */}
        <Link
          href={MARKETING_LOGO.url}
          aria-label="Go to homepage"
          className="text-foreground mb-8 inline-flex min-h-11 items-center gap-2 rounded-sm px-2 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none lg:hidden"
        >
          <BlueprintLogo />
          <span className="text-sm font-semibold tracking-tight">{MARKETING_LOGO.title}</span>
        </Link>

        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
