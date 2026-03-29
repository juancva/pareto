import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function AuthFormSkeleton({ variant = "default" }: { variant?: "default" | "signup" }) {
  const fieldCount = variant === "signup" ? 5 : 3;
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading form">
      <Card>
        <CardHeader>
          <Skeleton className="h-7 w-48" />
          <Skeleton className="mt-1 h-4 w-64" />
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {Array.from({ length: fieldCount }, (_, i) => (
            <Skeleton key={`field-${i}`} className="h-10 w-full" />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
