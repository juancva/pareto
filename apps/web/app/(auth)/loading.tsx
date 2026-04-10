import { Skeleton } from "@/components/ui/skeleton";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

/**
 * Instant loading shell for all (auth) routes.
 * Mirrors AuthSplitLayout right-panel card so client navigation
 * (e.g., /login -> /forgot-password) feels instant.
 */
export default function AuthLoading() {
  return (
    <AuthSplitLayout>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-9 w-full" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-9 w-full" />
          </div>
          <Skeleton className="h-9 w-full" />
        </div>
        <Skeleton className="mx-auto h-4 w-40" />
      </div>
    </AuthSplitLayout>
  );
}
