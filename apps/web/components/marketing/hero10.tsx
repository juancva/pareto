import Image from "next/image";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@pareto/utils";

/** Single-tone partner marks: brightness-0 unifies icon + wordmark to one ink color (no lighter glyphs). */
const STACK_LOGO_CLASS = "brightness-0 opacity-[0.82] dark:invert dark:opacity-[0.88]";

interface Hero10Props {
  badge?: string;
  title?: string;
  description?: string;
  primaryCta?: { label: string; href: string };
  secondaryCta?: { label: string; href: string };
  logosHeading?: string;
  className?: string;
}

const Hero10 = ({
  badge = "Next.js + Supabase Boilerplate",
  title = "Start secure. Ship quality. Move fast.",
  description = "Best practices baked in, not bolted on. The Pareto principle is the 20% of setup that covers most of what serious apps need, from SaaS to marketplaces to internal tools. Auth, admin, observability, and more. Fork it and start building.",
  primaryCta = { label: "Get Started", href: "/sign-up" },
  secondaryCta = { label: "Log in", href: "/login" },
  logosHeading = "Built with the modern stack",
  className,
}: Hero10Props) => {
  return (
    <section aria-labelledby="hero-heading" className={cn("relative p-0", className)}>
      <div className="[mask-image:linear-gradient(to_right,theme(colors.border),transparent,transparent,theme(colors.border))] absolute h-full w-full bg-[url('/marketing/patterns/grid1.svg')] bg-contain bg-repeat opacity-100 lg:block"></div>
      <div className="container py-20 md:py-24">
        <div className="mx-auto flex max-w-5xl flex-col items-center">
          <div className="z-10 mx-auto flex max-w-5xl flex-col items-center gap-6 text-center">
            <Badge variant="outline" className="rounded-sm shadow-sm">
              {badge}
            </Badge>
            <div>
              <h1
                id="hero-heading"
                className="mb-6 text-4xl font-bold tracking-tight text-pretty md:text-5xl lg:text-7xl"
              >
                {title}
              </h1>
              <p className="text-muted-foreground mx-auto max-w-2xl md:text-lg lg:text-xl">
                {description}
              </p>
            </div>

            <div className="mt-6 flex items-center gap-4">
              <Button asChild variant="outline" size="lg" className="min-h-11 min-w-36 px-6">
                <Link href={secondaryCta.href}>{secondaryCta.label}</Link>
              </Button>
              <Button asChild size="lg" className="min-h-11 min-w-36 px-6">
                <Link href={primaryCta.href}>{primaryCta.label}</Link>
              </Button>
            </div>

            <div className="mt-12 flex flex-col items-center gap-4 lg:mt-16">
              <p className="text-muted-foreground text-center text-sm">{logosHeading}</p>
              <div className="grid grid-cols-2 place-items-center items-center justify-center gap-6 md:grid-cols-4 md:gap-4">
                {/* S6-D01 / S6-F02 / PERF-S6-001: priority on above-fold images
                    triggers Next.js preload, improves LCP. sizes hint prevents
                    100vw assumption for fixed-width SVG logos (CLS guard). */}
                <Image
                  src="/marketing/logos/shadcn-ui-wordmark.svg"
                  alt="shadcn/ui"
                  width={120}
                  height={24}
                  priority
                  sizes="120px"
                  className={cn(STACK_LOGO_CLASS, "h-6 w-auto")}
                />
                <Image
                  src="/marketing/logos/vercel-wordmark.svg"
                  alt="Vercel"
                  width={100}
                  height={20}
                  priority
                  sizes="100px"
                  className={cn(STACK_LOGO_CLASS, "h-5 w-auto")}
                />
                <Image
                  src="/marketing/logos/supabase-wordmark.svg"
                  alt="Supabase"
                  width={140}
                  height={24}
                  priority
                  sizes="140px"
                  className={cn(STACK_LOGO_CLASS, "h-6 w-auto")}
                />
                <Image
                  src="/marketing/logos/tailwind-wordmark-light.svg"
                  alt="Tailwind CSS"
                  width={140}
                  height={20}
                  priority
                  sizes="140px"
                  className={cn(STACK_LOGO_CLASS, "h-5 w-auto")}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export { Hero10 };
