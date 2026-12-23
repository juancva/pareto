"use client";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { MagicLinkForm } from "@/components/auth/magic-link-form";
import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton";

type AuthMethod = "password" | "magic-link";

interface LoginToggleProps {
  supportEmail: string;
  magicLinkEnabled: boolean;
  shownVersions: string | null;
}

export function LoginToggle({ supportEmail, magicLinkEnabled, shownVersions }: LoginToggleProps) {
  const [authMethod, setAuthMethod] = useState<AuthMethod>("password");
  const searchParams = useSearchParams();
  const [email, setEmail] = useState(searchParams.get("email") ?? "");

  const switchTo = (method: AuthMethod) => (typedEmail: string) => {
    setEmail(typedEmail);
    setAuthMethod(method);
  };

  const [prevMagicLinkEnabled, setPrevMagicLinkEnabled] = useState(magicLinkEnabled);
  if (prevMagicLinkEnabled !== magicLinkEnabled) {
    setPrevMagicLinkEnabled(magicLinkEnabled);
    if (!magicLinkEnabled && authMethod === "magic-link") setAuthMethod("password");
  }

  if (authMethod === "magic-link" && magicLinkEnabled) {
    return (
      <Suspense fallback={<AuthFormSkeleton noCard />}>
        <MagicLinkForm initialEmail={email} onSwitchToPassword={switchTo("password")} />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<AuthFormSkeleton noCard />}>
      <LoginForm
        supportEmail={supportEmail}
        shownVersions={shownVersions}
        initialEmail={email}
        onUseMagicLink={magicLinkEnabled ? switchTo("magic-link") : undefined}
      />
    </Suspense>
  );
}
