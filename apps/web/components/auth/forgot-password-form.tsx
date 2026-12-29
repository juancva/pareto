"use client";

import { Suspense, useState, type ComponentProps } from "react";
import Link from "next/link";
import { createClient } from "@repo/db";
import { emailOnlySchema, type EmailOnlyValues } from "@repo/validators";
import { authPageHref } from "@/lib/auth/auth-page-href";
import { requestAccountEmail } from "@/lib/auth/request-account-email";
import { useHumanCheck } from "@/lib/auth/use-human-check";
import { useReturnUrl } from "@/lib/auth/use-return-url";
import { useSubmitForm } from "@/lib/forms/use-submit-form";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { AuthStep } from "@/components/auth/auth-step";
import { EmailField } from "@/components/auth/email-field";
import { SubmitForm } from "@/components/submit-form";
import { Button } from "@/components/ui/button";

export function ForgotPasswordForm() {
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  return submittedEmail === null ? (
    <RequestReset onRequested={setSubmittedEmail} />
  ) : (
    <CheckYourEmail email={submittedEmail} />
  );
}

type LoginLinkProps = Omit<ComponentProps<typeof Link>, "href">;

function LinkBackToLogin(props: LoginLinkProps) {
  return <Link href={authPageHref("/login", useReturnUrl())} {...props} />;
}

function LoginLink(props: LoginLinkProps) {
  return (
    <Suspense fallback={<Link href="/login" {...props} />}>
      <LinkBackToLogin {...props} />
    </Suspense>
  );
}

function CheckYourEmail({ email }: { email: string }) {
  return (
    <AuthStep
      title="Check your email"
      announcesDescription
      description={
        <>
          {"If "}
          <span className="text-foreground font-medium">{email}</span>
          {
            " is associated with an account, you'll receive a password reset link. Follow the link in the email to set a new password. Check your spam folder if it doesn't arrive."
          }
        </>
      }
    >
      <LoginLink className="text-foreground self-start text-sm underline underline-offset-4">
        Back to login
      </LoginLink>
    </AuthStep>
  );
}

function RequestReset({ onRequested }: { onRequested: (email: string) => void }) {
  const { humanCheck, asHuman } = useHumanCheck();
  const { form, isSubmitting, submit } = useSubmitForm<EmailOnlyValues>({
    source: "forgot-password",
    schema: emailOnlySchema,
    defaultValues: { email: "" },
    onSubmit: async ({ email }) => {
      await asHuman((captchaToken) =>
        requestAccountEmail("forgot-password", () =>
          createClient().auth.resetPasswordForEmail(email, { captchaToken }),
        ),
      );
      onRequested(email);
    },
  });

  return (
    <AuthStep
      title="Reset your password"
      description="Type in your email and we'll send you a link to reset your password"
    >
      <SubmitForm form={form} submit={submit}>
        <div className="flex flex-col gap-6">
          <EmailField control={form.control} name="email" autoFocus />
          {humanCheck}
          <AuthFormError form={form} />
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Sending..." : "Send reset email"}
          </Button>
        </div>
        <div className="mt-4 text-center text-sm">
          Already have an account?{" "}
          <LoginLink className="underline underline-offset-4">Login</LoginLink>
        </div>
      </SubmitForm>
    </AuthStep>
  );
}
