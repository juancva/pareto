"use client";

import Link from "next/link";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { buildCrumbs } from "@/lib/navigation/breadcrumbs";

interface AppBreadcrumbsProps {
  pathname: string;
}

/**
 * Renders the breadcrumb region (leading vertical separator + trail) for the
 * given pathname. Returns null when the pathname produces no segments (e.g. "/"),
 * so the caller never needs to gate the separator itself: one buildCrumbs read.
 *
 * Interface intentionally minimal: one `pathname` param, no render props,
 * no injectable label-resolvers. Depth lives in buildCrumbs().
 *
 * @see lib/navigation/breadcrumbs.ts — label registry + buildCrumbs logic
 * @see ~/.claude/skills/standards/reference/architecture-fundamentals.md (F3 deep modules)
 */
export function AppBreadcrumbs({ pathname }: AppBreadcrumbsProps) {
  const crumbs = buildCrumbs(pathname);

  if (crumbs.length === 0) {
    return null;
  }

  return (
    <>
      <Separator
        orientation="vertical"
        className="mr-2 data-vertical:h-4 data-vertical:self-auto"
      />
      <Breadcrumb>
        <BreadcrumbList>
          {crumbs.flatMap((crumb, index) => {
            const isLast = index === crumbs.length - 1;
            // Key by position, not href: keeps keys stable and decoupled from the href
            // values buildCrumbs derives (see lib/navigation/breadcrumbs.ts).
            const item = (
              <BreadcrumbItem key={index} className={isLast ? undefined : "hidden md:block"}>
                {isLast ? (
                  <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link href={crumb.href}>{crumb.label}</Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            );
            if (isLast) return [item];
            return [item, <BreadcrumbSeparator key={`sep-${index}`} className="hidden md:block" />];
          })}
        </BreadcrumbList>
      </Breadcrumb>
    </>
  );
}
