import type { LucideIcon } from "lucide-react";
import { Eye, FileText, Lock, Palette, Shield, UserCog } from "lucide-react";

interface Feature {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
}

const FEATURES: Feature[] = [
  {
    id: "auth-sessions",
    title: "Auth & sessions",
    description: "Email/password auth, session management, and protected routes ready to fork.",
    icon: Lock,
  },
  {
    id: "row-security",
    title: "Row-level security",
    description:
      "The database decides who reads each row, and every change goes through a function that checks permissions.",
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
      "Errors and audit entries are kept in the database, with the logError() and logAudit() helpers.",
    icon: FileText,
  },
];

export function FeatureShowcase() {
  return (
    <section className="py-20 md:py-24">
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
          {FEATURES.map((feature) => (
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
      </div>
    </section>
  );
}
