"use client";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { MagicLinkForm } from "@/components/auth/magic-link-form";
import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton";
import { BLOCKING_REASONS } from "@/lib/auth/login-reasons";

type AuthMethod = "password" | "magic-link";

interface LoginToggleProps {
  supportEmail: string;
  magicLinkEnabled: boolean;
  shownVersions: string | null;
}

export function LoginToggle({ supportEmail, magicLinkEnabled, shownVersions }: LoginToggleProps) {
  const [authMethod, setAuthMethod] = useState<AuthMethod>("password");
  const searchParams = useSearchParams();
  const reason = searchParams.get("reason");
  const isBlocking = reason ? BLOCKING_REASONS.has(reason) : false;

  const [prevMagicLinkEnabled, setPrevMagicLinkEnabled] = useState(magicLinkEnabled);
  if (prevMagicLinkEnabled !== magicLinkEnabled) {
    setPrevMagicLinkEnabled(magicLinkEnabled);
    if (!magicLinkEnabled && authMethod === "magic-link") setAuthMethod("password");
  }

  if (authMethod === "magic-link" && magicLinkEnabled) {
    return (
      <Suspense fallback={<AuthFormSkeleton noCard />}>
        <MagicLinkForm onSwitchToPassword={() => setAuthMethod("password")} />
      </Suspense>
    );
  }

  return (
    <>
      <Suspense fallback={<AuthFormSkeleton noCard />}>
        <LoginForm supportEmail={supportEmail} shownVersions={shownVersions} />
      </Suspense>
      {!isBlocking && magicLinkEnabled && (
        <div className="mt-4 text-center text-sm">
          <button
            type="button"
            onClick={() => setAuthMethod("magic-link")}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center rounded-sm px-2 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
          >
            Sign in without password
          </button>
        </div>
      )}
    </>
  );
}
