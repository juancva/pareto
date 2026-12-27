import { Menu } from "lucide-react";
import type { ReactNode } from "react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { MenuLink, SubMenuLink, type MenuItem } from "@/components/marketing/navbar-link";

interface NavbarMobileMenuProps {
  menu: MenuItem[];
  brand: ReactNode;
  authActions: ReactNode;
}

export function NavbarMobileMenu({ menu, brand, authActions }: NavbarMobileMenuProps) {
  const items = menu.map((item) => <MobileMenuItem key={item.title} item={item} />);

  return (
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
          <SheetTitle>{brand}</SheetTitle>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-4 p-4">
          {menu.some((item) => item.items) ? (
            <Accordion type="single" collapsible className="flex w-full flex-col gap-1">
              {items}
            </Accordion>
          ) : (
            <nav aria-label="Pages" className="flex flex-col gap-1">
              {items}
            </nav>
          )}

          <div className="flex flex-col gap-3">{authActions}</div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function MobileMenuItem({ item }: { item: MenuItem }) {
  if (item.items) {
    return (
      <AccordionItem value={item.title} className="border-b-0">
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
    <SheetClose asChild>
      <MenuLink
        href={item.url}
        className="hover:bg-muted focus-visible:bg-muted flex min-h-11 items-center gap-3 rounded-md px-2 text-base font-medium transition-colors focus-visible:outline-none"
      >
        {item.title}
      </MenuLink>
    </SheetClose>
  );
}
