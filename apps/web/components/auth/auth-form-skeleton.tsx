import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function AuthFormSkeleton({
  variant = "default",
  noCard = false,
}: {
  variant?: "default" | "signup";
  noCard?: boolean;
}) {
  const fieldCount = variant === "signup" ? 5 : 3;

  const heading = (
    <>
      <Skeleton className="h-7 w-48" />
      <Skeleton className="mt-1 h-4 w-64" />
    </>
  );

  const fields = Array.from({ length: fieldCount }, (_, i) => (
    <Skeleton key={`field-${i}`} className="h-10 w-full" />
  ));

  if (noCard) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading form">
        <div className="flex flex-col gap-2">{heading}</div>
        <div className="flex flex-col gap-6">{fields}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading form">
      <Card>
        <CardHeader>{heading}</CardHeader>
        <CardContent className="flex flex-col gap-6">{fields}</CardContent>
      </Card>
    </div>
  );
}
