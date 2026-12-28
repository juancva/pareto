"use client";

import { useRef, type ReactNode } from "react";
import Link from "next/link";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useHorizontalOverflow } from "@/lib/hooks/use-horizontal-overflow";

interface RouteTabsProps<Tab extends string> {
  "aria-label": string;
  labels: Record<Tab, string>;
  activeTab: Tab;
  basePath: string;
  children: ReactNode;
}

export function RouteTabs<Tab extends string>({
  "aria-label": ariaLabel,
  labels,
  activeTab,
  basePath,
  children,
}: RouteTabsProps<Tab>) {
  const tabsListRef = useRef<HTMLDivElement>(null);
  const hasOverflow = useHorizontalOverflow(tabsListRef, true);

  return (
    <Tabs value={activeTab} activationMode="manual" className="w-full min-w-0 gap-6">
      <div className="relative">
        <TabsList
          ref={tabsListRef}
          className="no-scrollbar max-w-full justify-start overflow-x-auto overflow-y-hidden"
          aria-label={ariaLabel}
        >
          {Object.entries<string>(labels).map(([tab, label]) => (
            <TabsTrigger key={tab} className="flex-none" value={tab} asChild>
              <Link href={`${basePath}/${tab}`} prefetch>
                {label}
              </Link>
            </TabsTrigger>
          ))}
        </TabsList>
        {hasOverflow && (
          <div
            aria-hidden="true"
            className="from-background pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l to-transparent"
          />
        )}
      </div>
      {children}
    </Tabs>
  );
}
