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
import { EmailField } from "@/components/auth/email-field";
import { SubmitForm } from "@/components/submit-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function ForgotPasswordForm() {
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-6">
      {submittedEmail === null ? (
        <RequestResetCard onRequested={setSubmittedEmail} />
      ) : (
        <CheckYourEmailCard email={submittedEmail} />
      )}
    </div>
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

function CheckYourEmailCard({ email }: { email: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">
          <h1>Check your email</h1>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p role="status" className="text-muted-foreground text-sm">
          {"If "}
          <span className="text-foreground font-medium">{email}</span>
          {
            " is associated with an account, you'll receive a password reset link. Follow the link in the email to set a new password. Check your spam folder if it doesn't arrive."
          }
        </p>
        <LoginLink className="text-foreground mt-4 inline-block text-sm underline underline-offset-4">
          Back to login
        </LoginLink>
      </CardContent>
    </Card>
  );
}

function RequestResetCard({ onRequested }: { onRequested: (email: string) => void }) {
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
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">
          <h1>Reset your password</h1>
        </CardTitle>
        <CardDescription>
          Type in your email and we&apos;ll send you a link to reset your password
        </CardDescription>
      </CardHeader>
      <CardContent>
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
      </CardContent>
    </Card>
  );
}
