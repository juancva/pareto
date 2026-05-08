import Image from "next/image";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@pareto/utils";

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
      <div className="container py-28 md:py-32">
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
              <div className="grid grid-cols-2 place-items-center items-center justify-center gap-6 opacity-80 md:grid-cols-4 md:gap-4">
                <Image
                  src="/marketing/logos/shadcn-ui-wordmark.svg"
                  alt="shadcn/ui"
                  width={120}
                  height={24}
                  className="h-6 w-auto dark:invert"
                />
                <Image
                  src="/marketing/logos/vercel-wordmark.svg"
                  alt="Vercel"
                  width={100}
                  height={20}
                  className="h-5 w-auto dark:invert"
                />
                <Image
                  src="/marketing/logos/supabase-wordmark.svg"
                  alt="Supabase"
                  width={140}
                  height={24}
                  className="h-6 w-auto dark:hidden"
                />
                <Image
                  src="/marketing/logos/supabase-wordmark-dark.svg"
                  alt="Supabase"
                  width={140}
                  height={24}
                  className="hidden h-6 w-auto dark:block"
                />
                <Image
                  src="/marketing/logos/tailwind-wordmark-light.svg"
                  alt="Tailwind CSS"
                  width={140}
                  height={20}
                  className="h-5 w-auto dark:hidden"
                />
                <Image
                  src="/marketing/logos/tailwind-wordmark-dark.svg"
                  alt="Tailwind CSS"
                  width={140}
                  height={20}
                  className="hidden h-5 w-auto dark:block"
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
