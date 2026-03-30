"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod/v4";
import { AlertCircle, Mail } from "lucide-react";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { handleAuthError } from "@/lib/supabase/errors";
import { logAuthEvent } from "@/lib/auth/server-actions";
import { emailSchema } from "@/lib/auth/password-schemas";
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
import { Alert, AlertDescription } from "@/components/ui/alert";

const RESEND_COOLDOWN_SECONDS = 60;

const magicLinkSchema = z.object({
  email: emailSchema,
});

type MagicLinkValues = z.infer<typeof magicLinkSchema>;

interface MagicLinkFormProps extends React.ComponentPropsWithoutRef<"div"> {
  onSwitchToPassword: () => void;
}

export function MagicLinkForm({ className, onSwitchToPassword, ...props }: MagicLinkFormProps) {
  const [sentToEmail, setSentToEmail] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;

    const interval = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [resendCooldown]);

  const form = useForm<MagicLinkValues>({
    resolver: zodResolver(magicLinkSchema),
    defaultValues: { email: "" },
    mode: "onChange",
  });

  const onSubmit = async (values: MagicLinkValues) => {
    if (form.formState.isSubmitting) return;
    setSubmitError(null);

    const supabase = createClient();
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: values.email,
        options: {
          emailRedirectTo: `${window.location.origin}/confirm`,
          shouldCreateUser: false,
        },
      });
      if (error) throw error;

      logAuthEvent("magic_link_request").catch(() => {});
      setSentToEmail(values.email);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err: unknown) {
      setSubmitError(handleAuthError(err));
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || !sentToEmail) return;
    setSubmitError(null);

    const supabase = createClient();
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: sentToEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/confirm`,
          shouldCreateUser: false,
        },
      });
      if (error) throw error;
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err: unknown) {
      setSubmitError(handleAuthError(err));
    }
  };

  if (sentToEmail) {
    return (
      <div className={cn("flex flex-col gap-6", className)} {...props}>
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold">Check your inbox</h1>
          <p className="text-muted-foreground text-sm">
            We sent a magic link to{" "}
            <span className="text-foreground font-medium">{sentToEmail}</span>. Click the link in
            the email to sign in.
          </p>
        </div>

        <div className="bg-muted flex items-start gap-3 rounded-lg p-4">
          <Mail className="text-muted-foreground mt-0.5 h-5 w-5 shrink-0" />
          <p className="text-muted-foreground text-sm">
            The link expires in 10 minutes. Check your spam folder if you don&apos;t see it.
          </p>
        </div>

        {submitError && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{submitError}</AlertDescription>
          </Alert>
        )}

        <div className="flex flex-col gap-3">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={resendCooldown > 0}
            onClick={handleResend}
          >
            {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend magic link"}
          </Button>

          <button
            type="button"
            onClick={onSwitchToPassword}
            className="text-muted-foreground hover:text-foreground text-center text-sm underline-offset-4 hover:underline"
          >
            Use password instead
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Sign in without password</h1>
        <p className="text-muted-foreground text-sm">
          Enter your email and we&apos;ll send you a magic link to sign in instantly.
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

            {submitError && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{submitError}</AlertDescription>
              </Alert>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={form.formState.isSubmitting || !form.formState.isValid}
            >
              {form.formState.isSubmitting ? "Sending..." : "Send magic link"}
            </Button>
          </div>

          <div className="mt-4 text-center text-sm">
            <button
              type="button"
              onClick={onSwitchToPassword}
              className="text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
            >
              Use password instead
            </button>
          </div>
        </form>
      </Form>
    </div>
  );
}
