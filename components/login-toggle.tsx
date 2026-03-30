"use client";

import { useState, Suspense } from "react";
import { LoginForm } from "@/components/login-form";
import { MagicLinkForm } from "@/components/magic-link-form";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";

type AuthMethod = "password" | "magic-link";

// Owns the password/magic-link toggle state for the login page.
// Kept as a separate client component so the parent page.tsx can remain
// a Server Component and export metadata.
export function LoginToggle() {
  const [authMethod, setAuthMethod] = useState<AuthMethod>("password");

  if (authMethod === "magic-link") {
    return (
      <Suspense fallback={<AuthFormSkeleton noCard />}>
        <MagicLinkForm onSwitchToPassword={() => setAuthMethod("password")} />
      </Suspense>
    );
  }

  return (
    <>
      <Suspense fallback={<AuthFormSkeleton noCard />}>
        <LoginForm />
      </Suspense>
      <div className="mt-4 text-center text-sm">
        <button
          type="button"
          onClick={() => setAuthMethod("magic-link")}
          className="text-muted-foreground hover:text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
        >
          Sign in without password
        </button>
      </div>
    </>
  );
}
