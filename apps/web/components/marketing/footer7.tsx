import Link from "next/link";

import { cn } from "@pareto/utils";

interface Footer7Props {
  className?: string;
  copyright?: string;
  legalLinks?: Array<{
    name: string;
    href: string;
  }>;
}

const isInternalHref = (href: string) => href.startsWith("/") && !href.startsWith("//");

const defaultLegalLinks = [
  { name: "Terms and Conditions", href: "#" },
  { name: "Privacy Policy", href: "#" },
];

const Footer7 = ({
  copyright = `© ${new Date().getFullYear()} Brand. All rights reserved.`,
  legalLinks = defaultLegalLinks,
  className,
}: Footer7Props) => {
  return (
    <footer aria-label="Site footer" className={cn("py-4", className)}>
      <div className="container">
        <div className="text-muted-foreground flex flex-col justify-between gap-4 border-t py-6 text-xs font-medium md:flex-row md:items-center md:text-left">
          <p className="order-2 lg:order-1">{copyright}</p>
          <ul className="order-1 flex flex-col gap-2 md:order-2 md:flex-row">
            {legalLinks.map((link) => (
              <li key={link.name}>
                {isInternalHref(link.href) ? (
                  <Link
                    href={link.href}
                    className="hover:text-primary focus-visible:ring-ring rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    {link.name}
                  </Link>
                ) : (
                  <a
                    href={link.href}
                    className="hover:text-primary focus-visible:ring-ring rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    {link.name}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
};

export { Footer7 };
