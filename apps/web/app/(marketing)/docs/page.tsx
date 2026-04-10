import type { Metadata } from "next";

import Link from "next/link";

import { HeroAnimated } from "@/components/marketing";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Docs",
  description: "Blueprint documentation: architecture, auth, RLS, recipes, deployment, and more.",
  robots: { index: false, follow: false },
};

const DOC_SECTIONS = [
  {
    href: "/docs/getting-started",
    title: "Getting started",
    description: "Fork the repo, configure Supabase, and run your first local build.",
  },
  {
    href: "/docs/architecture",
    title: "Architecture",
    description: "App Router structure, route groups, monorepo layout, and data flow.",
  },
  {
    href: "/docs/auth",
    title: "Auth & RLS",
    description: "Session proxy, protected routes, RLS policies, and INSERT/UPDATE parity.",
  },
  {
    href: "/docs/recipes",
    title: "Recipes",
    description: "Common patterns: paginated tables, file uploads, webhooks, and admin pages.",
  },
  {
    href: "/docs/deployment",
    title: "Deployment",
    description: "Deploy to Vercel, configure secrets, and set up your Supabase project.",
  },
  {
    href: "/docs/contributing",
    title: "Contributing",
    description: "Branch strategy, quality gates, commit conventions, and how to open a PR.",
  },
] as const;

export default function DocsPage() {
  return (
    <>
      <HeroAnimated
        heading="Blueprint documentation"
        description="Everything you need to fork, customize, and ship your app with Blueprint."
        button={{
          text: "Getting started",
          url: "/docs/getting-started",
        }}
        reviews={{
          count: 0,
          avatars: [],
        }}
      />
      <section className="container py-16">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {DOC_SECTIONS.map((section) => (
            <Link key={section.href} href={section.href} className="group">
              <Card className="hover:border-primary/50 h-full py-0 transition-colors">
                <CardContent className="p-6">
                  <h3 className="group-hover:text-primary mb-2 font-semibold">{section.title}</h3>
                  <p className="text-muted-foreground text-sm">{section.description}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
