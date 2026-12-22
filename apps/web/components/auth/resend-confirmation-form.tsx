"use client";

import { useState } from "react";
import { z } from "zod/v4";
import { createClient } from "@repo/db";
import { emailSchema } from "@repo/validators";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { EmailField } from "@/components/auth/email-field";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { CONSENT_CONFIG } from "@/lib/auth/consent-config";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { requestAccountEmail } from "@/lib/auth/request-account-email";
import { signupRedirectTo } from "@/lib/auth/signup-redirect";
import { useAuthForm } from "@/lib/auth/use-auth-form";
import { useCooldown } from "@/lib/hooks/use-cooldown";

const RESEND_COOLDOWN_SECONDS = 60;

const resendSchema = z.object({ email: emailSchema });

type ResendValues = z.infer<typeof resendSchema>;

function sendConfirmation(email: string) {
  return requestAccountEmail("resend-confirmation", () =>
    createClient().auth.resend({
      type: "signup",
      email,
      options: {
        emailRedirectTo: signupRedirectTo(DEFAULT_AUTHENTICATED_ROUTE, {
          consent: CONSENT_CONFIG.enabled,
        }),
      },
    }),
  );
}

export function ResendConfirmationForm() {
  const cooldown = useCooldown(RESEND_COOLDOWN_SECONDS);
  const [requestedEmail, setRequestedEmail] = useState<string | null>(null);

  const { form, isSubmitting, submit } = useAuthForm<ResendValues>({
    source: "resend-confirmation",
    schema: resendSchema,
    defaultValues: { email: "" },
    onSubmit: async ({ email }) => {
      setRequestedEmail(null);
      await sendConfirmation(email);
      setRequestedEmail(email);
      cooldown.start();
    },
  });

  return (
    <Form {...form}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <EmailField control={form.control} name="email" />
        <AuthFormError form={form} />
        <p role="status" className="text-muted-foreground text-sm empty:hidden">
          {requestedEmail &&
            `If ${requestedEmail} has an account that is not confirmed yet, a new link is on its way.`}
        </p>
        <Button
          type="submit"
          variant="outline"
          className="w-full"
          disabled={isSubmitting || cooldown.remaining > 0}
        >
          {resendLabel(isSubmitting, cooldown.remaining)}
        </Button>
      </form>
    </Form>
  );
}

function resendLabel(isSubmitting: boolean, secondsLeft: number): string {
  if (isSubmitting) return "Sending...";
  return secondsLeft > 0 ? `Send again in ${secondsLeft}s` : "Send a new link";
}
