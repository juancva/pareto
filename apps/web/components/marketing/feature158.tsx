/* eslint-disable @next/next/no-img-element */ // vendor block — pre-existing lint issue, not introduced by this project
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { cn } from "@blueprint/utils";

const integrations = [
  {
    image: "https://deifkwefumgah.cloudfront.net/shadcnblocks/block/placeholder-1.svg",
    title: "Forkable boilerplate",
    text: "Start with a battle-tested Next.js + Supabase foundation. Fork once, strip what you do not need, and ship your first feature the same day.",
  },
  {
    image: "https://deifkwefumgah.cloudfront.net/shadcnblocks/block/placeholder-2.svg",
    title: "Staff-grade Pareto",
    text: "20% of features, 80% of app types covered. Every decision is made at Staff Engineer level so you inherit good patterns, not technical debt.",
  },
  {
    image: "https://deifkwefumgah.cloudfront.net/shadcnblocks/block/placeholder-3.svg",
    title: "Supabase-native",
    text: "RLS, Edge Functions, Realtime, Storage, and Auth all configured and wired. No glue code, no config hell — just your product logic.",
  },
];

interface Feature158Props {
  className?: string;
}

const Feature158 = ({ className }: Feature158Props) => {
  return (
    <section className={cn("py-32", className)}>
      <div className="container">
        <div className="mb-12 flex flex-col items-center">
          <h4 className="text-muted-foreground/50 mb-4">Why Blueprint</h4>
          <h1 className="mb-6 text-center text-4xl font-semibold sm:text-5xl lg:text-[56px]">
            Built differently for a reason
          </h1>
          <h3 className="text-center text-xl">
            Three decisions that separate Blueprint from a generic starter kit.
          </h3>
        </div>
        <div className="flex flex-col items-center">
          <div className="mb-16 flex flex-col items-center justify-between gap-12 md:flex-row">
            {integrations.map((item, index) => (
              <div key={index}>
                <img
                  src={item.image}
                  alt="logo"
                  className="mb-8 aspect-[1.6] w-full rounded-2xl border border-dashed object-cover"
                />
                <p className="mb-2 text-center text-base font-semibold">{item.title}</p>
                <p className="text-muted-foreground text-center text-sm">{item.text}</p>
              </div>
            ))}
          </div>
          <Button asChild>
            <Link href="/docs">Read the docs</Link>
          </Button>
        </div>
      </div>
    </section>
  );
};

export { Feature158 };
