/* eslint-disable @next/next/no-img-element */ // vendor block — pre-existing lint issue, not introduced by this project
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@blueprint/utils";

interface Feature {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
}

const DATA: Feature[] = [
  {
    id: "auth-sessions",
    title: "Auth & sessions",
    description: "Email/password auth, session management, and protected routes ready to fork.",
    imageUrl: "https://deifkwefumgah.cloudfront.net/shadcnblocks/block/block-1.svg",
  },
  {
    id: "rls-parity",
    title: "RLS parity",
    description:
      "Row-level security policies with INSERT/UPDATE parity to block privilege escalation.",
    imageUrl: "https://deifkwefumgah.cloudfront.net/shadcnblocks/block/block-2.svg",
  },
  {
    id: "admin-audit",
    title: "Admin & audit",
    description: "User management, audit logs, and role-based access for admin surfaces.",
    imageUrl: "https://deifkwefumgah.cloudfront.net/shadcnblocks/block/block-3.svg",
  },
  {
    id: "observability",
    title: "Observability",
    description:
      "PostHog analytics and structured error tracking via centralized lib/observability/.",
    imageUrl: "https://deifkwefumgah.cloudfront.net/shadcnblocks/block/block-4.svg",
  },
  {
    id: "design-system",
    title: "Design system",
    description:
      "shadcn/ui with OKLCH tokens, dark mode, and accessible components out of the box.",
    imageUrl: "https://deifkwefumgah.cloudfront.net/shadcnblocks/block/block-5.svg",
  },
  {
    id: "logging",
    title: "Logging",
    description:
      "DB-first error and audit logging with logError(), logAudit(), and logAnalytics() helpers.",
    imageUrl: "https://deifkwefumgah.cloudfront.net/shadcnblocks/block/block-6.svg",
  },
];

interface Feature190Props {
  className?: string;
}

const Feature190 = ({ className }: Feature190Props) => {
  return (
    <section className={cn("py-32", className)}>
      <div className="container">
        <div className="flex flex-col items-center text-center">
          <h2 className="mb-4 text-4xl font-semibold tracking-tight sm:text-5xl">
            Everything you need, already wired
          </h2>
          <p className="text-muted-foreground mb-8 max-w-3xl text-lg sm:text-xl">
            Blueprint ships six production-ready pillars so you stop configuring boilerplate and
            start building your product from day one.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3">
          {DATA.map((feature) => (
            <Card
              key={feature.id}
              className="border-muted mt-6 flex items-center rounded-none border-0 border-b pb-6 shadow-none"
            >
              <a href="#" className="hover:opacity-70">
                <img
                  src={feature.imageUrl}
                  alt={feature.title}
                  className="bg-muted mr-4 h-16 w-16 rounded-md object-contain p-2"
                />
              </a>
              <div className="min-w-0 grow">
                <h3 className="text-md font-semibold">{feature.title}</h3>
                <p className="text-muted-foreground mt-1 text-xs">{feature.description}</p>
              </div>
            </Card>
          ))}
        </div>

        <div className="mt-12 text-center">
          <Button variant="secondary" size="lg">
            Explore all features
          </Button>
        </div>
      </div>
    </section>
  );
};

export { Feature190 };
