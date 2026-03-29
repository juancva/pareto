"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { handleAuthError } from "@/lib/supabase/errors";
import { logAuthEvent } from "@/lib/auth/server-actions";
import { updatePasswordSchema, type UpdatePasswordValues } from "@/lib/auth/password-schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PasswordInput } from "@/components/password-input";
import { PasswordStrengthMeter } from "@/components/password-strength-meter";
import { PasswordRequirementsChecklist } from "@/components/password-requirements-checklist";
import { useState, useEffect, useRef } from "react";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

export function UpdatePasswordForm({ className, ...props }: React.ComponentPropsWithoutRef<"div">) {
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [success, setSuccess] = useState(false);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const router = useRouter();

  const form = useForm<UpdatePasswordValues>({
    resolver: zodResolver(updatePasswordSchema),
    defaultValues: { password: "" },
    mode: "onChange",
  });

  useEffect(() => {
    const supabase = createClient();

    // Listen for PASSWORD_RECOVERY event, more reliable than getSession()
    // which can resolve before the auth state change processes.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      if (event === "PASSWORD_RECOVERY") {
        setHasSession(true);
      } else if (event === "SIGNED_OUT" || (!session && event === "INITIAL_SESSION")) {
        setHasSession(false);
      }
    });

    // Fallback: if PASSWORD_RECOVERY hasn't fired by the time getSession resolves,
    // the link is expired or the user navigated here directly.
    supabase.auth.getSession().then(() => {
      setHasSession((current) => current ?? false);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  const onSubmit = async (values: UpdatePasswordValues) => {
    const supabase = createClient();
    try {
      const { error } = await supabase.auth.updateUser({
        password: values.password,
      });
      if (error) throw error;
      logAuthEvent("password_reset_completed").catch(() => {});
      setSuccess(true);
      redirectTimerRef.current = setTimeout(() => router.push("/login"), 3000);
    } catch (err: unknown) {
      form.setError("root", { message: handleAuthError(err) });
    }
  };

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
            <CardTitle className="text-2xl">Link Expired</CardTitle>
            <CardDescription>Your password reset link has expired or is invalid.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild className="w-full">
              <a href="/forgot-password">Request a new reset link</a>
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
            <CardTitle className="text-2xl">Password Updated</CardTitle>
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
          <CardTitle className="text-2xl">Reset Your Password</CardTitle>
          <CardDescription>Please enter your new password below.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)}>
              <div className="flex flex-col gap-6">
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between">
                        <FormLabel>New password</FormLabel>
                        <PasswordStrengthMeter password={field.value} />
                      </div>
                      <FormControl>
                        <PasswordInput
                          autoComplete="new-password"
                          {...field}
                          onFocus={() => setIsPasswordFocused(true)}
                          onBlur={() => {
                            field.onBlur();
                            setIsPasswordFocused(false);
                          }}
                        />
                      </FormControl>
                      <PasswordRequirementsChecklist
                        password={field.value}
                        className={cn(!(isPasswordFocused || field.value) && "sr-only")}
                      />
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
                  {form.formState.isSubmitting ? "Saving..." : "Save new password"}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
