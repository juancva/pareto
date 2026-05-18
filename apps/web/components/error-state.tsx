import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@pareto/utils";

export function ErrorState({
  title = "Something went wrong",
  description = "An unexpected error occurred. Please try again.",
  onRetry,
  className,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <Alert variant="destructive" className={cn("max-w-md", className)}>
      <AlertCircle className="size-4" />
      <div className="flex flex-col gap-3">
        <div>
          <AlertTitle>{title}</AlertTitle>
          <AlertDescription>{description}</AlertDescription>
        </div>
        {onRetry && (
          <Button onClick={onRetry} variant="outline" size="sm" className="self-start">
            Try again
          </Button>
        )}
      </div>
    </Alert>
  );
}
