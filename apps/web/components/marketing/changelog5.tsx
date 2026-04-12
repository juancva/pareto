"use client";

import { ArrowUpRight, Blocks } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { cn } from "@blueprint/utils";

const changelogs = [
  {
    title: "v0.3.0 — Marketing routes",
    category: "marketing",
    date: "Apr 6, 2026",
    author: "Blueprint",
    role: "Template",
    image: null,
    description: (
      <div className="prose dark:prose-invert">
        <p>
          Marketing routes shipped with placeholder content: features, pricing, docs, changelog, and
          support. All pages are set to <code>robots: noindex</code> until you personalize them for
          your fork.
        </p>
        <ul>
          <li>5 marketing pages using shadcnblocks Tier 1 blocks</li>
          <li>Support form wired to sonner toast (explicit placeholder)</li>
          <li>Community channel links in site-config with TODO comments</li>
          <li>Motion dependency added for animated feature hero</li>
        </ul>
      </div>
    ),
  },
  {
    title: "v0.2.0 — Admin tools",
    category: "admin",
    date: "Mar 20, 2026",
    author: "Blueprint",
    role: "Template",
    image: null,
    description: (
      <div className="prose dark:prose-invert">
        <p>
          Admin surface shipped: user management, audit logs, role-based access, and a settings page
          for app configuration.
        </p>
        <ul>
          <li>Admin users table with search, sort, and role management</li>
          <li>Audit log viewer with pagination and filtering</li>
          <li>Settings page with app-level toggles</li>
          <li>Role guard middleware for admin routes</li>
        </ul>
      </div>
    ),
  },
  {
    title: "v0.1.0 — Auth foundation",
    category: "auth",
    date: "Mar 1, 2026",
    author: "Blueprint",
    role: "Template",
    image: null,
    description: (
      <div className="prose dark:prose-invert">
        <p>
          Auth foundation shipped: email/password flows, session management, route protection via
          proxy.ts, and password reset.
        </p>
        <ul>
          <li>Sign up, login, forgot password, and update password flows</li>
          <li>Session proxy (proxy.ts) with public route allowlist</li>
          <li>Supabase RLS parity on all auth-gated tables</li>
          <li>AuthButton server component with getClaims() (no round-trip)</li>
        </ul>
      </div>
    ),
  },
];

interface Changelog5Props {
  className?: string;
}

const Changelog5 = ({ className }: Changelog5Props) => {
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const sectionRefs = useRef<Record<string, HTMLElement>>({});

  useEffect(() => {
    const sections = Object.keys(sectionRefs.current);

    const observerCallback = (entries: IntersectionObserverEntry[]) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          setActiveSection(entry.target.id);
        }
      });
    };

    let observer: IntersectionObserver | null = new IntersectionObserver(observerCallback, {
      root: null,
      rootMargin: "-20% 0px -20% 0px",
      threshold: 0.1,
    });

    sections.forEach((sectionId) => {
      const element = sectionRefs.current[sectionId];
      if (element) {
        observer?.observe(element);
      }
    });

    return () => {
      observer?.disconnect();
      observer = null;
    };
  }, []);

  const addSectionRef = (id: string, ref: HTMLElement | null) => {
    if (ref) {
      sectionRefs.current[id] = ref;
    }
  };

  return (
    <section className={cn("py-32", className)}>
      <div className="bg-muted/60 py-20 lg:py-28">
        <div className="container">
          <div className="flex flex-col items-start gap-4 lg:flex-row">
            <span className="flex w-[16%] items-center gap-3 pt-1 text-sm">
              <span className="bg-primary size-2 shrink-0 rounded-full" />
              Changelog
            </span>
            <div>
              <h2 className="text-4xl">
                Latest features and enhancements <br />{" "}
                <span className="text-muted-foreground">Blueprint</span>
              </h2>
              <div className="mt-10 flex flex-wrap items-center gap-4 text-sm">
                <a
                  href="#"
                  aria-disabled="true"
                  tabIndex={-1}
                  className="text-muted-foreground group hover:text-foreground flex items-center gap-1 underline transition-colors"
                >
                  Subscribe to updates
                  <ArrowUpRight
                    className="size-4 transition-all group-hover:rotate-45"
                    aria-hidden
                  />
                </a>
                <a
                  href="#"
                  aria-disabled="true"
                  tabIndex={-1}
                  className="text-muted-foreground group hover:text-foreground flex items-center gap-1 underline transition-colors"
                >
                  Follow on Twitter
                  <ArrowUpRight
                    className="size-4 transition-all group-hover:rotate-45"
                    aria-hidden
                  />
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="container mt-10 lg:mt-20">
        <div className="relative flex">
          <div className="sticky top-10 hidden h-fit w-[16%] text-sm lg:block">
            <p className="mb-2">Timeline</p>
            <ul className="flex flex-col gap-2">
              {changelogs.map((changelog, idx) => (
                <li key={changelog.title}>
                  <a
                    href={`#section-${idx + 1}`}
                    className={cn(
                      "transition-colors duration-200",
                      activeSection === `section-${idx + 1}`
                        ? "text-primary font-medium"
                        : "text-muted-foreground hover:text-primary",
                    )}
                  >
                    {changelog.date}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <Separator
            orientation="vertical"
            className="hidden h-auto data-[orientation=vertical]:h-auto lg:block"
          />
          <div className="mx-auto flex max-w-prose flex-col gap-16 lg:gap-24">
            {changelogs.map((changelog, idx) => (
              <div
                key={idx}
                id={`section-${idx + 1}`}
                ref={(ref) => addSectionRef(`section-${idx + 1}`, ref)}
                className="scroll-m-20"
              >
                {changelog.image && (
                  <img
                    src={changelog.image}
                    alt={changelog.title}
                    className="mb-8 aspect-video w-full object-cover"
                  />
                )}
                <span className="flex items-center gap-2">
                  <span className="border-muted-foreground size-2 shrink-0 rounded-full border" />
                  <p className="text-muted-foreground text-sm">{changelog.category}</p>
                </span>
                <h3 className="mt-2 mb-6 text-3xl">{changelog.title}</h3>
                {changelog.description}
                <div className="border-border mt-6 flex items-end justify-between border-b pb-4">
                  <div className="flex items-center gap-4">
                    <Avatar className="border-border size-10 border">
                      <AvatarFallback>
                        <Blocks className="size-4" />
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex flex-col">
                      <p className="text-sm font-medium">{changelog.author}</p>
                      <p className="text-muted-foreground text-sm">{changelog.role}</p>
                    </div>
                  </div>
                  <time className="text-muted-foreground text-sm">{changelog.date}</time>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export { Changelog5 };
