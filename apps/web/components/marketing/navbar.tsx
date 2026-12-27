"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { NavbarDesktopMenu } from "@/components/marketing/navbar-desktop-menu";
import type { MenuItem } from "@/components/marketing/navbar-link";
import { NavbarMobileMenu } from "@/components/marketing/navbar-mobile-menu";
import { ParetoLogo } from "@/components/pareto-logo";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useScrolled } from "@/lib/hooks/use-scrolled";
import { cn } from "@repo/utils";

interface NavbarProps {
  logo?: { url: string; title: string };
  menu?: MenuItem[];
  auth?: {
    login: { title: string; url: string };
    signup: { title: string; url: string };
  };
  authActions?: ReactNode;
  mobileTopBarSlot?: ReactNode;
}

export function Navbar({
  logo = { url: "/", title: "Brand" },
  menu = [],
  auth = {
    login: { title: "Login", url: "/login" },
    signup: { title: "Sign up", url: "/sign-up" },
  },
  authActions,
  mobileTopBarSlot,
}: NavbarProps) {
  const scrolled = useScrolled();
  const brand = (
    <Link href={logo.url} className="flex items-center gap-2">
      <ParetoLogo className="size-8" />
      <span className="text-lg font-semibold tracking-tighter">{logo.title}</span>
    </Link>
  );

  return (
    <section
      className={cn(
        "bg-background/95 sticky top-0 z-50 py-4 backdrop-blur-sm",
        scrolled && "border-border-divider border-b",
      )}
    >
      <div className="container">
        <nav aria-label="Main navigation" className="hidden justify-between lg:flex">
          {brand}
          <div className="flex items-center gap-6">
            <div className="flex items-center">
              <NavbarDesktopMenu menu={menu} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            {authActions ?? (
              <>
                <Button asChild variant="outline" size="sm" className="min-h-11">
                  <Link href={auth.login.url}>{auth.login.title}</Link>
                </Button>
                <Button asChild size="sm" className="min-h-11">
                  <Link href={auth.signup.url}>{auth.signup.title}</Link>
                </Button>
              </>
            )}
          </div>
        </nav>

        <nav aria-label="Mobile navigation" className="block lg:hidden">
          <div className="flex items-center justify-between">
            {brand}
            <div className="flex items-center gap-2">
              {mobileTopBarSlot}
              {menu.length > 0 && (
                <NavbarMobileMenu
                  menu={menu}
                  brand={brand}
                  authActions={
                    authActions ?? (
                      <>
                        <Separator />
                        <Button asChild variant="outline" className="min-h-11">
                          <Link href={auth.login.url}>{auth.login.title}</Link>
                        </Button>
                        <Button asChild className="min-h-11">
                          <Link href={auth.signup.url}>{auth.signup.title}</Link>
                        </Button>
                      </>
                    )
                  }
                />
              )}
            </div>
          </div>
        </nav>
      </div>
    </section>
  );
}
