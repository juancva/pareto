"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { cn } from "@pareto/utils";
import { createClient } from "@pareto/db";
import { logAuthEvent } from "@/lib/auth/server-actions";
import { useAuthForm } from "@/lib/auth/use-auth-form";
import { updatePasswordSchema, type UpdatePasswordValues } from "@pareto/validators";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Form } from "@/components/ui/form";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { PasswordInput } from "@/components/auth/password-input";
import { PasswordFieldGroup } from "@/components/auth/password-field-group";
import { useState, useEffect, useRef } from "react";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

export function UpdatePasswordForm({ className, ...props }: React.ComponentPropsWithoutRef<"div">) {
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [success, setSuccess] = useState(false);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const router = useRouter();

  const { form, isSubmitting, submit } = useAuthForm<UpdatePasswordValues>({
    schema: updatePasswordSchema,
    defaultValues: { password: "", confirmPassword: "" },
    onSubmit: async ({ password }) => {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      logAuthEvent("password_reset_completed").catch(() => {});
      setSuccess(true);
      redirectTimerRef.current = setTimeout(() => router.push("/login"), 3000);
    },
  });

  useEffect(() => {
    const supabase = createClient();

    // Listen for PASSWORD_RECOVERY event, more reliable than getSession()
    // which can resolve before the auth state change processes.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      // A recovery link's ?code= is exchanged by @supabase/ssr (PKCE flow) which
      // fires SIGNED_IN with a session, not PASSWORD_RECOVERY. Accept either: any
      // active session here means the user arrived via a valid reset link (or is
      // already signed in) and may set a new password.
      if (event === "PASSWORD_RECOVERY" || session) {
        setHasSession(true);
      } else if (event === "SIGNED_OUT" || (!session && event === "INITIAL_SESSION")) {
        setHasSession(false);
      }
    });

    // Manually adopt an OTP-style recovery URL: #access_token=...&type=recovery.
    // @supabase/ssr hardcodes flowType: "pkce" so it only processes ?code= query
    // params, not hash fragments. Admin-generated recovery links (from
    // generateLink / resetPasswordForEmail invoked server-side) use the hash
    // fragment flow, so without this manual adoption the session is never
    // established and the form shows "Link expired".
    const adoptHashSession = async (): Promise<boolean> => {
      if (typeof window === "undefined") return false;
      const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "";
      if (!hash) return false;
      const params = new URLSearchParams(hash);
      const accessToken = params.get("access_token");
      const refreshToken = params.get("refresh_token");
      const type = params.get("type");
      if (!accessToken || !refreshToken || type !== "recovery") return false;
      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) return false;
      // Clean the hash so a refresh does not re-trigger adoption or leak the
      // tokens via window.location.
      window.history.replaceState(null, "", window.location.pathname);
      setHasSession(true);
      return true;
    };

    adoptHashSession().then((adopted) => {
      if (adopted) return;
      // Fallback: if PASSWORD_RECOVERY did not fire and there was no hash to
      // adopt by the time getSession resolves, the link is expired or the user
      // navigated here directly.
      supabase.auth.getSession().then(({ data: { session } }) => {
        // If the PKCE ?code= exchange already established a session by the time
        // this resolves, honor it instead of defaulting to "Link expired".
        setHasSession((current) => current ?? !!session);
      });
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  // Persistent live region for screen reader announcements across all states
  const srAnnouncement = success ? "Password updated. Redirecting to login in a few seconds." : "";

  if (hasSession === null) {
    return (
      <div className={cn("flex flex-col gap-6", className)} {...props}>
        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {srAnnouncement}
        </div>
        <Card>
          <CardHeader>
            <Skeleton className="h-7 w-48" />
            <Skeleton className="mt-1 h-4 w-64" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (hasSession === false) {
    return (
      <div className={cn("flex flex-col gap-6", className)} {...props}>
        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {srAnnouncement}
        </div>
        <Card>
          <CardHeader>
            <h1 className="sr-only">Link expired</h1>
            <CardTitle className="text-2xl">Link expired</CardTitle>
            <CardDescription>Your password reset link has expired or is invalid.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild className="w-full">
              <Link href="/forgot-password">Request a new reset link</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (success) {
    return (
      <div className={cn("flex flex-col gap-6", className)} {...props}>
        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {srAnnouncement}
        </div>
        <Card>
          <CardHeader>
            <h1 className="sr-only">Password updated</h1>
            <CardTitle className="text-2xl">Password updated</CardTitle>
            <CardDescription>Your password has been changed successfully.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground text-sm">
              Redirecting to login in a few seconds...
            </p>
            <Button asChild className="mt-4 w-full">
              <Link href="/login">Go to login now</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {srAnnouncement}
      </div>
      <Card>
        <CardHeader>
          <h1 className="sr-only">Reset your password</h1>
          <CardTitle className="text-2xl">Reset your password</CardTitle>
          <CardDescription>Please enter your new password below.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={submit}>
              <div className="flex flex-col gap-6">
                <PasswordFieldGroup control={form.control} name="password" autoFocus />
                <FormField
                  control={form.control}
                  name="confirmPassword"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Confirm new password</FormLabel>
                      <FormControl>
                        <PasswordInput autoComplete="new-password" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <AuthFormError form={form} />
                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  {isSubmitting ? "Saving..." : "Save new password"}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
