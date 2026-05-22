"use client";

import { useState } from "react";
import { Github } from "lucide-react";
import { cn } from "@pareto/utils";
import { createClient } from "@pareto/db";
import { validateRedirectUrl } from "@/lib/auth/redirect";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

type OAuthProvider = "apple" | "github";

const PROVIDER_LABELS: Record<OAuthProvider, string> = {
  apple: "Apple",
  github: "GitHub",
};

/** Renders the Apple logo SVG mark. */
function AppleIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701z" />
    </svg>
  );
}

const PROVIDER_ICONS: Record<OAuthProvider, React.ReactNode> = {
  apple: <AppleIcon className="h-4 w-4" />,
  github: <Github className="h-4 w-4" />,
};

// Parsed once at module load (NEXT_PUBLIC_* vars are inlined at build time).
const CONFIGURED_PROVIDERS = (process.env.NEXT_PUBLIC_AUTH_PROVIDERS ?? "")
  .split(",")
  .map((p) => p.trim().toLowerCase() as OAuthProvider)
  .filter((p): p is OAuthProvider => p === "apple" || p === "github");

interface OAuthButtonsProps {
  /** Pass `next` to redirect back to a specific path after OAuth completes. */
  returnUrl?: string;
  className?: string;
}

/**
 * Renders OAuth sign-in buttons for providers listed in NEXT_PUBLIC_AUTH_PROVIDERS.
 * Renders nothing when the env var is empty or unset.
 */
export function OAuthButtons({ returnUrl, className }: OAuthButtonsProps) {
  const [loadingProvider, setLoadingProvider] = useState<OAuthProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (CONFIGURED_PROVIDERS.length === 0) return null;

  const handleOAuth = async (provider: OAuthProvider) => {
    if (loadingProvider) return;
    setError(null);
    setLoadingProvider(provider);

    const supabase = createClient();
    const callbackUrl = new URL("/callback", window.location.origin);
    // Validate returnUrl before embedding in URL (defense-in-depth; server also validates).
    if (returnUrl) callbackUrl.searchParams.set("next", validateRedirectUrl(returnUrl));

    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: callbackUrl.toString() },
    });

    if (oauthError) {
      // Use generic message — raw SDK strings like "redirect_uri_mismatch" expose config details.
      setError("Sign in failed. Please try again.");
      setLoadingProvider(null);
    }
    // On success the browser navigates away — no need to reset state.
  };

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="relative flex items-center gap-2">
        <Separator className="flex-1" />
        <span className="text-muted-foreground shrink-0 text-xs">or continue with</span>
        <Separator className="flex-1" />
      </div>

      <div className="flex gap-2">
        {CONFIGURED_PROVIDERS.map((provider) => (
          <Button
            key={provider}
            type="button"
            variant="outline"
            className="flex-1"
            disabled={loadingProvider !== null}
            onClick={() => handleOAuth(provider)}
            aria-label={`Sign in with ${PROVIDER_LABELS[provider]}`}
          >
            {PROVIDER_ICONS[provider]}
            <span className="ml-2">
              {loadingProvider === provider ? "Redirecting..." : PROVIDER_LABELS[provider]}
            </span>
          </Button>
        ))}
      </div>

      <p role="alert" aria-live="assertive" className="text-destructive text-center text-sm">
        {error ?? ""}
      </p>
    </div>
  );
}
