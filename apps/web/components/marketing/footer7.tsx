import Link from "next/link";

import { CookiePreferencesButton } from "@/components/cookie-preferences-button";
import { cn } from "@repo/utils";

interface Footer7Props {
  className?: string;
  copyright: string;
  legalLinks: ReadonlyArray<{
    name: string;
    href: string;
  }>;
}

const LINK_CLASS =
  "hover:text-primary focus-visible:ring-ring rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-none";

const Footer7 = ({ copyright, legalLinks, className }: Footer7Props) => {
  return (
    <footer aria-label="Site footer" className={cn("py-4", className)}>
      <div className="container">
        <div className="text-muted-foreground flex flex-col justify-between gap-4 border-t py-6 text-xs font-medium md:flex-row md:items-center md:text-left">
          <p className="order-2 lg:order-1">{copyright}</p>
          <ul className="order-1 flex flex-col gap-2 md:order-2 md:flex-row">
            {legalLinks.map((link) => (
              <li key={link.name}>
                <Link href={link.href} className={LINK_CLASS}>
                  {link.name}
                </Link>
              </li>
            ))}
            <li>
              <CookiePreferencesButton className={LINK_CLASS} />
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
};

export { Footer7 };
