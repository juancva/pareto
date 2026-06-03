import Link from "next/link";

import { Button } from "@/components/ui/button";
import { cn } from "@pareto/utils";

interface Cta11Button {
  text: string;
  href: string;
  variant?: "default" | "outline";
}

interface Cta11Props {
  heading?: string;
  description?: string;
  buttons?: Cta11Button[];
  className?: string;
}

const Cta11 = ({
  heading = "Fork Pareto and ship your idea",
  description = "A production-ready Next.js + Supabase base where best practices are baked in, not bolted on. Fork it, customize it, and ship without gluing auth and admin from scratch.",
  buttons = [],
  className,
}: Cta11Props) => {
  return (
    <section className={cn("py-20 md:py-24", className)}>
      <div className="container">
        <div className="bg-accent flex w-full flex-col gap-10 overflow-hidden rounded-lg p-8 md:rounded-xl lg:flex-row lg:items-center lg:p-12">
          <div className="flex-1">
            <h2 className="mb-3 text-2xl font-semibold md:mb-4 md:text-4xl lg:mb-6">{heading}</h2>
            <p className="text-accent-foreground max-w-xl lg:text-lg">{description}</p>
          </div>
          {buttons.length > 0 && (
            <div className="shrink-0">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                {buttons.map((btn) => (
                  <Button
                    key={btn.href}
                    asChild
                    variant={btn.variant ?? "default"}
                    size="lg"
                    className="min-h-11 min-w-36 px-6"
                  >
                    <Link href={btn.href}>{btn.text}</Link>
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export { Cta11 };
