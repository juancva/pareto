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
  /**
   * Admin flag (app_settings.auth_magic_link_enabled). When false, the
   * passwordless option is hidden. Live: an admin flip broadcasts
   * settings_changed -> AppSettingsRealtimeListener (root layout) calls
   * router.refresh() -> this prop re-renders with the new value, bouncing
   * a user mid-magic-link-form back to the password form.
   */
  magicLinkEnabled: boolean;
}

// Owns the password/magic-link toggle state for the login page.
// Kept as a separate client component so the parent page.tsx can remain
// a Server Component and export metadata.
export function LoginToggle({ supportEmail, magicLinkEnabled }: LoginToggleProps) {
  const [authMethod, setAuthMethod] = useState<AuthMethod>("password");
  const searchParams = useSearchParams();
  const reason = searchParams.get("reason");
  const isBlocking = reason ? BLOCKING_REASONS.has(reason) : false;

  // Reset the selection when the admin disables magic link mid-session.
  // Without this, the stale "magic-link" state would silently restore the
  // magic-link view if the admin re-enables the flag later. Render-time
  // adjustment per React's "adjusting state when a prop changes" pattern.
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
        <LoginForm supportEmail={supportEmail} />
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
