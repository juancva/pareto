"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { LEGAL_PAGES, LEGAL_SLUGS, legalPath } from "@/lib/legal/legal-pages";
import { cn } from "@repo/utils";

export function LegalNav() {
  const pathname = usePathname();
  const links = LEGAL_SLUGS.map((slug) => ({
    href: legalPath(slug),
    label: LEGAL_PAGES[slug].title,
  }));

  return (
    <nav className="border-border mb-6 flex border-b" aria-label="Legal pages">
      {links.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          className={cn(
            "-mb-px inline-flex items-center border-b-2 px-4 py-2 text-sm font-medium transition-colors pointer-coarse:min-h-11",
            pathname === href
              ? "border-foreground text-foreground"
              : "text-muted-foreground hover:text-foreground border-transparent",
          )}
          aria-current={pathname === href ? "page" : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
