"use client";

import { useState, Suspense } from "react";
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
  const [email, setEmail] = useState("");

  if (!magicLinkEnabled && authMethod === "magic-link") setAuthMethod("password");

  const switchToMagicLink = (typedEmail: string) => {
    setEmail(typedEmail);
    setAuthMethod("magic-link");
  };

  if (authMethod === "magic-link") {
    return (
      <Suspense fallback={<AuthFormSkeleton />}>
        <MagicLinkForm
          initialEmail={email}
          onEmailChange={setEmail}
          onSwitchToPassword={() => setAuthMethod("password")}
        />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<AuthFormSkeleton />}>
      <LoginForm
        supportEmail={supportEmail}
        shownVersions={shownVersions}
        initialEmail={email}
        onUseMagicLink={magicLinkEnabled ? switchToMagicLink : undefined}
      />
    </Suspense>
  );
}
