import { LegalNav } from "./legal-nav";

import { SiteFrame } from "@/components/marketing/site-frame";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteFrame className="mx-auto w-full max-w-2xl px-6 pt-8 pb-16">
      <LegalNav />
      <article className="[&>p]:text-foreground space-y-4 [&>h1]:text-3xl [&>h1]:font-bold [&>h1]:tracking-tight [&>h2]:mt-8 [&>h2]:text-xl [&>h2]:font-semibold [&>p]:leading-relaxed">
        {children}
      </article>
    </SiteFrame>
  );
}
