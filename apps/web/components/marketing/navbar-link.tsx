import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export interface MenuItem {
  title: string;
  url: string;
  description?: string;
  icon?: ReactNode;
  items?: MenuItem[];
}

export function MenuLink({ href, ...props }: ComponentProps<"a"> & { href: string }) {
  const isInternal = href.startsWith("/") && !href.startsWith("//");
  return isInternal ? <Link href={href} {...props} /> : <a href={href} {...props} />;
}

export function SubMenuLink({ item }: { item: MenuItem }) {
  return (
    <MenuLink
      href={item.url}
      className="hover:bg-muted hover:text-accent-foreground focus-visible:ring-ring flex flex-row gap-4 rounded-md p-3 leading-none no-underline transition-colors select-none focus-visible:ring-2 focus-visible:outline-none"
    >
      <div className="text-muted-foreground">{item.icon}</div>
      <div>
        <div className="text-sm font-semibold">{item.title}</div>
        {item.description && (
          <p className="text-muted-foreground text-sm leading-snug">{item.description}</p>
        )}
      </div>
    </MenuLink>
  );
}
