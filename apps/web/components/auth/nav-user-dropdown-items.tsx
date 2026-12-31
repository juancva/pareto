import { Fragment } from "react";
import { EagerLink } from "@/components/eager-link";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuGroup,
} from "@/components/ui/dropdown-menu";
import type { NavMenuItem } from "@/lib/hooks/use-nav-menu-items";

interface NavUserDropdownItemsProps {
  sections: NavMenuItem[][];
  onNavigate?: () => void;
}

export function NavUserDropdownItems({ sections, onNavigate }: NavUserDropdownItemsProps) {
  return (
    <>
      {sections.map((section, sectionIndex) => (
        <Fragment key={sectionIndex}>
          {sectionIndex > 0 && <DropdownMenuSeparator />}
          <DropdownMenuGroup>
            {section.map((item) => (
              <DropdownMenuItem
                key={item.key}
                asChild
                variant={item.danger ? "destructive" : "default"}
              >
                <EagerLink href={item.href} onClick={onNavigate}>
                  <item.icon aria-hidden="true" />
                  {item.label}
                </EagerLink>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </Fragment>
      ))}
    </>
  );
}
