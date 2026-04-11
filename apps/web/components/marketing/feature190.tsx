import type { LucideIcon } from "lucide-react";
import { Eye, FileText, Lock, Palette, Shield, UserCog } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@blueprint/utils";

interface Feature {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
}

const DATA: Feature[] = [
  {
    id: "auth-sessions",
    title: "Auth & sessions",
    description: "Email/password auth, session management, and protected routes ready to fork.",
    icon: Lock,
  },
  {
    id: "rls-parity",
    title: "RLS parity",
    description:
      "Row-level security policies with INSERT/UPDATE parity to block privilege escalation.",
    icon: Shield,
  },
  {
    id: "admin-audit",
    title: "Admin & audit",
    description: "User management, audit logs, and role-based access for admin surfaces.",
    icon: UserCog,
  },
  {
    id: "observability",
    title: "Observability",
    description:
      "PostHog analytics and structured error tracking via centralized lib/observability/.",
    icon: Eye,
  },
  {
    id: "design-system",
    title: "Design system",
    description:
      "shadcn/ui with OKLCH tokens, dark mode, and accessible components out of the box.",
    icon: Palette,
  },
  {
    id: "logging",
    title: "Logging",
    description:
      "DB-first error and audit logging with logError(), logAudit(), and logAnalytics() helpers.",
    icon: FileText,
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
              <div className="bg-muted mr-4 flex h-16 w-16 shrink-0 items-center justify-center rounded-md">
                <feature.icon className="text-foreground size-8" />
              </div>
              <div className="min-w-0 grow">
                <h3 className="text-md font-semibold">{feature.title}</h3>
                <p className="text-muted-foreground mt-1 text-xs">{feature.description}</p>
              </div>
            </Card>
          ))}
        </div>

        <div className="mt-12 text-center">
          <Button type="button" variant="secondary" size="lg" className="min-h-11 min-w-36 px-6">
            Explore all features
          </Button>
        </div>
      </div>
    </section>
  );
};

export { Feature190 };
