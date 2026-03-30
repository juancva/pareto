"use client";

import { useState, Suspense } from "react";
import { LoginForm } from "@/components/login-form";
import { MagicLinkForm } from "@/components/magic-link-form";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";
import { AuthSplitLayout } from "@/components/auth-split-layout";

type AuthMethod = "password" | "magic-link";

export default function Page() {
  const [authMethod, setAuthMethod] = useState<AuthMethod>("password");

  return (
    <AuthSplitLayout>
      {authMethod === "password" ? (
        <>
          <Suspense fallback={<AuthFormSkeleton noCard />}>
            <LoginForm />
          </Suspense>
          <div className="mt-4 text-center text-sm">
            <button
              type="button"
              onClick={() => setAuthMethod("magic-link")}
              className="text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
            >
              Sign in without password
            </button>
          </div>
        </>
      ) : (
        <MagicLinkForm onSwitchToPassword={() => setAuthMethod("password")} />
      )}
    </AuthSplitLayout>
  );
}
