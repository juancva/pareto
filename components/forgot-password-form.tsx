"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
import { handleAuthError } from "@/lib/supabase/errors";
import { logAuthEvent } from "@/lib/auth/server-actions";
import { forgotPasswordSchema, type ForgotPasswordValues } from "@/lib/auth/password-schemas";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useState } from "react";

export function ForgotPasswordForm({ className, ...props }: React.ComponentPropsWithoutRef<"div">) {
  const searchParams = useSearchParams();
  const [success, setSuccess] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState("");

  const form = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: searchParams.get("email") ?? "",
    },
  });

  const email = form.watch("email");

  const onSubmit = async (values: ForgotPasswordValues) => {
    const supabase = createClient();
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
        redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/update-password`,
      });
      if (error) throw error;
      logAuthEvent("password_reset_requested").catch(() => {});
      setSubmittedEmail(values.email);
      setSuccess(true);
    } catch (err: unknown) {
      form.setError("root", { message: handleAuthError(err) });
    }
  };

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {success ? "Password reset email sent." : ""}
      </div>
      {success ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">Check your email</CardTitle>
            <CardDescription>Check your spam folder if it doesn&apos;t arrive</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground text-sm">
              If <span className="text-foreground font-medium">{submittedEmail}</span> is associated
              with an account, you&apos;ll receive a password reset link. Follow the link in the
              email to set a new password.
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
            <CardTitle className="text-2xl">Reset your password</CardTitle>
            <CardDescription>
              Type in your email and we&apos;ll send you a link to reset your password
            </CardDescription>
          </CardHeader>
          <CardContent>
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
                  {form.formState.errors.root && (
                    <Alert variant="destructive">
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
                    </Alert>
                  )}
                  <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
                    {form.formState.isSubmitting ? (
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
