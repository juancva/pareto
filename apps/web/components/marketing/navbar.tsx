"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { AppLogo } from "@/components/app-logo";
import { useScrolled } from "@/lib/hooks/use-scrolled";
import { cn } from "@repo/utils";

interface NavbarProps {
  appName: string;
  authButton: ReactNode;
}

export function Navbar({ appName, authButton }: NavbarProps) {
  const scrolled = useScrolled();

  return (
    <section
      className={cn(
        "bg-background/95 sticky top-0 z-50 py-4 backdrop-blur-sm",
        scrolled && "border-border-divider border-b",
      )}
    >
      <div className="container">
        <nav aria-label="Main navigation" className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 pointer-coarse:min-h-11">
            <AppLogo className="size-8" />
            <span className="text-lg font-semibold tracking-tighter">{appName}</span>
          </Link>
          {authButton}
        </nav>
      </div>
    </section>
  );
}
