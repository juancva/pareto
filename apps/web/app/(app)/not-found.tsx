"use client";

import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppNotFound() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 p-6">
      <SearchX className="text-muted-foreground size-12" />
      <div className="flex flex-col items-center gap-1 text-center">
        <h1 className="text-xl font-semibold">Page not found</h1>
        <p className="text-muted-foreground text-sm">
          Sorry, the page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
      </div>
      <Button asChild variant="outline" className="min-w-[160px]">
        <Link href="/portal">Back to portal</Link>
      </Button>
    </div>
  );
}
