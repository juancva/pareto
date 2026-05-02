import type { LucideIcon } from "lucide-react";
import { GitFork, Gauge, Database } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@blueprint/utils";

const integrations: { id: string; icon: LucideIcon; title: string; text: string }[] = [
  {
    id: "forkable",
    icon: GitFork,
    title: "Forkable boilerplate",
    text: "Start with a battle-tested Next.js + Supabase foundation. Fork once, strip what you do not need, and ship your first feature the same day.",
  },
  {
    id: "pareto",
    icon: Gauge,
    title: "Staff-grade Pareto",
    text: "20% of features, 80% of app types covered. Every decision is made at Staff Engineer level so you inherit good patterns, not technical debt.",
  },
  {
    id: "supabase",
    icon: Database,
    title: "Supabase-native",
    text: "RLS, Edge Functions, Realtime, Storage, and Auth all configured and wired. No glue code, no config hell — just your product logic.",
  },
];

interface Feature158Props {
  className?: string;
}

const Feature158 = ({ className }: Feature158Props) => {
  return (
    <section className={cn("pt-16 pb-32", className)}>
      <div className="container">
        <div className="mb-12 flex flex-col items-center">
          <Badge variant="outline">Why Blueprint</Badge>
          <h2 className="mb-6 text-center text-4xl font-semibold sm:text-5xl lg:text-6xl">
            Built differently for a reason
          </h2>
          <p className="text-center text-xl">
            Three decisions that separate Blueprint from a generic starter kit.
          </p>
        </div>
        <div className="flex flex-col items-center">
          <div className="mb-16 flex flex-col items-center justify-between gap-12 md:flex-row">
            {integrations.map((item) => (
              <div key={item.id} className="flex flex-col items-center">
                <div className="bg-muted mb-8 flex aspect-[1.6] w-full items-center justify-center rounded-2xl border border-dashed">
                  <item.icon className="text-muted-foreground size-12" />
                </div>
                <p className="mb-2 text-center text-base font-semibold">{item.title}</p>
                <p className="text-muted-foreground text-center text-sm">{item.text}</p>
              </div>
            ))}
          </div>
          <Button type="button" size="lg" className="min-h-11 min-w-36 px-6">
            Read the docs
          </Button>
        </div>
      </div>
    </section>
  );
};

export { Feature158 };
