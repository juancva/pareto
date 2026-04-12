"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@blueprint/utils";

const LEGAL_LINKS = [
  { href: "/legal/terms", label: "Terms of Service" },
  { href: "/legal/privacy", label: "Privacy Policy" },
];

export function LegalNav() {
  const pathname = usePathname();

  return (
    <nav className="border-border mb-6 flex border-b" aria-label="Legal pages">
      {LEGAL_LINKS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          className={cn(
            "-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors",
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
