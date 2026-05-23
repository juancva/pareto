import type { LucideIcon } from "lucide-react";
import { Eye, FileText, Lock, Palette, Shield, UserCog } from "lucide-react";

import { cn } from "@pareto/utils";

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
    <section className={cn("py-20 md:py-24", className)}>
      <div className="container">
        <div className="flex flex-col items-center text-center">
          <h2 className="mb-4 text-4xl font-semibold tracking-tight sm:text-5xl">
            Everything you need, already wired
          </h2>
          <p className="text-muted-foreground mb-8 max-w-3xl text-lg sm:text-xl">
            Pareto ships six production-ready pillars so you stop configuring boilerplate and start
            building your product from day one.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {DATA.map((feature) => (
            <div
              key={feature.id}
              className="border-border bg-card flex flex-col gap-4 rounded-lg border p-6"
            >
              <div className="bg-muted flex size-12 shrink-0 items-center justify-center rounded-md">
                <feature.icon className="text-foreground size-6" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-semibold">{feature.title}</h3>
                <p className="text-muted-foreground mt-1.5 text-sm">{feature.description}</p>
              </div>
            </div>
          ))}
        </div>

        {/* S6-D05 / S6-F04: removed dead "Explore all features" button. It had
            no href and no onClick; keyboard users could activate it with no
            feedback (WCAG 2.1.1 violation). Forks adding a /features page
            should re-add a `<Button asChild><Link href="/features">` here. */}
      </div>
    </section>
  );
};

export { Feature190 };
