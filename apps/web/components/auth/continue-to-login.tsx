"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { authPageHref } from "@/lib/auth/auth-page-href";
import { useReturnUrl } from "@/lib/auth/use-return-url";

export function ContinueToLogin() {
  return (
    <Button asChild className="w-full">
      <Link href={authPageHref("/login", { returnUrl: useReturnUrl() })}>Continue to login</Link>
    </Button>
  );
}
