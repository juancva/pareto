import { cn } from "@pareto/utils";
import { Separator } from "@/components/ui/separator";

interface PageShellProps {
  title: string;
  description?: string;
  maxWidth?: "2xl" | "5xl";
  children: React.ReactNode;
}

export function PageShell({ title, description, maxWidth = "5xl", children }: PageShellProps) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full min-w-0 flex-1 flex-col gap-6 px-4 py-6 lg:px-6 lg:py-8",
        maxWidth === "2xl" ? "max-w-2xl" : "max-w-5xl",
      )}
    >
      <div>
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
        {description && <p className="text-muted-foreground mt-1">{description}</p>}
      </div>
      <Separator />
      {children}
    </div>
  );
}
