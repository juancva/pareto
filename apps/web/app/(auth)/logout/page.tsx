"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppError, errorText } from "@repo/db/errors";
import { ErrorState } from "@/components/error-state";
import { performLogout } from "@/lib/auth/logout";

const SLOW_AFTER_MS = 5_000;

export default function LogoutPage() {
  const router = useRouter();
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const slow = setTimeout(() => setProblem(errorText(new AppError("network"))), SLOW_AFTER_MS);

    performLogout()
      .then(() => router.push("/login"))
      .catch((error: unknown) => setProblem(errorText(error)))
      .finally(() => clearTimeout(slow));

    return () => clearTimeout(slow);
  }, [router]);

  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <h1 className="sr-only">Sign out</h1>
      {problem ? (
        <ErrorState
          title="You may still be signed in"
          description={problem}
          onRetry={() => window.location.reload()}
        />
      ) : (
        <p className="text-muted-foreground text-sm" role="status">
          Signing out...
        </p>
      )}
    </div>
  );
}
