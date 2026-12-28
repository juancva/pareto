import Link from "next/link";

import { Button } from "@/components/ui/button";

export function CtaSection() {
  return (
    <section className="py-20 md:py-24">
      <div className="container">
        <div className="bg-accent flex w-full flex-col gap-10 overflow-hidden rounded-lg p-8 md:rounded-xl lg:flex-row lg:items-center lg:p-12">
          <div className="flex-1">
            <h2 className="mb-3 text-2xl font-semibold md:mb-4 md:text-4xl lg:mb-6">
              Fork Pareto and ship your idea
            </h2>
            <p className="text-accent-foreground max-w-xl lg:text-lg">
              A production-ready Next.js + Supabase base where best practices are baked in, not
              bolted on. Fork it, customize it, and ship without gluing auth and admin from scratch.
            </p>
          </div>
          <Button asChild size="lg" className="min-h-11 min-w-36 shrink-0 px-6">
            <Link href="https://github.com/juancva/pareto">View on GitHub</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
