"use client";

import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { cn } from "@pareto/utils";
import { env } from "@/lib/env";
import { createClient } from "@pareto/db";
import { logAuthEvent } from "@/lib/auth/server-actions";
import { useAuthForm } from "@/lib/auth/use-auth-form";
import { forgotPasswordSchema, type ForgotPasswordValues } from "@pareto/validators";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { useState } from "react";

export function ForgotPasswordForm({ className, ...props }: React.ComponentPropsWithoutRef<"div">) {
  const searchParams = useSearchParams();
  const [success, setSuccess] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState("");

  const { form, isSubmitting, submit } = useAuthForm<ForgotPasswordValues>({
    schema: forgotPasswordSchema,
    defaultValues: {
      email: searchParams.get("email") ?? "",
    },
    onSubmit: async ({ email }) => {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/update-password`,
      });
      // S1-S23: anti-enumeration guard — always show the success state regardless of
      // whether Supabase found the email. Throwing here would let an attacker infer
      // "email is registered" vs "not found" via different UI states or timing.
      // Only log the audit event when the reset actually went through.
      if (!error) {
        logAuthEvent("password_reset_requested").catch(() => {});
      }
      setSubmittedEmail(email);
      setSuccess(true);
    },
  });

  const email = form.watch("email");

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {success ? "Password reset email sent." : ""}
      </div>
      {success ? (
        <Card>
          <CardHeader>
            <h1 className="sr-only">Check your email</h1>
            <CardTitle className="text-2xl">Check your email</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground text-sm">
              {"If "}
              <span className="text-foreground font-medium">{submittedEmail}</span>
              {
                " is associated with an account, you'll receive a password reset link. Follow the link in the email to set a new password. Check your spam folder if it doesn't arrive."
              }
            </p>
            <Link
              href="/login"
              className="text-muted-foreground hover:text-foreground mt-4 inline-block text-sm underline underline-offset-4"
            >
              Back to login
            </Link>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <h1 className="sr-only">Reset your password</h1>
            <CardTitle className="text-2xl">Reset your password</CardTitle>
            <CardDescription>
              Type in your email and we&apos;ll send you a link to reset your password
            </CardDescription>
          </CardHeader>
          <CardContent>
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
                  <AuthFormError form={form} />
                  <Button type="submit" className="w-full" disabled={isSubmitting}>
                    {isSubmitting ? (
                      <>
                        <Spinner className="mr-2" />
                        Sending...
                      </>
                    ) : (
                      "Send reset email"
                    )}
                  </Button>
                </div>
                <div className="mt-4 text-center text-sm">
                  Already have an account?{" "}
                  <Link
                    href={`/login${email ? `?email=${encodeURIComponent(email)}` : ""}`}
                    className="underline underline-offset-4"
                  >
                    Login
                  </Link>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
