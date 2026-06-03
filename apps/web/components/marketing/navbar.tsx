"use client";
import { Menu } from "lucide-react";
import { ParetoLogo } from "@/components/pareto-logo";
import Link from "next/link";
import type React from "react";
import { useScrolled } from "@/lib/hooks/use-scrolled";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { cn } from "@pareto/utils";

const isInternalHref = (href: string) => href.startsWith("/") && !href.startsWith("//");

interface MenuItem {
  title: string;
  url: string;
  description?: string;
  icon?: React.ReactNode;
  items?: MenuItem[];
}

interface NavbarProps {
  logo?: {
    url: string;
    title: string;
  };
  menu?: MenuItem[];
  auth?: {
    login: {
      title: string;
      url: string;
    };
    signup: {
      title: string;
      url: string;
    };
  };
  /** Replace default auth buttons with a custom React node (e.g., AuthButton Server Component) */
  authActions?: React.ReactNode;
  /** Extra utility elements rendered next to auth buttons (e.g., ThemeSwitcher) */
  trailing?: React.ReactNode;
  /** Slot rendered in mobile top bar, left of the SheetTrigger. Used for compact auth menu. */
  mobileTopBarSlot?: React.ReactNode;
  className?: string;
}

const Navbar = ({
  logo = {
    url: "/",
    title: "Brand",
  },
  menu = [],
  auth = {
    login: { title: "Login", url: "/login" },
    signup: { title: "Sign up", url: "/sign-up" },
  },
  authActions,
  trailing,
  mobileTopBarSlot,
  className,
}: NavbarProps) => {
  const scrolled = useScrolled();
  return (
    <section
      className={cn(
        "bg-background/95 sticky top-0 z-50 py-4 backdrop-blur-sm",
        scrolled && "border-border-divider border-b",
        className,
      )}
    >
      <div className="container">
        {/* Desktop Menu */}
        <nav aria-label="Main navigation" className="hidden justify-between lg:flex">
          {/* Logo */}
          <Link href={logo.url} className="flex items-center gap-2">
            <ParetoLogo className="size-8" />
            <span className="text-lg font-semibold tracking-tighter">{logo.title}</span>
          </Link>
          <div className="flex items-center gap-6">
            <div className="flex items-center">
              <NavigationMenu viewport={false}>
                <NavigationMenuList className="relative">
                  {menu.map((item) => renderMenuItem(item))}
                </NavigationMenuList>
              </NavigationMenu>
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
            {trailing}
          </div>
        </nav>

        {/* Mobile Menu */}
        <nav aria-label="Mobile navigation" className="block lg:hidden">
          <div className="flex items-center justify-between">
            <Link href={logo.url} className="flex items-center gap-2">
              <ParetoLogo className="size-8" />
              <span className="text-lg font-semibold tracking-tighter">{logo.title}</span>
            </Link>
            <div className="flex items-center gap-2">
              {mobileTopBarSlot}
              {menu.length > 0 && (
                <Sheet>
                  <SheetTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label="Open navigation menu"
                      className="min-h-11 min-w-11"
                    >
                      <Menu className="size-4" />
                    </Button>
                  </SheetTrigger>
                  <SheetContent className="flex flex-col overflow-y-auto">
                    <SheetHeader>
                      <SheetTitle>
                        <Link href={logo.url} className="flex items-center gap-2">
                          <ParetoLogo className="size-8" />
                          <span className="text-lg font-semibold tracking-tighter">
                            {logo.title}
                          </span>
                        </Link>
                      </SheetTitle>
                    </SheetHeader>
                    <div className="flex flex-1 flex-col gap-4 p-4">
                      {menu.some((item) => item.items) ? (
                        <Accordion type="single" collapsible className="flex w-full flex-col gap-1">
                          {menu.map((item) => renderMobileMenuItem(item))}
                        </Accordion>
                      ) : (
                        <nav aria-label="Pages" className="flex flex-col gap-1">
                          {menu.map((item) => renderMobileMenuItem(item))}
                        </nav>
                      )}

                      <div className="flex flex-col gap-3">
                        {authActions ?? (
                          <>
                            <Separator />
                            <Button asChild variant="outline" className="min-h-11">
                              <Link href={auth.login.url}>{auth.login.title}</Link>
                            </Button>
                            <Button asChild className="min-h-11">
                              <Link href={auth.signup.url}>{auth.signup.title}</Link>
                            </Button>
                          </>
                        )}
                        {trailing}
                      </div>
                    </div>
                  </SheetContent>
                </Sheet>
              )}
            </div>
          </div>
        </nav>
      </div>
    </section>
  );
};

const renderMenuItem = (item: MenuItem) => {
  if (item.items) {
    return (
      <NavigationMenuItem key={item.title}>
        <NavigationMenuTrigger>{item.title}</NavigationMenuTrigger>
        <NavigationMenuContent className="origin-top-center bg-popover data-[motion=from-end]:slide-in-from-right-52 data-[motion=from-start]:slide-in-from-left-52 data-[motion=to-end]:slide-out-to-right-52 data-[motion=to-start]:slide-out-to-left-52 data-[motion^=from-]:animate-in data-[motion^=from-]:fade-in data-[motion^=to-]:animate-out data-[motion^=to-]:fade-out data-[state=closed]:animate-out data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:zoom-in-90 relative top-11 w-full overflow-hidden rounded-md border shadow md:absolute md:left-1/2 md:w-80 md:-translate-x-1/2">
          {item.items.map((subItem) => (
            <NavigationMenuLink asChild key={subItem.title} className="w-full">
              <SubMenuLink item={subItem} />
            </NavigationMenuLink>
          ))}
        </NavigationMenuContent>
      </NavigationMenuItem>
    );
  }

  const flatClassName =
    "group bg-background hover:bg-muted hover:text-accent-foreground inline-flex h-10 w-max items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition-colors";

  return (
    <NavigationMenuItem key={item.title}>
      <NavigationMenuLink asChild>
        {isInternalHref(item.url) ? (
          <Link href={item.url} className={flatClassName}>
            {item.title}
          </Link>
        ) : (
          <a href={item.url} className={flatClassName}>
            {item.title}
          </a>
        )}
      </NavigationMenuLink>
    </NavigationMenuItem>
  );
};

const flatMobileItemClass =
  "hover:bg-muted focus-visible:bg-muted flex min-h-11 items-center gap-3 rounded-md px-2 text-base font-medium transition-colors focus-visible:outline-none";

const renderMobileMenuItem = (item: MenuItem) => {
  if (item.items) {
    return (
      <AccordionItem key={item.title} value={item.title} className="border-b-0">
        <AccordionTrigger className="hover:bg-muted min-h-11 rounded-md px-2 py-0 text-base font-medium hover:no-underline">
          {item.title}
        </AccordionTrigger>
        <AccordionContent className="mt-2">
          {item.items.map((subItem) => (
            <SheetClose asChild key={subItem.title}>
              <SubMenuLink item={subItem} />
            </SheetClose>
          ))}
        </AccordionContent>
      </AccordionItem>
    );
  }

  return (
    <SheetClose asChild key={item.title}>
      {isInternalHref(item.url) ? (
        <Link href={item.url} className={flatMobileItemClass}>
          {item.title}
        </Link>
      ) : (
        <a href={item.url} className={flatMobileItemClass}>
          {item.title}
        </a>
      )}
    </SheetClose>
  );
};

const SubMenuLink = ({ item }: { item: MenuItem }) => {
  const className =
    "hover:bg-muted hover:text-accent-foreground focus-visible:ring-ring flex flex-row gap-4 rounded-md p-3 leading-none no-underline transition-colors focus-visible:ring-2 focus-visible:outline-none select-none";
  const body = (
    <>
      <div className="text-muted-foreground">{item.icon}</div>
      <div>
        <div className="text-sm font-semibold">{item.title}</div>
        {item.description && (
          <p className="text-muted-foreground text-sm leading-snug">{item.description}</p>
        )}
      </div>
    </>
  );
  return isInternalHref(item.url) ? (
    <Link href={item.url} className={className}>
      {body}
    </Link>
  ) : (
    <a href={item.url} className={className}>
      {body}
    </a>
  );
};

export { Navbar };
