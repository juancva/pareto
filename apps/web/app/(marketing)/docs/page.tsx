import type { Metadata } from "next";

import { ChevronRight, FileText } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Docs",
  description: "Blueprint documentation: architecture, auth, RLS, recipes, deployment, and more.",
  robots: { index: false, follow: false },
};

const DOC_SECTIONS = [
  {
    title: "Getting started",
    description: "Fork the repo, configure Supabase, and run your first local build.",
  },
  {
    title: "Architecture",
    description: "App Router structure, route groups, monorepo layout, and data flow.",
  },
  {
    title: "Auth & RLS",
    description: "Session proxy, protected routes, RLS policies, and INSERT/UPDATE parity.",
  },
  {
    title: "Recipes",
    description: "Common patterns: paginated tables, file uploads, webhooks, and admin pages.",
  },
  {
    title: "Deployment",
    description: "Deploy to Vercel, configure secrets, and set up your Supabase project.",
  },
  {
    title: "Contributing",
    description: "Branch strategy, quality gates, commit conventions, and how to open a PR.",
  },
] as const;

export default function DocsPage() {
  return (
    <>
      <section className="py-32">
        <div className="container text-center">
          <div className="mx-auto flex max-w-5xl flex-col gap-6">
            <h1 className="text-3xl font-semibold lg:text-6xl">Blueprint documentation</h1>
            <p className="text-muted-foreground text-balance lg:text-lg">
              Everything you need to fork, customize, and ship your app with Blueprint.
            </p>
          </div>
        </div>
      </section>
      <section className="container py-16">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {DOC_SECTIONS.map((section) => (
            <Card
              key={section.title}
              className="group hover:bg-muted/50 h-full cursor-pointer gap-0 p-0 transition-colors"
            >
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <div className="text-muted-foreground shrink-0">
                    <FileText className="size-5" aria-hidden />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-medium">{section.title}</h3>
                      <ChevronRight
                        className="text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </div>
                    <p className="text-muted-foreground mt-1 text-sm">{section.description}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </>
  );
}
