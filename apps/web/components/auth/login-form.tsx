"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { cn } from "@repo/utils";
import { createClient } from "@repo/db";
import { logAuthEvent } from "@/lib/auth/server-actions";
import { useAuthForm } from "@/lib/auth/use-auth-form";
import { loginSchema, type LoginValues } from "@repo/validators";
import { validateRedirectUrl, DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { resolveDestination, getAppRoleClaim } from "@/lib/auth/resolve-destination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { PasswordInput } from "@/components/auth/password-input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { BLOCKING_REASONS, REASON_MESSAGES } from "@/lib/auth/login-reasons";

interface LoginFormProps extends React.ComponentPropsWithoutRef<"div"> {
  supportEmail?: string;
}

export function LoginForm({
  className,
  supportEmail = "support@example.com",
  ...props
}: LoginFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Legacy fallback: remove after all callers migrate to "return-url"
  const rawReturn = searchParams.get("return-url") ?? searchParams.get("returnUrl");
  const returnUrl = validateRedirectUrl(rawReturn, DEFAULT_AUTHENTICATED_ROUTE);

  const reason = searchParams.get("reason");
  const reasonData = reason ? (REASON_MESSAGES[reason] ?? null) : null;
  const isBlocking = reason ? BLOCKING_REASONS.has(reason) : false;

  const { form, isSubmitting, submit } = useAuthForm<LoginValues>({
    schema: loginSchema,
    defaultValues: {
      email: searchParams.get("email") ?? "",
      password: "",
    },
    onSubmit: async ({ email, password }) => {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      logAuthEvent("login").catch(() => {});

      // ADR-0129: route by the app_role JWT claim (zero round-trip) when present;
      // resolveDestination falls back to the DB lookup if the claim is absent, and
      // resolves by role even when the proxy injected the default route as return-url
      // (the bug that previously sent admins to /portal/dashboard).
      const role = await getAppRoleClaim(supabase);
      const destination = await resolveDestination({ role, returnUrl, supabase });
      router.push(destination);
    },
  });

  const emailTrimmed = form.watch("email").trim();

  const signUpHref = (() => {
    const params = new URLSearchParams();
    if (emailTrimmed) params.set("email", emailTrimmed);
    if (returnUrl !== DEFAULT_AUTHENTICATED_ROUTE) params.set("return-url", returnUrl);
    const q = params.toString();
    return `/sign-up${q ? `?${q}` : ""}`;
  })();

  const forgotPasswordHref = (() => {
    const params = new URLSearchParams();
    if (emailTrimmed) params.set("email", emailTrimmed);
    const q = params.toString();
    return `/forgot-password${q ? `?${q}` : ""}`;
  })();

  // Blocking reasons: show a dedicated state screen instead of the login form.
  if (isBlocking && reasonData) {
    return (
      <div className={cn("flex flex-col gap-6", className)} {...props}>
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>{reasonData.title}</AlertTitle>
          <AlertDescription>
            {reasonData.description}{" "}
            <a href={`mailto:${supportEmail}`} className="underline underline-offset-4">
              Contact support →
            </a>
          </AlertDescription>
        </Alert>
        <Button variant="outline" asChild>
          <Link href="/login">Sign in with a different account</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Login</h1>
        <p className="text-muted-foreground text-sm">
          Enter your email below to login to your account
        </p>
      </div>
      <Form {...form}>
        <form onSubmit={submit}>
          <div className="flex flex-col gap-6">
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      autoFocus
                      autoComplete="email"
                      aria-required="true"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center">
                    <FormLabel>Password</FormLabel>
                    <Link
                      href={forgotPasswordHref}
                      className="text-foreground ml-auto inline-block text-sm underline-offset-4 hover:underline"
                    >
                      Forgot your password?
                    </Link>
                  </div>
                  <FormControl>
                    <PasswordInput
                      autoComplete="current-password"
                      aria-required="true"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <AuthFormError form={form} />
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? "Logging in..." : "Login"}
            </Button>
          </div>
          <div className="mt-4 text-center text-sm">
            Don&apos;t have an account?{" "}
            <Link href={signUpHref} className="underline underline-offset-4">
              Sign up
            </Link>
          </div>
          <OAuthButtons returnUrl={returnUrl} className="mt-4" />
        </form>
      </Form>
    </div>
  );
}
