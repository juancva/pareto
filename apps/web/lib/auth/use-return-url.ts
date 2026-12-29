"use client";

import { useSearchParams } from "next/navigation";
import { validateRedirectUrl } from "@/lib/auth/redirect";

export function useReturnUrl(): string | null {
  const searchParams = useSearchParams();
  return validateRedirectUrl(searchParams.get("return-url"));
}
