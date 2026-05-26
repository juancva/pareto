"use client";

import { useEffect, useState } from "react";
import { z } from "zod/v4";
import { Mail } from "lucide-react";
import { cn } from "@pareto/utils";
import { createClient } from "@pareto/db";
import { handleAuthError } from "@pareto/db/errors";
import { env } from "@/lib/env";
import { logAuthEvent } from "@/lib/auth/server-actions";
import { useAuthForm } from "@/lib/auth/use-auth-form";
import { emailSchema } from "@pareto/validators";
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
import { AuthFormError } from "@/components/auth/auth-form-error";

const RESEND_COOLDOWN_SECONDS = 60;

const magicLinkSchema = z.object({
  email: emailSchema,
});

type MagicLinkValues = z.infer<typeof magicLinkSchema>;

interface MagicLinkFormProps extends React.ComponentPropsWithoutRef<"div"> {
  onSwitchToPassword: () => void;
}

// Sends a magic link OTP. Uses /confirm (OTP token flow), NOT /callback (OAuth PKCE).
function sendMagicLink(email: string) {
  const supabase = createClient();
  return supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${env.NEXT_PUBLIC_SITE_URL}/confirm`,
      shouldCreateUser: false,
    },
  });
}

export function MagicLinkForm({ className, onSwitchToPassword, ...props }: MagicLinkFormProps) {
  const [sentToEmail, setSentToEmail] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);

  // Decrement cooldown once per second using setTimeout (idiomatic React pattern).
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setTimeout(() => setResendCooldown((prev) => prev - 1), 1000);
    return () => clearTimeout(id);
  }, [resendCooldown]);

  const { form, isSubmitting, submit } = useAuthForm<MagicLinkValues>({
    schema: magicLinkSchema,
    defaultValues: { email: "" },
    onSubmit: async ({ email }, formInstance) => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        formInstance.setError("root", {
          message: "You appear to be offline. Connect to the internet and try again.",
        });
        return;
      }

      // Swallow user-not-found and all other non-rate-limit errors (shouldCreateUser: false)
      // to prevent account enumeration. Always transition to "Check your inbox" so the
      // UI never reveals whether an account exists.
      // Rate limit (429) is surfaced (rethrown) so the hook maps it via handleAuthError.
      try {
        const { error } = await sendMagicLink(email);
        if (error && error.status === 429) throw error;
      } catch (err) {
        const status = (err as { status?: number } | null)?.status;
        if (status === 429) throw err;
        // Swallow SDK-level errors (network failure, PKCE crypto unavailable, etc.).
        // The email may or may not have been sent; the user should check their inbox anyway.
      }

      logAuthEvent("magic_link_request").catch(() => {});
      setSentToEmail(email);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
    },
  });

  const handleResend = async () => {
    if (resendCooldown > 0 || !sentToEmail || isResending) return;
    form.clearErrors("root");
    setIsResending(true);

    try {
      const { error } = await sendMagicLink(sentToEmail);
      if (error && error.status === 429) throw error;
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err: unknown) {
      form.setError("root", { message: handleAuthError(err) });
    } finally {
      setIsResending(false);
    }
  };

  if (sentToEmail) {
    return (
      <div className={cn("flex flex-col gap-6", className)} {...props}>
        {/* S1-S05: announce state transition to screen readers */}
        <div role="status" aria-live="polite" className="sr-only">
          Magic link sent. Check your inbox.
        </div>
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold">Check your inbox</h1>
          <p className="text-muted-foreground text-sm">
            {"If "}
            <span className="text-foreground font-medium">{sentToEmail}</span>
            {
              " is associated with an account, you'll receive a magic link to sign in. Click the link in the email to continue."
            }
          </p>
        </div>

        <div className="bg-muted flex items-start gap-3 rounded-lg p-4">
          <Mail className="text-muted-foreground mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p className="text-muted-foreground text-sm">
            The link expires in 10 minutes. Check your spam folder if you don&apos;t see it.
          </p>
        </div>

        <AuthFormError form={form} />

        <div className="flex flex-col gap-3">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={resendCooldown > 0 || isResending}
            onClick={handleResend}
          >
            {isResending
              ? "Sending..."
              : resendCooldown > 0
                ? `Resend in ${resendCooldown}s`
                : "Resend magic link"}
          </Button>

          <button
            type="button"
            onClick={onSwitchToPassword}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center rounded-sm px-2 text-center text-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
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
              {isSubmitting ? "Sending..." : "Send magic link"}
            </Button>
          </div>

          <div className="mt-4 text-center text-sm">
            <button
              type="button"
              onClick={onSwitchToPassword}
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center rounded-sm px-2 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
            >
              Use password instead
            </button>
          </div>
        </form>
      </Form>
    </div>
  );
}
