"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { cn } from "@blueprint/utils";
import { createClient } from "@blueprint/db";
import { handleAuthError } from "@blueprint/db/errors";
import { logAuthEvent } from "@/lib/auth/server-actions";
import { loginSchema, type LoginValues } from "@blueprint/validators";
import { validateRedirectUrl, DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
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

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: searchParams.get("email") ?? "",
      password: "",
    },
    mode: "onChange",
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

  const hasExplicitReturn = rawReturn !== null;

  const onSubmit = async (values: LoginValues) => {
    const supabase = createClient();
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      });
      if (error) throw error;
      logAuthEvent("login").catch(() => {});

      // If no explicit return-url, check role for admin redirect
      if (!hasExplicitReturn) {
        const { data: profile } = await supabase.rpc("get_my_profile");
        const role = (profile as { app_role?: string } | null)?.app_role;
        if (role === "admin") {
          router.push("/admin/users");
          return;
        }
      }

      router.push(returnUrl);
    } catch (err: unknown) {
      form.setError("root", { message: handleAuthError(err) });
    }
  };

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
        <form onSubmit={form.handleSubmit(onSubmit)}>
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
                      placeholder="m@example.com"
                      autoFocus
                      autoComplete="email"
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
                      className="text-muted-foreground hover:text-foreground ml-auto inline-block text-sm underline-offset-4 hover:underline"
                    >
                      Forgot your password?
                    </Link>
                  </div>
                  <FormControl>
                    <PasswordInput autoComplete="current-password" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {form.formState.errors.root && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
              </Alert>
            )}
            <Button
              type="submit"
              className="w-full"
              disabled={form.formState.isSubmitting || !form.formState.isValid}
            >
              {form.formState.isSubmitting ? "Logging in..." : "Login"}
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
