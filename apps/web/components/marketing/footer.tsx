import Link from "next/link";

import { CookiePreferencesButton } from "@/components/cookie-preferences-button";
import { LEGAL_PAGES, LEGAL_SLUGS, legalPath } from "@/lib/legal/legal-pages";

const currentYear = () => new Date().getFullYear();

const LINK_CLASS =
  "hover:text-primary inline-flex min-h-6 items-center pointer-coarse:min-h-11 focus-visible:ring-ring rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-none";

export function Footer({ appName }: { appName: string }) {
  return (
    <footer aria-label="Site footer" className="py-4">
      <div className="container">
        <div className="text-muted-foreground flex flex-col justify-between gap-4 border-t py-6 text-xs font-medium md:flex-row md:items-center md:text-left">
          <p className="order-2 lg:order-1">
            {`© ${currentYear()} ${appName}. All rights reserved.`}
          </p>
          <ul className="order-1 flex flex-col gap-2 md:order-2 md:flex-row">
            {LEGAL_SLUGS.map((slug) => (
              <li key={slug}>
                <Link href={legalPath(slug)} className={LINK_CLASS}>
                  {LEGAL_PAGES[slug].title}
                </Link>
              </li>
            ))}
            <li className="empty:hidden">
              <CookiePreferencesButton className={LINK_CLASS} />
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
