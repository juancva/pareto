import Link from "next/link";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import type { NavMenuItem } from "@/lib/hooks/use-nav-menu-items";

interface NavUserDropdownItemsProps {
  sections: NavMenuItem[][];
  /** Called on each item click. Use to close mobile sidebar when needed. */
  onNavigate?: () => void;
}

/**
 * Shared Radix dropdown renderer for the user menu. Consumed by both sidebar
 * (NavUser) and header (NavUserMenu); mobile accordion (NavUserMobile) uses its
 * own primitive and maps the same NavMenuItem data directly.
 *
 * Renders DropdownMenuSeparator between sections; the caller is responsible for
 * any separator between the DropdownMenuLabel and this component.
 */
export function NavUserDropdownItems({ sections, onNavigate }: NavUserDropdownItemsProps) {
  return (
    <>
      {sections.map((section, sectionIndex) => (
        <div key={sectionIndex}>
          {sectionIndex > 0 && <DropdownMenuSeparator />}
          {section.map((item) => (
            <DropdownMenuItem
              key={item.key}
              asChild
              className={
                item.danger
                  ? "text-popover-foreground focus:text-accent-foreground [&_svg]:text-current"
                  : undefined
              }
            >
              <Link href={item.href} onClick={onNavigate}>
                <item.icon aria-hidden="true" />
                {item.label}
              </Link>
            </DropdownMenuItem>
          ))}
        </div>
      ))}
    </>
  );
}
