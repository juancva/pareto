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
import { buildCrumbs } from "@/lib/navigation/breadcrumbs";

interface AppBreadcrumbsProps {
  pathname: string;
}

/**
 * Renders the breadcrumb trail for the given pathname.
 * Returns null when the pathname produces no segments (e.g. "/").
 *
 * Interface intentionally minimal: one `pathname` param, no render props,
 * no injectable label-resolvers. Depth lives in buildCrumbs().
 *
 * @see lib/navigation/breadcrumbs.ts — label registry + buildCrumbs logic
 * @see agent-os/standards/global/software-fundamentals (F3 deep modules)
 */
export function AppBreadcrumbs({ pathname }: AppBreadcrumbsProps) {
  const crumbs = buildCrumbs(pathname);

  if (crumbs.length === 0) {
    return null;
  }

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {crumbs.flatMap((crumb, index) => {
          const isLast = index === crumbs.length - 1;
          const item = (
            <BreadcrumbItem key={crumb.href} className={isLast ? undefined : "hidden md:block"}>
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
          return [
            item,
            <BreadcrumbSeparator key={`sep-${crumb.href}`} className="hidden md:block" />,
          ];
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
