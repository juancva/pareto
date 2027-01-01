"use client";

import Link from "next/link";
import { cn } from "@repo/utils";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { useOpenWorkspace } from "@/lib/hooks/use-open-workspace";
import { buildCrumbs } from "@/lib/navigation/breadcrumbs";
import { workspaceRoot } from "@/lib/routes";

interface AppBreadcrumbsProps {
  pathname: string;
}

export function AppBreadcrumbs({ pathname }: AppBreadcrumbsProps) {
  const { current } = useOpenWorkspace();
  const href = current && workspaceRoot(current.publicId);
  const pages = buildCrumbs(pathname, href);
  const crumbs = current && href ? [{ label: current.name, href }, ...pages] : pages;

  if (crumbs.length === 0) {
    return null;
  }

  return (
    <>
      <Separator
        orientation="vertical"
        className="mr-2 data-vertical:h-4 data-vertical:self-auto"
      />
      <Breadcrumb className="min-w-0">
        <BreadcrumbList className="flex-nowrap">
          {crumbs.flatMap((crumb, index) => {
            const isLast = index === crumbs.length - 1;
            const isWorkspace = current !== undefined && index === 0;
            const visibility = isLast || isWorkspace ? undefined : "hidden md:block";
            const item = (
              <BreadcrumbItem key={index} className={cn(visibility, isWorkspace && "min-w-0")}>
                {isLast ? (
                  <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link href={crumb.href} className="truncate">
                      {crumb.label}
                    </Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            );
            if (isLast) return [item];
            return [item, <BreadcrumbSeparator key={`sep-${index}`} className={visibility} />];
          })}
        </BreadcrumbList>
      </Breadcrumb>
    </>
  );
}
