import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

type NotFoundViewProps = {
  backHref: string;
  backLabel: string;
};

export function NotFoundView({ backHref, backLabel }: NotFoundViewProps) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 p-6">
      <SearchX className="text-muted-foreground size-12" aria-hidden="true" />
      <div className="flex flex-col items-center gap-1 text-center">
        <h1 className="text-xl font-semibold">Page not found</h1>
        <p className="text-muted-foreground text-sm">
          Sorry, the page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
      </div>
      <Button asChild variant="outline" className="min-w-40">
        <Link href={backHref}>{backLabel}</Link>
      </Button>
    </div>
  );
}
