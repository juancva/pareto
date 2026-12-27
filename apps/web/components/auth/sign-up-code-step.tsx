"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import type { Control, UseFormReturn } from "react-hook-form";
import { createClient } from "@repo/db";
import { errorText, toAppError, type AppErrorCode } from "@repo/db/errors";
import { signUpCodeSchema, type SignUpCodeValues } from "@repo/validators";
import { reportFailure } from "@/lib/errors/report-failure";
import { redeemSignUpCode } from "@/lib/auth/redeem-sign-up-code";
import { useAuthForm } from "@/lib/auth/use-auth-form";
import { useHumanCheck } from "@/lib/auth/use-human-check";
import { useCooldown } from "@/lib/hooks/use-cooldown";
import { keepFocusOnPress } from "@/lib/keep-focus-on-press";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { FormAlert } from "@/components/form-alert";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";

const CODE_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 60;

const ABOUT_THE_CODE: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  "wrong_code",
  "code_used_up",
]);

const SAVED_BY_AN_EARLIER_TRY: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  "wrong_current_password",
  "same_password",
]);

interface SignUpCodeStepProps {
  email: string;
  password: string;
  onEmailProved: () => void;
  onFinished: () => void;
  onSessionLost: () => void;
  onChangeEmail: () => void;
}

async function isSignedInAs(userId: string): Promise<boolean> {
  const { data, error } = await createClient().auth.getSession();
  if (error) throw error;
  return data.session?.user.id === userId;
}

export function SignUpCodeStep({
  password,
  onFinished,
  onSessionLost,
  ...codeStep
}: SignUpCodeStepProps) {
  const [userWithoutPassword, setUserWithoutPassword] = useState<string | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);

  const savePassword = async (userId: string) => {
    try {
      if (!(await isSignedInAs(userId))) {
        setIsLeaving(true);
        onSessionLost();
        return;
      }
      const { error } = await createClient().auth.updateUser({ password });
      if (error && !SAVED_BY_AN_EARLIER_TRY.has(toAppError(error).code)) throw error;
      setIsLeaving(true);
      onFinished();
    } catch (error) {
      reportFailure("sign-up.password", error);
      setUserWithoutPassword(userId);
    }
  };

  return userWithoutPassword ? (
    <PasswordNotSaved
      email={codeStep.email}
      savePassword={() => savePassword(userWithoutPassword)}
      isLeaving={isLeaving}
    />
  ) : (
    <EnterCode {...codeStep} savePassword={savePassword} isLeaving={isLeaving} />
  );
}

function useNewCode(email: string, form: UseFormReturn<SignUpCodeValues>) {
  const { humanCheck, asHuman } = useHumanCheck();
  const cooldown = useCooldown(RESEND_COOLDOWN_SECONDS, RESEND_COOLDOWN_SECONDS);
  const [isSending, setIsSending] = useState(false);
  const [wasSent, setWasSent] = useState(false);

  const send = async () => {
    setIsSending(true);
    setWasSent(false);
    form.clearErrors("root");
    try {
      const { error } = await asHuman((captchaToken) =>
        createClient().auth.resend({ type: "signup", email, options: { captchaToken } }),
      );
      if (error) throw error;
      flushSync(() => form.reset());
      form.setFocus("code");
      setWasSent(true);
      cooldown.start();
    } catch (error) {
      form.setError("root", { message: errorText(reportFailure("sign-up.resend", error)) });
    } finally {
      setIsSending(false);
    }
  };

  return { send, isSending, wasSent, humanCheck, secondsLeft: cooldown.remaining };
}

interface EnterCodeProps {
  email: string;
  onEmailProved: () => void;
  onChangeEmail: () => void;
  savePassword: (userId: string) => Promise<void>;
  isLeaving: boolean;
}

function EnterCode({
  email,
  onEmailProved,
  onChangeEmail,
  savePassword,
  isLeaving,
}: EnterCodeProps) {
  const { form, isSubmitting, submit } = useAuthForm<SignUpCodeValues>({
    source: "sign-up.code",
    schema: signUpCodeSchema,
    defaultValues: { code: "" },
    onSubmit: async ({ code }) => {
      const userId = await redeemSignUpCode(email, code).catch((error: unknown) => {
        const failure = toAppError(error);
        if (!ABOUT_THE_CODE.has(failure.code)) throw error;
        const refusal = { type: failure.code, message: failure.message };
        form.setError("code", refusal, { shouldFocus: true });
      });
      if (!userId) return;
      onEmailProved();
      await savePassword(userId);
    },
  });

  const newCode = useNewCode(email, form);
  const isConfirming = isSubmitting || isLeaving;
  const isIncomplete = form.watch("code").length < CODE_LENGTH;
  const isCodeUsedUp = form.formState.errors.code?.type === "code_used_up";

  return (
    <>
      <CodeSentTo email={email} />
      <Form {...form}>
        <form
          onSubmit={submit}
          onMouseDown={keepFocusOnPress}
          noValidate
          className="flex flex-col gap-5"
        >
          <CodeField control={form.control} isDisabled={isCodeUsedUp} />
          <p role="status" className="text-muted-foreground text-sm empty:hidden">
            {newCode.wasSent && !isCodeUsedUp && "We sent a new code. Only the latest one works."}
          </p>
          {newCode.humanCheck}
          <AuthFormError form={form} />
          <Button
            type="submit"
            className="h-11 w-full"
            disabled={isIncomplete || isConfirming || newCode.isSending || isCodeUsedUp}
          >
            {isConfirming ? "Confirming..." : "Confirm email"}
          </Button>
          <div className="flex flex-col items-center text-sm">
            <SendAgain
              secondsLeft={newCode.secondsLeft}
              isSending={newCode.isSending}
              isDisabled={isConfirming}
              onClick={newCode.send}
            />
            <TextButton onClick={onChangeEmail} disabled={isConfirming}>
              Use a different email
            </TextButton>
          </div>
        </form>
      </Form>
    </>
  );
}

interface SendAgainProps {
  secondsLeft: number;
  isSending: boolean;
  isDisabled: boolean;
  onClick: () => void;
}

function SendAgain({ secondsLeft, isSending, isDisabled, onClick }: SendAgainProps) {
  return secondsLeft > 0 ? (
    <p className="text-muted-foreground flex min-h-11 items-center tabular-nums">
      Send a new code in {secondsLeft}s
    </p>
  ) : (
    <TextButton onClick={onClick} disabled={isSending || isDisabled}>
      {isSending ? "Sending..." : "Send a new code"}
    </TextButton>
  );
}

function CodeSentTo({ email }: { email: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-2xl font-bold">Check your email</h1>
      <p role="status" className="text-muted-foreground text-sm">
        Enter the 6-digit code we sent to{" "}
        <span className="text-foreground font-medium wrap-anywhere">{email}</span>
      </p>
    </div>
  );
}

interface CodeFieldProps {
  control: Control<SignUpCodeValues>;
  isDisabled: boolean;
}

function CodeField({ control, isDisabled }: CodeFieldProps) {
  return (
    <FormField
      control={control}
      name="code"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Code</FormLabel>
          <FormControl>
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              aria-required="true"
              className="h-11 text-xl tracking-[0.35em] tabular-nums md:text-xl"
              {...field}
              disabled={isDisabled}
              onChange={({ target }) =>
                field.onChange(target.value.replace(/\D/g, "").slice(0, CODE_LENGTH))
              }
            />
          </FormControl>
          <FormMessage role="alert" />
        </FormItem>
      )}
    />
  );
}

function TextButton(props: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className="text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center rounded-sm px-2 underline underline-offset-4 focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
      {...props}
    />
  );
}

interface PasswordNotSavedProps {
  email: string;
  savePassword: () => Promise<void>;
  isLeaving: boolean;
}

function PasswordNotSaved({ email, savePassword, isLeaving }: PasswordNotSavedProps) {
  const [isTrying, setIsTrying] = useState(false);
  const isSaving = isTrying || isLeaving;

  const tryAgain = async () => {
    setIsTrying(true);
    await savePassword();
    setIsTrying(false);
  };

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">One more step</h1>
        <p className="text-muted-foreground text-sm">
          Your email <span className="text-foreground font-medium wrap-anywhere">{email}</span> is
          confirmed.
        </p>
      </div>
      {!isSaving && (
        <FormAlert message="We could not save your password. Check your connection and try again." />
      )}
      <Button
        type="button"
        autoFocus
        className="h-11 w-full"
        disabled={isSaving}
        onClick={tryAgain}
      >
        {isSaving ? "Saving..." : "Try again"}
      </Button>
    </>
  );
}
