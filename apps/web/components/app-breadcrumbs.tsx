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
