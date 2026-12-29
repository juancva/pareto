import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const FIELD_COUNT = { default: 3, signup: 5 };

export function AuthFormSkeleton({ variant = "default" }: { variant?: keyof typeof FIELD_COUNT }) {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading form">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="mt-1 h-4 w-64" />
      </div>
      <div className="flex flex-col gap-6">
        {Array.from({ length: FIELD_COUNT[variant] }, (_, i) => (
          <Skeleton key={`field-${i}`} className="h-10 w-full" />
        ))}
      </div>
    </div>
  );
}

export function AuthCardSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-64" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-9 w-full" />
      </CardContent>
    </Card>
  );
}
