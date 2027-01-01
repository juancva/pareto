"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import type { Control } from "react-hook-form";
import type { AuthError } from "@supabase/supabase-js";
import { createClient } from "@repo/db";
import { reportHiddenFailure } from "@/lib/errors/report-failure";
import { loginSchema, type LoginValues } from "@repo/validators";
import { authPageHref } from "@/lib/auth/auth-page-href";
import { resolveDestination } from "@/lib/auth/resolve-destination";
import { useHumanCheck } from "@/lib/auth/use-human-check";
import { useReturnUrl } from "@/lib/auth/use-return-url";
import { useSubmitForm } from "@/lib/forms/use-submit-form";
import { Button } from "@/components/ui/button";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { PasswordInput } from "@/components/auth/password-input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { AuthStep } from "@/components/auth/auth-step";
import { EmailField } from "@/components/auth/email-field";
import { SubmitForm } from "@/components/submit-form";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { BLOCKING_REASONS, REASON_MESSAGES } from "@/lib/auth/login-reasons";

const SHOWN_AS_A_WRONG_PASSWORD = new Set(["invalid_credentials", "user_banned"]);

function reportIfBanned(error: AuthError): AuthError {
  if (error.code === "user_banned") reportHiddenFailure("login", error);
  return error;
}

function useLogin(initialEmail: string, returnUrl: string | null) {
  const router = useRouter();
  const { humanCheck, asHuman } = useHumanCheck();
  const authForm = useSubmitForm<LoginValues>({
    source: "login",
    schema: loginSchema,
    defaultValues: { email: initialEmail, password: "" },
    onSubmit: async ({ email, password }) => {
      const supabase = createClient();
      const { error } = await asHuman((captchaToken) =>
        supabase.auth.signInWithPassword({ email, password, options: { captchaToken } }),
      );
      if (error) {
        if (error.code && SHOWN_AS_A_WRONG_PASSWORD.has(error.code)) {
          authForm.form.resetField("password");
          authForm.form.setFocus("password");
        }
        throw reportIfBanned(error);
      }
      const destination = await resolveDestination(supabase, returnUrl, (unread) =>
        reportHiddenFailure("login.destination", unread),
      );
      router.push(destination);
    },
  });
  return { ...authForm, humanCheck };
}

interface LoginFormProps {
  supportEmail: string;
  shownVersions: string | null;
  initialEmail?: string;
  onUseMagicLink?: (email: string) => void;
}

export function LoginForm({
  supportEmail,
  shownVersions,
  initialEmail = "",
  onUseMagicLink,
}: LoginFormProps) {
  const searchParams = useSearchParams();
  const returnUrl = useReturnUrl();

  const reason = searchParams.get("reason") ?? "";
  const notice = REASON_MESSAGES.get(reason);

  const { form, isSubmitting, canSubmit, submit, humanCheck } = useLogin(initialEmail, returnUrl);

  if (notice && BLOCKING_REASONS.has(reason)) {
    return (
      <AuthStep title="Login" isTitleHidden>
        <BlockedNotice message={notice} supportEmail={supportEmail} />
      </AuthStep>
    );
  }

  return (
    <AuthStep title="Login" description="Enter your email below to login to your account">
      {notice && (
        <Alert>
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertTitle>{notice.title}</AlertTitle>
          <AlertDescription>{notice.description}</AlertDescription>
        </Alert>
      )}
      <SubmitForm form={form} submit={submit}>
        <div className="flex flex-col gap-6">
          <EmailField control={form.control} name="email" autoFocus />
          <LoginPasswordField
            control={form.control}
            forgotPasswordHref={authPageHref("/forgot-password", returnUrl)}
          />
          {humanCheck}
          <AuthFormError form={form} />
          <Button type="submit" className="w-full" disabled={!canSubmit}>
            {isSubmitting ? "Logging in..." : "Login"}
          </Button>
        </div>
        <SignUpLink href={authPageHref("/sign-up", returnUrl)} />
        <OAuthButtons shownVersions={shownVersions} returnUrl={returnUrl} className="mt-4" />
        {onUseMagicLink && (
          <div className="mt-4 text-center">
            <Button
              type="button"
              variant="link"
              onClick={() => onUseMagicLink(form.getValues("email").trim())}
            >
              Log in without a password
            </Button>
          </div>
        )}
      </SubmitForm>
    </AuthStep>
  );
}

function SignUpLink({ href }: { href: string }) {
  return (
    <div className="mt-4 text-center text-sm">
      Don&apos;t have an account?{" "}
      <Link href={href} className="underline underline-offset-4">
        Sign up
      </Link>
    </div>
  );
}

interface BlockedNoticeProps {
  message: { title: string; description: string };
  supportEmail: string;
}

function BlockedNotice({ message, supportEmail }: BlockedNoticeProps) {
  return (
    <>
      <Alert>
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>{message.title}</AlertTitle>
        <AlertDescription>
          {message.description}{" "}
          <a href={`mailto:${supportEmail}`} className="underline underline-offset-4">
            Contact support →
          </a>
        </AlertDescription>
      </Alert>
      <Button variant="outline" asChild>
        <Link href="/logout">Log in with a different account</Link>
      </Button>
    </>
  );
}

interface LoginPasswordFieldProps {
  control: Control<LoginValues>;
  forgotPasswordHref: string;
}

function LoginPasswordField({ control, forgotPasswordHref }: LoginPasswordFieldProps) {
  return (
    <FormField
      control={control}
      name="password"
      render={({ field }) => (
        <FormItem>
          <div className="flex items-center">
            <FormLabel>Password</FormLabel>
            <Link
              href={forgotPasswordHref}
              className="text-foreground ml-auto inline-flex min-h-6 items-center text-sm underline-offset-4 hover:underline pointer-coarse:min-h-11"
            >
              Forgot your password?
            </Link>
          </div>
          <FormControl>
            <PasswordInput autoComplete="current-password" aria-required="true" {...field} />
          </FormControl>
          <FormMessage role="alert" />
        </FormItem>
      )}
    />
  );
}
